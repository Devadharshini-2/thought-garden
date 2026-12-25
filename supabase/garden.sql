-- Run once on a single-owner garden. Substitute the Supabase Auth user UUID first.
begin;
create extension if not exists vector;
set local search_path = public, extensions;
create function public.garden_owner() returns boolean language sql stable security invoker
as $$ select auth.uid() = '94497a07-11f4-4e38-8ba6-799e0d1f0083'::uuid $$;

alter table thoughts add column if not exists extracted_text text,
 add column revision integer not null default 0, add column merged_into text, add column roots jsonb, add column indexed boolean not null default false;
create table garden_vectors(seed text primary key, embedding vector(768) not null);

do $$
declare rel text;
begin
 foreach rel in array array['thoughts','categories','collections','thought_collections','garden_vectors'] loop
  execute format('alter table public.%I enable row level security',rel);
  execute format('revoke all on public.%I from anon, public',rel);
  execute format('grant select, insert, update, delete on public.%I to authenticated',rel);
  execute format('create policy garden_guard on public.%I as restrictive for all to public using (public.garden_owner()) with check (public.garden_owner())',rel);
  execute format('create policy garden_access on public.%I for all to authenticated using (public.garden_owner()) with check (public.garden_owner())',rel);
 end loop;
end $$;

insert into storage.buckets(id,name,public) values ('thought-images','thought-images',false)
on conflict(id) do update set public=false;
create policy garden_private on storage.objects as restrictive for all to public
 using (bucket_id <> 'thought-images' or public.garden_owner())
 with check (bucket_id <> 'thought-images' or public.garden_owner());
create policy garden_files on storage.objects for all to authenticated
 using (bucket_id = 'thought-images' and public.garden_owner())
 with check (bucket_id = 'thought-images' and public.garden_owner());

create function garden_edit(seed text, body text, category_key text, boxes text[])
returns void language plpgsql security invoker set search_path=public as $$
begin
 update thoughts t set content=body, category_id=c.id, collection=c.name,
 extracted_text=case when t.image_url is not null then body else t.extracted_text end
 from categories c where t.id::text=seed and c.id::text=category_key;
 if not found then raise exception 'Missing thought or category'; end if;
 delete from thought_collections where thought_id::text=seed;
 insert into thought_collections(thought_id,collection_id)
 select t.id,c.id from thoughts t cross join collections c where t.id::text=seed and c.id::text=any(boxes);
 if (select count(*) from thought_collections where thought_id::text=seed) <> cardinality(boxes)
 then raise exception 'Invalid collection'; end if;
end $$;

create function garden_invalidate() returns trigger language plpgsql set search_path=public as $$
begin
 delete from garden_vectors where seed=old.id::text;
 update thoughts set merged_into=null where merged_into=old.id::text;
 if tg_op='DELETE' then
  delete from thought_collections where thought_id=old.id;
  return old;
 end if;
 new.revision=old.revision+1; new.indexed=false; new.roots=null; new.merged_into=null;
 return new;
end $$;
create trigger garden_changed before update of content,extracted_text on thoughts for each row
when (old.content is distinct from new.content or old.extracted_text is distinct from new.extracted_text)
execute function garden_invalidate();
create trigger garden_removed before delete on thoughts for each row execute function garden_invalidate();

create function garden_index(seed text, original text, vec vector)
returns void language plpgsql set search_path=public,extensions as $$
begin
 update thoughts set indexed=true where id::text=seed and content=original;
 if found then
 insert into garden_vectors values(seed,vec) on conflict on constraint garden_vectors_pkey do update set embedding=excluded.embedding;
 end if;
end $$;

create function garden_match(vec vector, skip_id text default '') returns table(id text,score float)
language sql stable security invoker set search_path=public,extensions as $$
 select v.seed,1-(v.embedding <=> vec) from garden_vectors v join thoughts t on t.id::text=v.seed
 where t.merged_into is null and v.seed<>skip_id order by v.embedding <=> vec limit 24
$$;
commit;
