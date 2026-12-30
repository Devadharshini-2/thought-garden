-- Atomic management for occupied categories. Requires multiuser.sql.
begin;
alter table public.garden_settings add column if not exists retired_groups text[] not null default '{}';
create or replace function public.garden_reorganize(sources text[], destination text)
returns void language plpgsql security invoker set search_path=public as $$
declare src text; target text:=regexp_replace(btrim(destination),'[[:space:]]+',' ','g');
begin
 perform pg_advisory_xact_lock(723419);
 if auth.uid() is null or target is null or coalesce(cardinality(sources),0)=0 or
    (select count(*) from garden_groups where title=any(sources))<>cardinality(sources)
    then raise exception 'Invalid selection'; end if;
 if target<>'' and not exists(select from garden_groups where title=target)
    then perform garden_manage('create','',target); end if;
 foreach src in array sources loop
   if src=target then continue; end if;
   if target='' then
     insert into garden_settings as s(user_id,retired_groups)
       select auth.uid(),aliases||array[lower(title)] from garden_groups where title=src
       on conflict(user_id) do update set retired_groups=array(select distinct unnest(s.retired_groups||excluded.retired_groups));
     update thoughts set group_title='',group_manual=true where group_title=src and image_url is null;
     perform garden_manage('delete',src,'');
   else
     perform garden_manage('merge',src,target);
   end if;
 end loop;
end $$;
revoke all on function public.garden_reorganize(text[],text) from public,anon;
grant execute on function public.garden_reorganize(text[],text) to authenticated;

-- Reject stale automatic proposals, but allow explicitly recreating a category.
create or replace function public.garden_retired_guard() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
 if not new.group_manual and nullif(new.group_title,'') is not null then
   perform pg_advisory_xact_lock(723419);
   if exists(select from garden_settings where user_id=new.user_id and lower(new.group_title)=any(retired_groups))
      and not exists(select from garden_groups where lower(title)=lower(new.group_title) or lower(new.group_title)=any(aliases))
      then new.group_title:=''; end if;
 end if;
 return new;
end $$;
drop trigger if exists garden_retired_guard on public.thoughts;
create trigger garden_retired_guard before insert or update of group_title on public.thoughts
 for each row execute function public.garden_retired_guard();
commit;
