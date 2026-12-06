-- Schema only: no archive images, identities or signed links in Git.
-- Usage: a trusted operator records documented private-copy permission, then uploads
-- to the private bucket with the Storage API; no browser or public-volume write grants.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lazy_acres_ancestry_private_photos', 'lazy_acres_ancestry_private_photos', false,
        20971520, array['image/jpeg','image/png','image/webp']);

create table public.lazy_acres_ancestry_private_photos (
  photo_key text primary key check (photo_key ~ '^[a-f0-9]{64}$'),
  sha256 text unique check (sha256 ~ '^[a-f0-9]{64}$'),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  person_ids text[] not null check (cardinality(person_ids) between 1 and 100
    and cardinality(array_remove(person_ids, null)) = cardinality(person_ids)),
  credit text not null check (char_length(btrim(credit)) between 1 and 500),
  source_url text not null check (source_url ~ '^https://[^[:space:]]+$'),
  identification text not null check (char_length(btrim(identification)) between 1 and 4000),
  provenance text not null check (char_length(btrim(provenance)) between 1 and 4000),
  rights_basis text not null check (rights_basis in ('source_only','private_permission','private_terms','public_license','public_domain')),
  rights_evidence text not null check (char_length(btrim(rights_evidence)) between 1 and 4000),
  original_path text unique check (original_path ~ ('^'||sha256||'/original\.(jpe?g|png|webp)$')),
  thumbnail_path text unique check (thumbnail_path is null or thumbnail_path ~ ('^'||sha256||'/thumbnail\.(jpe?g|png|webp)$')),
  created_at timestamptz not null default now(),
  check (
    (rights_basis = 'source_only' and original_path is null and thumbnail_path is null)
    or (rights_basis <> 'source_only' and sha256 is not null and original_path is not null)
  )
);
create index lazy_acres_ancestry_private_photos_person_ids
  on public.lazy_acres_ancestry_private_photos using gin (person_ids);

alter table public.lazy_acres_ancestry_private_photos enable row level security;
revoke all on table public.lazy_acres_ancestry_private_photos from public, anon, authenticated;
grant select on table public.lazy_acres_ancestry_private_photos to authenticated;
grant select, insert, update, delete on table public.lazy_acres_ancestry_private_photos to service_role;
create policy lazy_acres_ancestry_private_photos_approved
  on public.lazy_acres_ancestry_private_photos for select to authenticated
  using (
    (select auth.uid()) is not null
    and coalesce((select auth.jwt())->>'is_anonymous', 'false') = 'false'
    and exists (
      select 1 from public.lazy_acres_ancestry_archive_editors e
      where e.user_id = (select auth.uid())
    )
  );

-- Existing policies retain control of other applications' buckets. The
-- restrictive check also prevents a later broad allow policy from unprotecting
-- this bucket. RLS on the metadata subquery enforces family membership.
create policy lazy_acres_ancestry_private_photo_objects_read
  on storage.objects for select to authenticated
  using (
    bucket_id = 'lazy_acres_ancestry_private_photos'
    and exists (
      select 1 from public.lazy_acres_ancestry_private_photos p
      where p.original_path = name or p.thumbnail_path = name
    )
  );
create policy lazy_acres_ancestry_private_photo_objects_guard
  on storage.objects as restrictive for select to authenticated
  using (
    bucket_id <> 'lazy_acres_ancestry_private_photos'
    or exists (
      select 1 from public.lazy_acres_ancestry_private_photos p
      where p.original_path = name or p.thumbnail_path = name
    )
  );
create policy lazy_acres_ancestry_private_photo_objects_no_anon
  on storage.objects as restrictive for select to anon
  using (bucket_id <> 'lazy_acres_ancestry_private_photos');
-- The app uses read-only access. Protect originals even if an unrelated feature
-- has a broader permissive write policy; trusted upload/migration uses service role.
create policy lazy_acres_ancestry_private_photo_no_client_insert
  on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> 'lazy_acres_ancestry_private_photos');
create policy lazy_acres_ancestry_private_photo_no_client_update
  on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'lazy_acres_ancestry_private_photos')
  with check (bucket_id <> 'lazy_acres_ancestry_private_photos');
create policy lazy_acres_ancestry_private_photo_no_client_delete
  on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'lazy_acres_ancestry_private_photos');

