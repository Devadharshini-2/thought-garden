-- Apply after the multi-user, ownership and category upgrades.
begin;
alter table public.thoughts add column if not exists capture_id uuid;
create unique index if not exists garden_capture_once on public.thoughts(user_id,capture_id) where capture_id is not null;
create table if not exists public.garden_reflections(
 user_id uuid not null default auth.uid() references auth.users(id),
 week_start date not null, attempted_at timestamptz not null default now(),
 body text check(length(body)<=1500), source_ids text[] not null default '{}',
 primary key(user_id,week_start)
);
alter table public.garden_reflections enable row level security;
revoke all on public.garden_reflections from public,anon,authenticated;
grant select,insert,update on public.garden_reflections to authenticated;
drop policy if exists own_reflections on public.garden_reflections;
create policy own_reflections on public.garden_reflections for all to authenticated
 using(user_id=(select auth.uid()) and public.garden_owner())
 with check(user_id=(select auth.uid()) and public.garden_owner());

-- Atomic reservation: no automatic retry on reload; explicit retries after ten minutes.
create or replace function public.garden_claim_week(start_date date, manual boolean)
returns boolean language plpgsql security invoker set search_path=public as $$
begin
 insert into garden_reflections as r(week_start) values(start_date)
 on conflict(user_id,week_start) do update set attempted_at=now()
 where manual and r.attempted_at<=now()-interval '10 minutes';
 return found;
end $$;
revoke all on function public.garden_claim_week(date,boolean) from public,anon;
grant execute on function public.garden_claim_week(date,boolean) to authenticated;
alter table public.thoughts add column if not exists evolved_from text;
create or replace function public.garden_check_evolution() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
 if new.evolved_from is not null and not exists(
  select from thoughts where user_id=new.user_id and id::text=new.evolved_from and id<>new.id and image_url is null
 ) then raise exception 'Invalid evolution source'; end if;
 return new;
end $$;
drop trigger if exists garden_evolution_source on public.thoughts;
create trigger garden_evolution_source before insert or update of evolved_from on public.thoughts
 for each row execute function public.garden_check_evolution();
commit;
