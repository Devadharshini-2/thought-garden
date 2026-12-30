-- Apply after multiuser.sql. Existing rows and independent transcripts are untouched.
begin;
create or replace function public.garden_check_reference() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
 if tg_table_name='garden_vectors' then
   if not exists(select from thoughts where user_id=new.user_id and id::text=new.seed)
     then raise exception 'Invalid vector source'; end if;
   return new;
 end if;
 if new.image_url is not null and (tg_op='INSERT' or new.image_url is distinct from old.image_url)
    and not garden_file_allowed(new.image_url) then raise exception 'Invalid image path'; end if;
 if new.source_image_id is not null and (tg_op='INSERT' or new.source_image_id is distinct from old.source_image_id)
    and not exists(select from thoughts where user_id=new.user_id and id::text=new.source_image_id and image_url is not null)
    then raise exception 'Invalid transcript source'; end if;
 if new.merged_into is not null and (tg_op='INSERT' or new.merged_into is distinct from old.merged_into)
    and not exists(select from thoughts where user_id=new.user_id and id::text=new.merged_into and id<>new.id)
    then raise exception 'Invalid merge source'; end if;
 if new.roots is not null and (tg_op='INSERT' or new.roots is distinct from old.roots)
    and exists(select from jsonb_array_elements(new.roots) r where not exists(
      select from thoughts where user_id=new.user_id and id::text=r->>'id'))
    then raise exception 'Invalid connection'; end if;
 return new;
end $$;
drop trigger if exists garden_verify_refs on public.thoughts;
create trigger garden_verify_refs before insert or update of image_url,source_image_id,merged_into,roots on public.thoughts
 for each row execute function public.garden_check_reference();
drop trigger if exists garden_verify_refs on public.garden_vectors;
create trigger garden_verify_refs before insert or update of seed on public.garden_vectors
 for each row execute function public.garden_check_reference();
-- Also constrain settings if additional permissive policies are installed.
drop policy if exists settings_guard on public.garden_settings;
create policy settings_guard on public.garden_settings as restrictive for all to public
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
commit;
