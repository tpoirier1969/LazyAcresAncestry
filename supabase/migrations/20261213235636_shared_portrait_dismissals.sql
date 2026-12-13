-- One archive-wide review queue. The existing decision table remains private.
-- Publish only dismissal IDs already present in the published photo gallery.
create function public.lazy_acres_ancestry_shared_portrait_dismissals()
returns table(gedcom_id text)
language sql stable security definer set search_path = '' as $$
  with latest as materialized (
    select distinct on (d.gedcom_id) d.gedcom_id, d.candidates, d.reactivated_at
    from public.lazy_acres_ancestry_portrait_dismissals d
    order by d.gedcom_id, d.dismissed_at desc, d.editor_id desc
  ), available as materialized (
    select d.gedcom_id, d.candidates,
      public.lazy_acres_ancestry_portrait_candidate_snapshot(d.gedcom_id) as snapshot
    from latest d where d.reactivated_at is null
  )
  select a.gedcom_id from available a
  where a.snapshot <> '{}'::jsonb
    and not public.lazy_acres_ancestry_portrait_has_new_evidence(a.candidates, a.snapshot)
  order by a.gedcom_id
$$;

revoke all on function public.lazy_acres_ancestry_shared_portrait_dismissals()
  from public, anon, authenticated;
grant execute on function public.lazy_acres_ancestry_shared_portrait_dismissals()
  to anon, authenticated;

create or replace function public.lazy_acres_ancestry_review_portrait_dismissals()
returns table(gedcom_id text,dismissed_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid();
begin
  if who is null or not exists (select 1 from public.lazy_acres_ancestry_archive_editors e where e.user_id=who) then
    raise exception 'Researcher access required' using errcode='42501';
  end if;
  -- Keep the existing server-side reactivation latch. Public reads never write.
  update public.lazy_acres_ancestry_portrait_dismissals d set reactivated_at=now()
  where d.reactivated_at is null
    and public.lazy_acres_ancestry_portrait_has_new_evidence(
      d.candidates, public.lazy_acres_ancestry_portrait_candidate_snapshot(d.gedcom_id));
  return query select d.gedcom_id, max(d.dismissed_at)
    from public.lazy_acres_ancestry_portrait_dismissals d
    join public.lazy_acres_ancestry_shared_portrait_dismissals() s on s.gedcom_id=d.gedcom_id
    group by d.gedcom_id order by max(d.dismissed_at) desc,d.gedcom_id;
end;
$$;

create or replace function public.lazy_acres_ancestry_restore_portrait(p_gedcom_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid();
begin
  if who is null or not exists (select 1 from public.lazy_acres_ancestry_archive_editors e where e.user_id=who) then
    raise exception 'Researcher access required' using errcode='42501';
  end if;
  update public.lazy_acres_ancestry_portrait_dismissals d set reactivated_at=now()
  where d.gedcom_id=p_gedcom_id and d.reactivated_at is null;
  return true;
end;
$$;

revoke all on function public.lazy_acres_ancestry_review_portrait_dismissals(),
  public.lazy_acres_ancestry_restore_portrait(text) from public, anon, authenticated;
grant execute on function public.lazy_acres_ancestry_review_portrait_dismissals(),
  public.lazy_acres_ancestry_restore_portrait(text) to authenticated;
