-- Public display data only. The editor assignments remain the source of truth.
-- I_LAA_PRIVATE_ is reserved for every person in the protected graph.
-- Manual feather assignments and inheritance are never published by this feed.
create schema if not exists lazy_acres_ancestry_internal;
revoke all on schema lazy_acres_ancestry_internal from public, anon, authenticated;

create table public.lazy_acres_ancestry_public_tree_badges (
  person_id text primary key
    references public.lazy_acres_ancestry_tree_badge_assignments(person_id) on delete cascade
    check (person_id !~* '^I_LAA_PRIVATE_'),
  badges text[] not null check (
    array_position(badges, null) is null
    and badges <@ array['royalty','nobility','military','clergy','settlement','filles-du-roi']::text[]
  )
);
alter table public.lazy_acres_ancestry_public_tree_badges enable row level security;
revoke all on public.lazy_acres_ancestry_public_tree_badges from public, anon, authenticated;
grant select on public.lazy_acres_ancestry_public_tree_badges to anon, authenticated;
create policy lazy_acres_ancestry_public_tree_badges_read
  on public.lazy_acres_ancestry_public_tree_badges
  for select to anon, authenticated using (cardinality(badges) > 0);

-- Only the validated editor assignment write invokes this trigger. It writes
-- the projection, never grants client writes or reads of the private records.
create function lazy_acres_ancestry_internal.lazy_acres_ancestry_project_tree_badges()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.person_id !~* '^I_LAA_PRIVATE_' then
    insert into public.lazy_acres_ancestry_public_tree_badges (person_id, badges)
    values (new.person_id, array_remove(new.badges, 'indigenous'))
    on conflict (person_id) do update set badges = excluded.badges;
  end if;
  return new;
end;
$$;
revoke all on function lazy_acres_ancestry_internal.lazy_acres_ancestry_project_tree_badges()
  from public, anon, authenticated;

create trigger lazy_acres_ancestry_project_tree_badges
after insert or update of badges on public.lazy_acres_ancestry_tree_badge_assignments
for each row execute function lazy_acres_ancestry_internal.lazy_acres_ancestry_project_tree_badges();

insert into public.lazy_acres_ancestry_public_tree_badges (person_id, badges)
select person_id, array_remove(badges, 'indigenous')
from public.lazy_acres_ancestry_tree_badge_assignments
where person_id !~* '^I_LAA_PRIVATE_'
on conflict (person_id) do nothing;
