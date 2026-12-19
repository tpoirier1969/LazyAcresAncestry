-- Public display projection from explicitly released historical vital corrections.
-- Never select the raw edit pairs, evidence payload, provenance, or non-vital data.
create view public.lazy_acres_ancestry_public_historical_events
with (security_barrier = true) as
select distinct on (target_id) target_id as person_id,
  p->>'old_birth' as old_birth,
  p->>'old_death' as old_death,
  p->>'death_date' as death_date,
  p->>'death_place' as death_place,
  p->>'burial_date' as burial_date,
  p->>'burial_place' as burial_place,
  p->>'source_url' as source_url
from public.lazy_acres_ancestry_genealogy_curations
cross join lateral (select payload->'release_historical_birth_withdrawal_v1' as p) approved
where active and kind = 'record_correction'
  and target_id ~ '^I[0-9]{1,20}$'
  and jsonb_typeof(p) = 'object'
  and p->>'old_birth' ~ '^(1[0-8][0-9]{2})$'
  and p->>'old_death' ~ '^[A-Za-z0-9 .-]{0,40}1[0-8][0-9]{2}$'
  and p->>'death_date' ~ '^([1-9]|[12][0-9]|3[01]) (JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) 1[0-8][0-9]{2}$'
  and p->>'burial_date' = p->>'death_date'
  and p->>'death_place' ~ '^[[:alpha:]][[:alpha:] .,''-]{1,130}$'
  and p->>'burial_place' ~ '^[[:alpha:]][[:alpha:] .,''-]{1,130}$'
  and p->>'source_url' ~ '^https://recherche[.]archives[.]haute-marne[.]fr/viewer/series/E/[A-Za-z0-9_/-]+/[?]img=[A-Za-z0-9_-]+[.]jpg$'
order by target_id, ordinal desc;

-- This deliberately owner-read projection is the sole newly granted surface.
-- The canonical table keeps its existing RLS/revocations.
revoke all on public.lazy_acres_ancestry_public_historical_events from public, anon, authenticated;
grant select on public.lazy_acres_ancestry_public_historical_events to anon, authenticated;
comment on view public.lazy_acres_ancestry_public_historical_events is
  'Read-only projection of explicitly released historical birth withdrawals with replacement death/burial facts; no raw curations.';
