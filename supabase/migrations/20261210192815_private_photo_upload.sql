-- Single protected collection; upload access is narrower than gallery read access.
alter table public.lazy_acres_ancestry_private_photos
  add column upload_owner uuid,
  add column upload_finished boolean not null default true,
  add column original_filename text,
  add column capture_date_text text,
  add column location_text text,
  add column description text,
  add column original_size_bytes integer,
  alter column source_url drop not null,
  add constraint private_photo_source_only_has_link check (rights_basis <> 'source_only' or source_url is not null),
  add constraint private_photo_pending_has_owner check (upload_finished or (upload_owner is not null and original_path is not null)),
  add constraint private_photo_new_metadata_lengths check (
    char_length(original_filename) <= 255 and char_length(capture_date_text) <= 150 and char_length(location_text) <= 300 and char_length(description) <= 4000
  ),
  add constraint private_photo_original_size_limit check (original_size_bytes between 1 and 20971520);

alter policy lazy_acres_ancestry_private_photos_approved
  on public.lazy_acres_ancestry_private_photos
  using (upload_finished and (select auth.uid()) is not null
    and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'
    and exists (select 1 from public.lazy_acres_ancestry_archive_editors e where e.user_id = (select auth.uid())));

create function public.lazy_acres_ancestry_can_upload_private_photo()
returns boolean language sql stable security definer set search_path='' as $$
  select (select auth.uid()) is not null
    and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'
    and exists (select 1 from public.lazy_acres_ancestry_archive_admins a
      join public.lazy_acres_ancestry_archive_editors e on e.user_id = a.user_id
      where a.user_id=(select auth.uid()));
$$;
revoke all on function public.lazy_acres_ancestry_can_upload_private_photo() from public, anon, authenticated;
grant execute on function public.lazy_acres_ancestry_can_upload_private_photo() to authenticated;

