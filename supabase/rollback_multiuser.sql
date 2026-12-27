-- Emergency rollback of public access, not a destructive schema downgrade.
-- Quarantine new accounts in place; never mix their rows with the legacy garden.
begin;
create or replace function public.garden_owner() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from garden_internal.legacy_account where user_id=auth.uid())
$$;
do $$
declare rel text;
begin
 foreach rel in array array['thoughts','categories','collections','thought_collections','garden_vectors','garden_groups','garden_settings'] loop
  execute format('create policy legacy_only on public.%I as restrictive for all to public using (public.garden_owner()) with check (public.garden_owner())',rel);
 end loop;
end $$;
create policy legacy_only on storage.objects as restrictive for all to public
 using(bucket_id<>'thought-images' or public.garden_owner())
 with check(bucket_id<>'thought-images' or public.garden_owner());
revoke execute on function public.garden_take_ai() from authenticated;
commit;
