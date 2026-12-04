-- Schema only: never commit private rows to source control.
-- The editor allowlist already has a self-read policy for authenticated users.
create table public.lazy_acres_ancestry_private_family_graph (
  slot boolean primary key default true check (slot),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and payload ? 'people' and jsonb_typeof(payload->'people') = 'array'
    and payload ? 'families' and jsonb_typeof(payload->'families') = 'array'
  )
);

alter table public.lazy_acres_ancestry_private_family_graph enable row level security;
revoke all on table public.lazy_acres_ancestry_private_family_graph from public, anon, authenticated;
grant select on table public.lazy_acres_ancestry_private_family_graph to authenticated;
grant select, insert, update, delete on table public.lazy_acres_ancestry_private_family_graph to service_role;

create policy lazy_acres_ancestry_private_family_graph_approved
  on public.lazy_acres_ancestry_private_family_graph for select to authenticated
  using (
    (select auth.uid()) is not null
    and coalesce((select auth.jwt())->>'is_anonymous', 'false') = 'false'
    and exists (
      select 1 from public.lazy_acres_ancestry_archive_editors as e
      where e.user_id = (select auth.uid())
    )
  );

-- An empty graph also lets approved readers distinguish access from no records.
insert into public.lazy_acres_ancestry_private_family_graph (payload)
values ('{"people":[],"families":[]}'::jsonb);
