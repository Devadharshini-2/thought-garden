-- Run after garden.sql. NULL = pending, empty = independent.
begin;
alter table public.thoughts
  add column if not exists group_title text,
  add column if not exists group_manual boolean not null default false;

create or replace function public.garden_group_guard() returns trigger
language plpgsql security invoker set search_path=public as $$
declare parent text;
begin
  if tg_op='INSERT' and new.image_url is null and new.merged_into is null then
    -- Serialize simultaneous captures; retain the second original for undo.
    perform pg_advisory_xact_lock(hashtextextended(btrim(new.content), 0));
    select id::text into parent from thoughts
      where merged_into is null and image_url is null and btrim(content)=btrim(new.content)
      limit 1;
    new.merged_into := parent;
  end if;
  if tg_op='UPDATE' and new.content is distinct from old.content and not new.group_manual then
    new.group_title := null;
  end if;
  if nullif(new.group_title,'') is not null then
    new.group_title := regexp_replace(btrim(new.group_title),'[[:space:]]+',' ','g');
    perform pg_advisory_xact_lock(hashtextextended(lower(new.group_title), 1));
    select group_title into parent from thoughts
      where lower(group_title)=lower(new.group_title) limit 1;
    new.group_title := coalesce(parent,new.group_title);
  end if;
  return new;
end $$;
drop trigger if exists garden_group_guard on public.thoughts;
create trigger garden_group_guard before insert or update of content,group_title on public.thoughts
for each row execute function public.garden_group_guard();
commit;
-- Undo automatic organization without touching edits, manual moves or originals:
-- update public.thoughts set group_title='' where not group_manual;
