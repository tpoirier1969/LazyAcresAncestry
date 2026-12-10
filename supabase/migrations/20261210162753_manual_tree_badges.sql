-- Manual badges are separate from documented distinctions and private by default.
-- The existing archive-editor allowlist governs both the approved private tree
-- and this table. Never add an anonymous SELECT policy to these rows.
create table public.lazy_acres_ancestry_tree_badge_assignments (
  person_id text primary key check (person_id ~ '^I[A-Za-z0-9_]{1,79}$'),
  badges text[] not null check (
    cardinality(badges) between 1 and 7
    and array_ndims(badges) = 1
    and array_position(badges, null) is null
    and badges <@ array['royalty','nobility','military','clergy','indigenous','settlement','filles-du-roi']::text[]
  ),
  note text not null default '' check (char_length(note) <= 600),
  inherit_indigenous boolean not null default false
    check (not inherit_indigenous or 'indigenous' = any(badges))
);

alter table public.lazy_acres_ancestry_tree_badge_assignments enable row level security;
revoke all on public.lazy_acres_ancestry_tree_badge_assignments from public, anon, authenticated;
grant select, insert, update, delete on public.lazy_acres_ancestry_tree_badge_assignments to authenticated;
create policy lazy_acres_ancestry_tree_badge_assignments_editor
  on public.lazy_acres_ancestry_tree_badge_assignments
  for all to authenticated
  using (
    (select auth.uid()) is not null
    and coalesce((select auth.jwt())->>'is_anonymous', 'false') = 'false'
    and exists (
      select 1 from public.lazy_acres_ancestry_archive_editors as e
      where e.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) is not null
    and coalesce((select auth.jwt())->>'is_anonymous', 'false') = 'false'
    and exists (
      select 1 from public.lazy_acres_ancestry_archive_editors as e
      where e.user_id = (select auth.uid())
    )
  );
