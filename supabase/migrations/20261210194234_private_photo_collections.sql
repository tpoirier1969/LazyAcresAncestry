-- Collections organize protected photos only; they do not confer access.
create table public.lazy_acres_ancestry_private_photo_collections (
  id text primary key default ('private-' || gen_random_uuid()::text),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  check (lower(name) not in ('all collections', 'all family photos', 'create new collection'))
);
create unique index lazy_acres_ancestry_private_photo_collection_names
  on public.lazy_acres_ancestry_private_photo_collections (lower(name));

-- Match the named destinations already offered in the archive. The private
-- membership is stored separately and is never queried by the public gallery.
insert into public.lazy_acres_ancestry_private_photo_collections (id, name) values
  ('unassigned', 'Unassigned'), ('hillman-kauppila', 'Hillman / Kauppila'),
  ('bucco-poirier', 'Bucco / Poirier'), ('kim', 'Kim’s extended family');

alter table public.lazy_acres_ancestry_private_photo_collections enable row level security;
revoke all on table public.lazy_acres_ancestry_private_photo_collections from public, anon, authenticated;
grant select on table public.lazy_acres_ancestry_private_photo_collections to authenticated;
create policy lazy_acres_ancestry_private_photo_collections_approved
  on public.lazy_acres_ancestry_private_photo_collections for select to authenticated
  using ((select auth.uid()) is not null
    and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'
    and exists (select 1 from public.lazy_acres_ancestry_archive_editors e where e.user_id = (select auth.uid())));

alter table public.lazy_acres_ancestry_private_photos
  add column collection_id text not null default 'unassigned'
    references public.lazy_acres_ancestry_private_photo_collections(id);
create index lazy_acres_ancestry_private_photos_collection_id
  on public.lazy_acres_ancestry_private_photos(collection_id, created_at desc);

-- Preserve the original upload RPC for clients already open. This wrapper
-- uses the same validation, ownership, deduplication and private storage path.
create function public.lazy_acres_ancestry_prepare_private_photo_in_collection(
  p_sha text, p_mime text, p_size integer, p_people text[], p_metadata jsonb,
  p_collection_id text, p_new_collection_name text
) returns text language plpgsql security definer set search_path='' as $$
declare
  v_path text;
  v_collection text := p_collection_id;
  v_name text := nullif(btrim(p_new_collection_name), '');
begin
  v_path := public.lazy_acres_ancestry_prepare_private_photo(p_sha, p_mime, p_size, p_people, p_metadata);
  if (v_name is null) = (v_collection is null) then
    raise exception 'Choose one collection or enter a new collection name' using errcode='22023';
  end if;
  if v_name is not null then
    if char_length(v_name) > 80 or lower(v_name) in ('all collections','all family photos','create new collection') then
      raise exception 'Invalid collection name' using errcode='22023';
    end if;
    insert into public.lazy_acres_ancestry_private_photo_collections(name) values(v_name)
      on conflict ((lower(name))) do nothing;
    select id into v_collection from public.lazy_acres_ancestry_private_photo_collections
      where lower(name)=lower(v_name);
  end if;
  if not exists(select 1 from public.lazy_acres_ancestry_private_photo_collections where id=v_collection) then
    raise exception 'Collection not found' using errcode='22023';
  end if;
  update public.lazy_acres_ancestry_private_photos set collection_id=v_collection
    where sha256=p_sha and not upload_finished and upload_owner=(select auth.uid());
  return v_path;
end;
$$;
revoke all on function public.lazy_acres_ancestry_prepare_private_photo_in_collection(text,text,integer,text[],jsonb,text,text) from public,anon,authenticated;
grant execute on function public.lazy_acres_ancestry_prepare_private_photo_in_collection(text,text,integer,text[],jsonb,text,text) to authenticated;
