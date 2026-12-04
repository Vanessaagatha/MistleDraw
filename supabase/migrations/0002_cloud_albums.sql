-- MistleDraw · Phase 4: albums in your account (optional backup).
-- Tables `albums` and `photos`, a private Storage bucket `photos` with files at
-- `<owner id>/<photo id>.jpg`, Row Level Security everywhere, and a 100-photo limit per account.
-- Run once in Supabase → SQL Editor, after 0001_profiles.sql. Safe to re-run.
--
-- Rules the database enforces (the app can't get around them):
--   · you only ever see or change your own albums, photos and files
--   · the owner is always the signed-in account (owner_id comes from auth.uid(), never from the app)
--   · a photo can only be in one of your own albums; the cover must be a photo of that album
--   · a file can only be uploaded for a photo row you created, at that row's exact path, as JPEG ≤ 10 MB
--   · at most 100 photos per account; one default album ("My Christmas Memories") that can't be deleted

-- ---------------------------------------------------------------- albums

create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  is_default boolean not null default false,
  cover_photo_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);
create unique index if not exists albums_one_default on public.albums (owner_id) where is_default;
create index if not exists albums_owner on public.albums (owner_id);

-- ---------------------------------------------------------------- photos

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  album_id uuid not null,
  -- The file's place in Storage, derived (never sent by the app).
  storage_path text generated always as (owner_id::text || '/' || id::text || '.jpg') stored,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  caption text not null default '' check (char_length(caption) <= 200),
  style text not null default 'original' check (style in ('original')),
  shots smallint not null check (shots between 1 and 8),
  width integer not null check (width between 1 and 10000),
  height integer not null check (height between 1 and 20000),
  bytes integer not null check (bytes between 1 and 10485760),
  thumb text not null check (thumb like 'data:image/jpeg;base64,%' and char_length(thumb) <= 150000),
  taken_at timestamptz not null default now(),
  uploaded_at timestamptz not null default now(),
  -- True once the file is really in Storage (set by mark_photo_uploaded, which checks).
  file_ready boolean not null default false,
  -- The album must belong to the same owner.
  foreign key (album_id, owner_id) references public.albums (id, owner_id),
  unique (owner_id, content_hash)
);
create index if not exists photos_album on public.photos (album_id);
create index if not exists photos_owner on public.photos (owner_id);

do $$ begin
  alter table public.albums add constraint albums_cover_fk foreign key (cover_photo_id) references public.photos (id) on delete set null;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- privileges + RLS

alter table public.albums enable row level security;
alter table public.photos enable row level security;

revoke all on public.albums, public.photos from anon, authenticated;
grant select, delete on public.albums to authenticated;
grant insert (id, name, is_default) on public.albums to authenticated;
grant update (name, cover_photo_id) on public.albums to authenticated;
grant select, delete on public.photos to authenticated;
grant insert (id, album_id, content_hash, caption, style, shots, width, height, bytes, thumb, taken_at) on public.photos to authenticated;
grant update (caption, album_id) on public.photos to authenticated;

drop policy if exists "albums: own" on public.albums;
create policy "albums: own" on public.albums for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "photos: own" on public.photos;
create policy "photos: own" on public.photos for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------- triggers

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists albums_touch on public.albums;
create trigger albums_touch before update on public.albums for each row execute function public.touch_updated_at();

-- The cover must be a photo in this album.
create or replace function public.albums_check_cover() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.cover_photo_id is not null and not exists (
    select 1 from public.photos p where p.id = new.cover_photo_id and p.album_id = new.id
  ) then
    raise exception using errcode = '23514', message = 'The cover must be a photo in this album.';
  end if;
  return new;
end $$;

drop trigger if exists albums_check_cover on public.albums;
create trigger albums_check_cover before insert or update of cover_photo_id on public.albums
  for each row execute function public.albums_check_cover();

-- The default album stays (it only goes with the whole account).
create or replace function public.albums_keep_default() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.is_default and exists (select 1 from auth.users u where u.id = old.owner_id) then
    raise exception using errcode = '42501', message = 'The default album can''t be deleted.';
  end if;
  return old;
