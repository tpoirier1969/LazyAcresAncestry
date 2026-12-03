-- Account-scoped review decisions. Archive records and portraits are read-only here.
create table public.lazy_acres_ancestry_portrait_dismissals (
  editor_id uuid not null references auth.users(id) on delete cascade,
  gedcom_id text not null check (gedcom_id ~ '^I[0-9]+$'),
  candidates jsonb not null check (jsonb_typeof(candidates) = 'object'),
  dismissed_at timestamptz not null default now(),
  reactivated_at timestamptz,
  primary key (editor_id, gedcom_id)
);
alter table public.lazy_acres_ancestry_portrait_dismissals enable row level security;
revoke all on public.lazy_acres_ancestry_portrait_dismissals from public, anon, authenticated;

-- No client execution. Use actual preview bytes, not a generic last-modified timestamp.
create function public.lazy_acres_ancestry_portrait_candidate_snapshot(p_gedcom_id text)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(g.photo_id::text,
    jsonb_build_object(
      'preview', case when g.has_preview then encode(sha256(t.jpeg), 'hex') end,
      'association', g.association,
      'identity', coalesce((select jsonb_agg(e.one order by e.one::text) from (
        select jsonb_build_array('annotation', a.id, a.proposed_changes->>'value', a.region) as one
        from public.lazy_acres_ancestry_photo_annotations a
        where a.photo_id = g.photo_id and a.status = 'approved'
          and upper(trim(both '@' from a.gedcom_id)) = p_gedcom_id
          and a.proposed_changes->>'value' in ('identity:identify','identity:confirm','identity:correct')
        union all
        select jsonb_build_array('face', f.id, f.region->'corners')
        from public.lazy_acres_ancestry_faces f
        join public.lazy_acres_ancestry_face_identifications i on i.face_id = f.id
        where f.photo_id = g.photo_id and i.gedcom_id = p_gedcom_id
          and i.status = 'catalog_linked'
      ) e), '[]'::jsonb)
    )), '{}'::jsonb)
  from public.lazy_acres_ancestry_person_photo_grid(p_gedcom_id) g
  left join public.lazy_acres_ancestry_thumbnails t on t.photo_id = g.photo_id;
$$;

create function public.lazy_acres_ancestry_portrait_has_new_evidence(before_set jsonb, after_set jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select exists (
    select 1 from jsonb_each(after_set) a
    where not (before_set ? a.key)
       or (a.value->>'preview' is not null and
           (before_set->a.key->>'preview') is distinct from (a.value->>'preview'))
       or (before_set->a.key->>'association') is distinct from (a.value->>'association')
       or (before_set->a.key->'identity') is distinct from (a.value->'identity')
  );
$$;

create function public.lazy_acres_ancestry_dismiss_portrait(p_gedcom_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); available jsonb;
begin
  if who is null or not exists (select 1 from public.lazy_acres_ancestry_archive_editors e where e.user_id=who) then
    raise exception 'Researcher access required' using errcode='42501';
  end if;
  if p_gedcom_id is null or p_gedcom_id !~ '^I[0-9]+$' then
    raise exception 'Invalid GEDCOM identifier' using errcode='22023';
  end if;
  if exists (select 1 from public.lazy_acres_ancestry_profile_photo_index() p where p.gedcom_id=p_gedcom_id) then
    raise exception 'This person already has a usable portrait';
  end if;
  available := public.lazy_acres_ancestry_portrait_candidate_snapshot(p_gedcom_id);
  if available = '{}'::jsonb then
    raise exception 'No associated photographs; this person is not in the missing portraits queue';
  end if;
  insert into public.lazy_acres_ancestry_portrait_dismissals(editor_id,gedcom_id,candidates)
  values(who,p_gedcom_id,available)
  on conflict(editor_id,gedcom_id) do update
    set candidates=excluded.candidates, dismissed_at=now(), reactivated_at=null;
  return true;
end;
$$;

create function public.lazy_acres_ancestry_review_portrait_dismissals()
returns table(gedcom_id text,dismissed_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid();
begin
  if who is null or not exists (select 1 from public.lazy_acres_ancestry_archive_editors e where e.user_id=who) then
    raise exception 'Researcher access required' using errcode='42501';
  end if;
  update public.lazy_acres_ancestry_portrait_dismissals d set reactivated_at=now()
  where d.editor_id=who and d.reactivated_at is null
    and public.lazy_acres_ancestry_portrait_has_new_evidence(
      d.candidates, public.lazy_acres_ancestry_portrait_candidate_snapshot(d.gedcom_id));
  return query select d.gedcom_id,d.dismissed_at
    from public.lazy_acres_ancestry_portrait_dismissals d
    where d.editor_id=who and d.reactivated_at is null order by d.dismissed_at desc,d.gedcom_id;
end;
$$;

create function public.lazy_acres_ancestry_restore_portrait(p_gedcom_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid();
begin
  if who is null or not exists (select 1 from public.lazy_acres_ancestry_archive_editors e where e.user_id=who) then
    raise exception 'Researcher access required' using errcode='42501';
  end if;
  update public.lazy_acres_ancestry_portrait_dismissals d set reactivated_at=now()
  where d.editor_id=who and d.gedcom_id=p_gedcom_id and d.reactivated_at is null;
  return true;
end;
$$;

revoke all on function public.lazy_acres_ancestry_portrait_candidate_snapshot(text) from public,anon,authenticated;
revoke all on function public.lazy_acres_ancestry_portrait_has_new_evidence(jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.lazy_acres_ancestry_dismiss_portrait(text) from public,anon,authenticated;
revoke all on function public.lazy_acres_ancestry_review_portrait_dismissals() from public,anon,authenticated;
revoke all on function public.lazy_acres_ancestry_restore_portrait(text) from public,anon,authenticated;
grant execute on function public.lazy_acres_ancestry_dismiss_portrait(text),
  public.lazy_acres_ancestry_review_portrait_dismissals(),
  public.lazy_acres_ancestry_restore_portrait(text) to authenticated;
