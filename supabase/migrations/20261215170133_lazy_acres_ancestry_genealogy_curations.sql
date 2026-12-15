-- Canonical reviewed genealogy changes. The original GEDCOM remains immutable.
-- Raw evidence and before/after text stay unavailable to browser sessions.
create table public.lazy_acres_ancestry_genealogy_curations (
  entry_key text primary key check (entry_key <> ''),
  kind text not null check (kind in ('person_merge', 'family_merge', 'record_correction', 'record_addition', 'retire_if_unreferenced')),
  ordinal integer not null check (ordinal >= 0),
  target_id text not null check (target_id ~ '^[A-Za-z0-9_]+$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  provenance jsonb not null check (jsonb_typeof(provenance) = 'object' and provenance <> '{}'::jsonb),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (kind, ordinal),
  check (case
    when kind = 'record_addition' then coalesce(jsonb_typeof(payload->'record') = 'string', false)
    when kind = 'record_correction' then coalesce(jsonb_typeof(payload->'changes') = 'array' and payload->>'id' = target_id, false)
    when kind = 'retire_if_unreferenced' then coalesce(payload->>'id' = target_id, false)
    else coalesce(payload->>'keep' = target_id and payload->>'remove' <> target_id, false)
  end)
);
alter table public.lazy_acres_ancestry_genealogy_curations enable row level security;
revoke all on table public.lazy_acres_ancestry_genealogy_curations from public, anon, authenticated, service_role;
grant select, insert, update on table public.lazy_acres_ancestry_genealogy_curations to service_role;
comment on table public.lazy_acres_ancestry_genealogy_curations is
  'Canonical approved genealogy operations and documentary records. Private source inputs; never serve payloads directly to browsers.';