end $$;

drop trigger if exists albums_keep_default on public.albums;
create trigger albums_keep_default before delete on public.albums
  for each row execute function public.albums_keep_default();

-- At most 100 photos per account (locked per owner so parallel uploads can't slip past).
create or replace function public.photos_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('mistledraw-photos:' || new.owner_id::text));
  if (select count(*) from public.photos p where p.owner_id = new.owner_id) >= 100 then
    raise exception using errcode = 'P0001', message = 'photo_limit_reached', hint = 'Each account can keep up to 100 photos.';
  end if;
  return new;
end $$;

drop trigger if exists photos_limit on public.photos;
create trigger photos_limit before insert on public.photos for each row execute function public.photos_limit();

-- Moving a photo out of an album that used it as cover clears that cover.
create or replace function public.photos_clear_cover() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.album_id is distinct from old.album_id then
    update public.albums set cover_photo_id = null where id = old.album_id and cover_photo_id = old.id;
  end if;
  return new;
end $$;

drop trigger if exists photos_clear_cover on public.photos;
create trigger photos_clear_cover after update of album_id on public.photos
  for each row execute function public.photos_clear_cover();

-- ---------------------------------------------------------------- functions the app calls

-- Your default album, created on first use.
create or replace function public.ensure_default_album() returns public.albums
language plpgsql security invoker set search_path = '' as $$
declare a public.albums;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select * into a from public.albums where owner_id = auth.uid() and is_default;
  if found then return a; end if;
  insert into public.albums (name, is_default) values ('My Christmas Memories', true)
    on conflict (owner_id) where is_default do nothing;
  select * into a from public.albums where owner_id = auth.uid() and is_default;
  return a;
end $$;

-- Delete an album: its photos move to the default album, or are deleted too.
-- Returns the Storage paths of deleted photos so the app can remove the files.
create or replace function public.delete_album(p_album uuid, p_delete_photos boolean default false) returns text[]
language plpgsql security invoker set search_path = '' as $$
declare
  target public.albums;
  fallback public.albums;
  paths text[] := '{}';
begin
  select * into target from public.albums where id = p_album; -- RLS: only your own
  if not found then raise exception 'album_not_found' using errcode = 'P0002'; end if;
  if target.is_default then raise exception using errcode = '42501', message = 'The default album can''t be deleted.'; end if;
  if p_delete_photos then
    with gone as (delete from public.photos where album_id = p_album returning storage_path)
    select coalesce(array_agg(storage_path), '{}') into paths from gone;
  else
    fallback := public.ensure_default_album();
    update public.photos set album_id = fallback.id where album_id = p_album;
  end if;
  delete from public.albums where id = p_album;
  return paths;
end $$;

-- Mark a photo's file as uploaded, only if the file is really there.
create or replace function public.mark_photo_uploaded(p_photo uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  update public.photos p set file_ready = true
  where p.id = p_photo and p.owner_id = auth.uid()
    and exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = p.storage_path);
  get diagnostics ok = row_count;
  return ok;
end $$;

revoke execute on function public.ensure_default_album(), public.delete_album(uuid, boolean), public.mark_photo_uploaded(uuid) from public, anon;
grant execute on function public.ensure_default_album(), public.delete_album(uuid, boolean), public.mark_photo_uploaded(uuid) to authenticated;
revoke execute on function public.albums_keep_default(), public.photos_limit() from public, anon, authenticated;

-- ---------------------------------------------------------------- storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg'];

drop policy if exists "photos bucket: upload own" on storage.objects;
create policy "photos bucket: upload own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(objects.name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.photos p
      where p.storage_path = objects.name and p.owner_id = (select auth.uid()) and not p.file_ready
    )
  );

drop policy if exists "photos bucket: read own" on storage.objects;
create policy "photos bucket: read own" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(objects.name))[1] = (select auth.uid())::text);

drop policy if exists "photos bucket: delete own" on storage.objects;
create policy "photos bucket: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(objects.name))[1] = (select auth.uid())::text);
-- No update policy: files are never overwritten.
