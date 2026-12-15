CREATE OR REPLACE FUNCTION public.lazy_acres_ancestry_person_photo_grid(p_gedcom_id text)
 RETURNS TABLE(photo_id uuid, title text, year_from integer, year_to integer, folder_era text, has_preview boolean, association text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
-- Resolve links once per person, not once per published photo.
 with face_links as materialized (
   select f.photo_id, bool_or(i.source_version='lightroom_gedcom_v1') as lightroom
   from public.lazy_acres_ancestry_face_identifications i
   join public.lazy_acres_ancestry_faces f on f.id=i.face_id
   where p_gedcom_id ~ '^I[0-9]+$' and i.gedcom_id=p_gedcom_id and i.status='catalog_linked'
     and i.source_version in ('lightroom_gedcom_v1','user-review-2026-12-02','name-reconciliation-2026-12-02')
   group by f.photo_id
 ), identity_events as (
   select n.photo_id, n.id, coalesce(n.reviewed_at,n.created_at) as event_time,
     upper(trim(both '@' from coalesce(n.gedcom_id,'')))=p_gedcom_id as current_match
   from public.lazy_acres_ancestry_photo_annotations n
   where p_gedcom_id ~ '^I[0-9]+$' and n.status='approved'
     and n.proposed_changes->>'value' in ('identity:identify','identity:confirm','identity:correct')
     and (upper(trim(both '@' from coalesce(n.gedcom_id,'')))=p_gedcom_id
       or (n.proposed_changes->>'value'='identity:correct'
         and upper(trim(both '@' from coalesce(n.proposed_changes->>'previous_gedcom_id','')))=p_gedcom_id))
 ), decisions as materialized (
   select distinct on (photo_id) photo_id, current_match as linked,
     bool_or(current_match) over (partition by photo_id) as has_approved_label
   from identity_events
   order by photo_id,event_time desc,id desc
 ), candidate_ids as (
   select photo_id from face_links
   union
   select photo_id from decisions where linked
   union
   select p.id from public.lazy_acres_ancestry_photos p
   where p_gedcom_id ~ '^I[0-9]+$' and p.published
   and exists(select 1 from regexp_split_to_table(coalesce(p.audit_source->'fields'->>'Genealogy person ID(s)',''),';') t(entry)
     where upper(substring(trim(t.entry) from '(I[0-9]+)$'))=p_gedcom_id)
 )
 select p.id,p.title,p.year_from,p.year_to,p.audit_source->'fields'->>'Current folder era label',
   exists(select 1 from public.lazy_acres_ancestry_thumbnails t where t.photo_id=p.id),
   case when d.has_approved_label then 'Approved identification'
     when f.lightroom then 'Recovered Lightroom name — GEDCOM record match'
     else 'Catalog name link — verify person before selecting' end
 from candidate_ids c
 join public.lazy_acres_ancestry_photos p on p.id=c.photo_id
 left join decisions d on d.photo_id=p.id
 left join face_links f on f.photo_id=p.id
 where p.published and d.linked is distinct from false
 order by p.year_from nulls last,p.title,p.id;
$function$;
