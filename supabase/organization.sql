-- Run after grouping.sql. Reapplying does not reset decisions or recreate deleted OCR.
begin;
set local search_path=public,extensions;
alter table public.thoughts
  add column if not exists previous_group text,
  add column if not exists organization_original boolean not null default false,
  add column if not exists archived_transcript boolean not null default false,
  add column if not exists organization_migrated boolean not null default false,
  add column if not exists image_fingerprint text,
  add column if not exists source_image_id text,
  add column if not exists ocr_processed boolean not null default false;
create unique index if not exists garden_image_file on public.thoughts(image_fingerprint);
create unique index if not exists garden_image_text on public.thoughts(source_image_id);

create table if not exists public.garden_groups(
  title text primary key check(length(title) between 1 and 80 and lower(title)<>'needs organization'),
  aliases text[] not null default '{}'
);
create unique index if not exists garden_group_name on public.garden_groups(lower(title));
alter table public.garden_groups enable row level security;
grant select,insert,update,delete on public.garden_groups to authenticated;
drop policy if exists garden_groups_owner on public.garden_groups;
create policy garden_groups_owner on public.garden_groups for all to authenticated
  using(public.garden_owner()) with check(public.garden_owner());

-- Existing manual overrides stay put. Keep old titles for context and rollback.
update public.thoughts set previous_group=group_title, organization_original=true, organization_migrated=true,
  group_title=case when group_manual or image_url is not null or merged_into is not null then group_title end
  where not organization_migrated;
insert into public.garden_groups(title)
 select distinct group_title from public.thoughts where nullif(group_title,'') is not null
 and image_url is null on conflict do nothing;

create or replace function public.garden_route_group() returns trigger
language plpgsql security invoker set search_path=public as $$
declare canonical text;
begin
  new.organization_migrated:=true;
  if new.image_url is not null or nullif(new.group_title,'') is null then return new; end if;
  perform pg_advisory_xact_lock(723419);
  select title into canonical from garden_groups
    where lower(title)=lower(new.group_title) or lower(new.group_title)=any(aliases);
  if canonical is null then
    insert into garden_groups(title) values(new.group_title);
  else new.group_title:=canonical;
  end if;
  return new;
end $$;
drop trigger if exists garden_route_group on public.thoughts;
create trigger garden_route_group before insert or update of group_title on public.thoughts
for each row execute function public.garden_route_group();

create or replace function public.garden_manage(operation text, original text, destination text)
returns void language plpgsql security invoker set search_path=public as $$
declare target text:=regexp_replace(trim(destination),'[[:space:]]+',' ','g');
begin
  if garden_owner() is not true then raise exception 'Owner only'; end if;
  perform pg_advisory_xact_lock(723419);
  if operation in ('create','rename') and exists(select from garden_groups
    where (lower(title)=lower(target) and (operation='create' or title<>original))
    or (lower(target)=any(aliases) and (operation='create' or title<>original))) then raise exception 'Name already in use'; end if;
  if operation='create' then insert into garden_groups(title) values(target); return; end if;
  if not exists(select from garden_groups where title=original) then raise exception 'Unknown category'; end if;
  if operation='delete' then
    if exists(select from thoughts where group_title=original and image_url is null)
      then raise exception 'Category is not empty'; end if;
    delete from garden_groups where title=original;
    return;
  elsif operation='rename' then
    update garden_groups set title=target,aliases=case when lower(original)=lower(target)
      then aliases else array_append(array_remove(aliases,lower(target)),lower(original)) end where title=original;
  elsif operation='merge' and original<>target then
    update garden_groups g set aliases=g.aliases||s.aliases||array[lower(original)]
      from garden_groups s where g.title=target and s.title=original;
    if not found then raise exception 'Missing destination'; end if;
    delete from garden_groups where title=original;
  else raise exception 'Invalid operation'; end if;
  update thoughts set group_title=target,group_manual=true where group_title=original and image_url is null;
end $$;

-- No cascading FK: deleting a file never deletes its transcription or vice versa.
create or replace function public.garden_transcribe(seed text, body text)
returns void language plpgsql security invoker set search_path=public as $$
declare photo thoughts%rowtype; child thoughts.id%type;
begin
  select * into photo from thoughts where id::text=seed and image_url is not null for update;
  if not found or nullif(trim(body),'') is null or body='Image without readable text' then return; end if;
  update thoughts set archived_transcript=false where source_image_id=seed and archived_transcript;
  if exists(select from thoughts where source_image_id=seed) then return; end if;
  insert into thoughts(content,created_at,collection,category_id,is_favourite,source_image_id)
    values(body,photo.created_at,photo.collection,photo.category_id,false,seed) returning id into child;
  insert into thought_collections(thought_id,collection_id)
    select child,collection_id from thought_collections where thought_id=photo.id;
  update thoughts set ocr_processed=true where id=photo.id;
end $$;
create or replace function public.garden_split_image() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
  perform garden_transcribe(new.id::text,new.extracted_text);
  return new;
end $$;
drop trigger if exists garden_split_image on public.thoughts;
create trigger garden_split_image after insert on public.thoughts
for each row when (new.image_url is not null) execute function public.garden_split_image();
select public.garden_transcribe(id::text,coalesce(nullif(extracted_text,''),content))
  from public.thoughts where image_url is not null and not ocr_processed and merged_into is null;

-- Rank within the requested medium before applying the result cap.
create or replace function public.garden_match_entries(vec vector, skip_id text, images boolean)
returns table(id text,score float) language sql stable security invoker
set search_path=public,extensions as $$
 select v.seed,1-(v.embedding <=> vec) from garden_vectors v join thoughts t on t.id::text=v.seed
 where t.merged_into is null and not t.archived_transcript and (t.image_url is not null)=images
 and v.seed<>skip_id order by v.embedding <=> vec limit 24
$$;
commit;