create function public.lazy_acres_ancestry_can_write_photo_object(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
  select public.lazy_acres_ancestry_can_upload_private_photo()
    and exists (select 1 from public.lazy_acres_ancestry_private_photos p
      where p.original_path=p_path and not p.upload_finished and p.upload_owner=(select auth.uid()));
$$;
revoke all on function public.lazy_acres_ancestry_can_write_photo_object(text) from public, anon, authenticated;
grant execute on function public.lazy_acres_ancestry_can_write_photo_object(text) to authenticated;

-- Retain the independent hard anonymous denial. Broader policies cannot permit
-- arbitrary private-bucket writes for an authenticated account.
alter policy lazy_acres_ancestry_private_photo_no_client_insert
  on storage.objects to anon with check (bucket_id <> 'lazy_acres_ancestry_private_photos');
create policy lazy_acres_ancestry_private_photo_upload_guard on storage.objects
  as restrictive for insert to authenticated with check (
    bucket_id <> 'lazy_acres_ancestry_private_photos'
    or public.lazy_acres_ancestry_can_write_photo_object(name)
  );
create policy lazy_acres_ancestry_private_photo_upload_allowed on storage.objects
  for insert to authenticated with check (
    bucket_id = 'lazy_acres_ancestry_private_photos'
    and public.lazy_acres_ancestry_can_write_photo_object(name)
  );

create function public.lazy_acres_ancestry_prepare_private_photo(
  p_sha text, p_mime text, p_size integer, p_people text[], p_metadata jsonb
) returns text language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_ext text;
  v_path text;
  v_row public.lazy_acres_ancestry_private_photos%rowtype;
  v_source text := nullif(btrim(p_metadata->>'source_url'),'');
begin
  if not public.lazy_acres_ancestry_can_upload_private_photo() then
    raise exception 'Private upload is limited to archive administrators' using errcode='42501';
  end if;
  v_ext := case p_mime when 'image/jpeg' then 'jpeg' when 'image/png' then 'png' when 'image/webp' then 'webp' end;
  if p_sha is null or p_sha !~ '^[a-f0-9]{64}$' or v_ext is null or coalesce(p_size,0) not between 1 and 20971520
    or coalesce(cardinality(p_people),0) not between 1 and 100
    or exists (select 1 from unnest(p_people) x where x is null or x !~ '^I[A-Z0-9_]{1,95}$')
    or p_metadata is null or jsonb_typeof(p_metadata)<>'object'
    or p_metadata->>'confirmed_permission' is distinct from 'true'
    or (v_source is not null and v_source !~ '^https://[^/@[:space:]]+([/?#][^[:space:]]*)?$')
  then raise exception 'Invalid photo or missing permission'; end if;
  v_path := p_sha||'/original.'||v_ext;
  select * into v_row from public.lazy_acres_ancestry_private_photos where sha256=p_sha for update;
  if found then
    if v_row.upload_finished then raise exception 'This original already exists in Private photos' using errcode='23505'; end if;
    if v_row.upload_owner is distinct from v_uid or v_row.original_path is distinct from v_path or v_row.original_size_bytes is distinct from p_size
      then raise exception 'This upload already belongs to another pending entry' using errcode='23505'; end if;
    return v_path;
  end if;
  if exists(select 1 from public.lazy_acres_ancestry_photo_files f where f.sha256=p_sha)
    then raise exception 'This original already exists in the photo collection' using errcode='23505'; end if;
  insert into public.lazy_acres_ancestry_private_photos
    (photo_key,sha256,title,person_ids,credit,source_url,identification,provenance,rights_basis,rights_evidence,original_path,
     upload_owner,upload_finished,original_filename,capture_date_text,location_text,description,original_size_bytes)
  values (p_sha,p_sha,btrim(p_metadata->>'title'),array(select distinct x from unnest(p_people) x order by x),
     coalesce(nullif(btrim(p_metadata->>'credit'),''),'Photographer not recorded'),v_source,
     coalesce(nullif(btrim(p_metadata->>'identification'),''),'Linked by the uploader'),
     'Original file supplied through the signed-in family collection.',
     'private_permission','The uploader confirmed permission to share with approved family members only.',v_path,
     v_uid,false,nullif(btrim(p_metadata->>'original_filename'),''),nullif(btrim(p_metadata->>'capture_date_text'),''),
     nullif(btrim(p_metadata->>'location_text'),''),nullif(btrim(p_metadata->>'description'),''),p_size);
  return v_path;
end;
$$;

create function public.lazy_acres_ancestry_finish_private_photo(p_sha text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_row public.lazy_acres_ancestry_private_photos%rowtype;
  v_mime text;
begin
  if not public.lazy_acres_ancestry_can_upload_private_photo() then
    raise exception 'Private upload is limited to archive administrators' using errcode='42501';
  end if;
  select * into v_row from public.lazy_acres_ancestry_private_photos
    where sha256=p_sha and upload_owner=(select auth.uid()) for update;
  if not found then raise exception 'No pending upload belongs to this account'; end if;
  if v_row.upload_finished then return true; end if;
  v_mime := case when v_row.original_path like '%.jpeg' then 'image/jpeg'
    when v_row.original_path like '%.png' then 'image/png' else 'image/webp' end;
  if not exists (select 1 from storage.objects o where o.bucket_id='lazy_acres_ancestry_private_photos'
    and o.name=v_row.original_path and o.metadata->>'size'=v_row.original_size_bytes::text
    and o.metadata->>'mimetype'=v_mime) then
    raise exception 'The original file has not been verified in storage';
  end if;
  update public.lazy_acres_ancestry_private_photos set upload_finished=true where photo_key=v_row.photo_key;
  return true;
end;
$$;
revoke all on function public.lazy_acres_ancestry_prepare_private_photo(text,text,integer,text[],jsonb) from public,anon,authenticated;
revoke all on function public.lazy_acres_ancestry_finish_private_photo(text) from public,anon,authenticated;
grant execute on function public.lazy_acres_ancestry_prepare_private_photo(text,text,integer,text[],jsonb) to authenticated;
grant execute on function public.lazy_acres_ancestry_finish_private_photo(text) to authenticated;
