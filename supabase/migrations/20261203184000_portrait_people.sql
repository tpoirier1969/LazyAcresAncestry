-- Portrait-picker evidence is private to archive editors. Do not return raw notes.
create function public.lazy_acres_ancestry_portrait_people(p_photo_id uuid, p_gedcom_id text)
returns table(label text, gedcom_id text, certainty text, source text, region jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or not exists(
   select 1 from public.lazy_acres_ancestry_archive_editors e where e.user_id=auth.uid()
 ) then raise exception 'Researcher access required' using errcode='42501'; end if;

 if p_gedcom_id is null or p_gedcom_id !~ '^I[0-9]+$' or not exists(
   select 1 from public.lazy_acres_ancestry_photos p
   where p.id=p_photo_id and p.published
     and public.lazy_acres_ancestry_has_photo_person(p.id,p_gedcom_id)
 ) then return; end if;

 return query
 with reviewed as (
   select nullif(trim(a.proposed_changes->>'person_name'),'') as name,
     nullif(upper(trim(both '@' from a.gedcom_id)),'') as gid,
     case when a.status='approved' then 'confirmed' else 'tentative' end as rating,
     'Archive identification'::text as provenance,
     case when a.region->>'coordinate_space'='normalized-preview-v1'
       and a.region->>'preview_sha256' ~ '^[a-f0-9]{64}$'
       and a.region ?& array['x','y','width','height']
     then jsonb_build_object('x',a.region->'x','y',a.region->'y','width',a.region->'width',
       'height',a.region->'height','preview_sha256',a.region->>'preview_sha256') end as position
   from public.lazy_acres_ancestry_photo_annotations a
   where a.photo_id=p_photo_id and a.annotation_type='person'
     and a.status in ('approved','proposed','needs_review')
     and a.proposed_changes->>'value' in ('identity:identify','identity:confirm','identity:correct')
 ), catalog as (
   select nullif(trim(f.original_tag),'') as name,
     case when count(distinct i.gedcom_id)=1 then min(i.gedcom_id) end as gid,
     case when count(distinct i.gedcom_id)=1 then 'tentative' else 'tag' end as rating,
     'Lightroom face tag'::text as provenance, null::jsonb as position
   from public.lazy_acres_ancestry_faces f
   left join public.lazy_acres_ancestry_face_identifications i
     on i.face_id=f.id and i.status='catalog_linked'
     and i.source_version in ('lightroom_gedcom_v1','user-review-2026-12-02','name-reconciliation-2026-12-02')
     and public.lazy_acres_ancestry_has_photo_person(f.photo_id,i.gedcom_id)
   where f.photo_id=p_photo_id and f.region->>'source'='lightroom_catalog'
   group by f.id,f.original_tag
 ), source_tags as (
   select nullif(trim(entry),'') as name,null::text as gid,'tag'::text as rating,
     'Imported person-like tag'::text as provenance,null::jsonb as position
   from public.lazy_acres_ancestry_photos p
   cross join lateral unnest(string_to_array(p.original_metadata->>'Person-like tags (not verified)',';')) x(entry)
   where p.id=p_photo_id
     and not exists(select 1 from catalog c where lower(c.name)=lower(trim(x.entry)))
 )
 select distinct people.name,people.gid,people.rating,people.provenance,people.position
 from (select * from reviewed union all select * from catalog union all select * from source_tags) people
 where people.name is not null or people.gid is not null;
end;
$$;
revoke all on function public.lazy_acres_ancestry_portrait_people(uuid,text) from public,anon,authenticated;
grant execute on function public.lazy_acres_ancestry_portrait_people(uuid,text) to authenticated;
