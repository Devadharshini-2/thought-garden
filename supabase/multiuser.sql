-- One-time upgrade AFTER organization.sql, in maintenance mode. Back up DB + bucket first.
begin;
set local search_path=public,extensions;
create schema if not exists garden_internal;
revoke all on schema garden_internal from public,anon,authenticated;
create table garden_internal.legacy_account(user_id uuid primary key references auth.users(id));
do $$
declare legacy uuid := 'REPLACE_OWNER_UUID'; rel text; idx record;
begin
 if not exists(select from auth.users where id=legacy and email_confirmed_at is not null)
 then raise exception 'Confirm the legacy account first'; end if;
 perform set_config('request.jwt.claim.sub',legacy::text,true);
 if public.garden_owner() is not true then raise exception 'UUID differs from existing garden owner'; end if;
 insert into garden_internal.legacy_account values(legacy);
 foreach rel in array array['thoughts','categories','collections','thought_collections','garden_vectors','garden_groups'] loop
   -- Emergency data copy before changing ownership or uniqueness. Not a substitute for a full external backup.
   execute format('create table garden_internal.%I as table public.%I', 'before_'||rel,rel);
   execute format('revoke all on garden_internal.%I from public,anon,authenticated','before_'||rel);
   execute format('alter table public.%I add column user_id uuid not null default %L references auth.users(id)',rel,legacy);
   execute format('alter table public.%I alter column user_id set default auth.uid()',rel);
   execute format('drop policy if exists garden_guard on public.%I',rel);
   execute format('drop policy if exists garden_access on public.%I',rel);
   execute format('alter table public.%I enable row level security',rel);
   execute format('revoke all on public.%I from public,anon',rel);
   execute format('revoke truncate,trigger,references on public.%I from authenticated',rel);
   execute format('create policy tenant_guard on public.%I as restrictive for all to public using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))',rel);
   execute format('create policy tenant_access on public.%I for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))',rel);
   execute format('create index on public.%I(user_id)',rel);
 end loop;
 -- Replace single-column unique name constraints/indexes, regardless of their original names.
 for idx in select t.relname tbl,i.relname ind,c.conname from pg_index x
 join pg_class i on i.oid=x.indexrelid join pg_class t on t.oid=x.indrelid
 left join pg_constraint c on c.conindid=i.oid and c.contype='u'
 where t.oid in ('public.categories'::regclass,'public.collections'::regclass)
 and x.indisunique and not x.indisprimary and x.indnkeyatts=1
 and pg_get_indexdef(i.oid,1,true) in ('name','lower(name)') loop
   if idx.conname is null then execute format('drop index public.%I',idx.ind);
   else execute format('alter table public.%I drop constraint %I',idx.tbl,idx.conname); end if;
 end loop;
end $$;
drop policy garden_groups_owner on garden_groups;
alter table garden_groups drop constraint garden_groups_pkey, add primary key(user_id,title);
drop index garden_group_name;
create unique index garden_group_name on garden_groups(user_id,lower(title));
drop index garden_image_file,garden_image_text;
create unique index garden_image_file on thoughts(user_id,image_fingerprint);
create unique index garden_image_text on thoughts(user_id,source_image_id);
alter table categories add unique(user_id,name), add unique(user_id,id);
alter table collections add unique(user_id,name), add unique(user_id,id);
alter table thoughts add unique(user_id,id), add foreign key(user_id,category_id) references categories(user_id,id);
alter table thought_collections add foreign key(user_id,thought_id) references thoughts(user_id,id),
 add foreign key(user_id,collection_id) references collections(user_id,id);
alter table garden_vectors drop constraint garden_vectors_pkey,add primary key(user_id,seed);
create or replace function garden_index(seed text, original text, vec vector)
returns void language plpgsql security invoker set search_path=public,extensions as $$
begin
 update thoughts set indexed=true where id::text=seed and content=original;
 if found then
 insert into garden_vectors(seed,embedding) values(seed,vec)
 on conflict on constraint garden_vectors_pkey do update set embedding=excluded.embedding;
 end if;
end $$;

-- The old RPC is retained for older clients, but no longer grants access to any rows.
create or replace function garden_owner() returns boolean language sql stable security invoker
as $$ select auth.uid() is not null $$;
alter table thoughts add column ocr_category text, add column if not exists is_pinned boolean not null default false;
create or replace function public.garden_split_image() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
  perform garden_transcribe(new.id::text,new.extracted_text);
  if nullif(new.ocr_category,'') is not null then
    update thoughts set group_title=new.ocr_category,group_manual=true
      where source_image_id=new.id::text and not group_manual;
  end if;
  return new;
end $$;
create table garden_settings(user_id uuid primary key default auth.uid() references auth.users(id),
 weather text not null default 'auto' check(weather in ('auto','rainy','golden','sunny','night')),
 daily jsonb, recent jsonb);
alter table garden_settings enable row level security;
revoke all on garden_settings from public,anon;
grant select,insert,update,delete on garden_settings to authenticated;
create policy settings_access on garden_settings for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

-- Keep old object keys in place. Only the verified original account can access them.
create table garden_internal.legacy_files(name text primary key);
insert into garden_internal.legacy_files select name from storage.objects where bucket_id='thought-images';
create function public.garden_file_allowed(path text) returns boolean
language sql stable security definer set search_path='' as $$
 select case when exists(select from garden_internal.legacy_files where name=path)
 then exists(select from garden_internal.legacy_account where user_id=auth.uid())
 else split_part(path,'/',1)=auth.uid()::text and path not like '%..%' and position('/' in path)>0 end
$$;
revoke all on function garden_file_allowed(text) from public;
grant execute on function garden_file_allowed(text) to authenticated,anon;
drop policy garden_private on storage.objects;
drop policy garden_files on storage.objects;
create policy garden_private on storage.objects as restrictive for all to public
 using(bucket_id<>'thought-images' or public.garden_file_allowed(name))
 with check(bucket_id<>'thought-images' or public.garden_file_allowed(name));
create policy garden_files on storage.objects for all to authenticated
 using(bucket_id='thought-images' and public.garden_file_allowed(name))
 with check(bucket_id='thought-images' and public.garden_file_allowed(name));
update storage.buckets set public=false,file_size_limit=10485760,
 allowed_mime_types=array['image/png','image/jpeg','image/webp','image/bmp'] where id='thought-images';

-- Shared by all app instances. Quota rows are not client writable.
create table garden_internal.usage(user_id uuid primary key,minute_at timestamptz,minute_count int,day_at date,day_count int);
create function public.garden_take_ai() returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); allowed boolean;
begin
 if not exists(select from auth.users where id=uid and email_confirmed_at is not null) then return false; end if;
 insert into garden_internal.usage as u values(uid,date_trunc('minute',now()),1,current_date,1)
 on conflict(user_id) do update set
 minute_at=excluded.minute_at,minute_count=case when u.minute_at=excluded.minute_at then u.minute_count+1 else 1 end,
 day_at=current_date,day_count=case when u.day_at=current_date then u.day_count+1 else 1 end
 where (u.minute_at<>excluded.minute_at or u.minute_count<40) and (u.day_at<>current_date or u.day_count<400)
 returning true into allowed;
 return coalesce(allowed,false);
end $$;
revoke all on function public.garden_take_ai() from public,anon;
grant execute on function public.garden_take_ai() to authenticated;
commit;
