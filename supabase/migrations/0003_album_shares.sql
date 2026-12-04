-- MistleDraw · Phase 6: share an album with a link.
-- Run once in Supabase → SQL Editor, after 0002_cloud_albums.sql. Safe to re-run.
--
-- How a link works:
--   · the app makes a random 256-bit token in the browser and puts it in the link (#/shared?t=…,
--     after the #, so it never reaches a web server's logs)
--   · only the token's SHA-256 is stored here, so the database never holds a usable link
--   · a link ends when it expires (1 to 30 days) or when the owner turns it off (revoked, for good)
--   · anyone with a live link can see that one album's names, captions and small previews through
--     shared_album(); full-size photos come as short-lived signed URLs from the `shared-photos`
--     Edge Function, which checks the token the same way (shared_album_paths, server-only)
--   · nothing else is reachable: no other albums, no emails, no owner ids, no way to change anything

create table if not exists public.album_shares (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  -- Only your own album; the link goes when the album goes.
  foreign key (album_id, owner_id) references public.albums (id, owner_id) on delete cascade
);
create index if not exists album_shares_album on public.album_shares (album_id);

alter table public.album_shares enable row level security;
revoke all on public.album_shares from anon, authenticated;
grant select, delete on public.album_shares to authenticated;
grant insert (album_id, token_hash, expires_at) on public.album_shares to authenticated;
grant update (revoked_at) on public.album_shares to authenticated;

drop policy if exists "album_shares: own" on public.album_shares;
create policy "album_shares: own" on public.album_shares for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- New links: expire within 1 hour to 30 days, at most 10 live links per album.
create or replace function public.album_shares_check_new() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.expires_at < now() + interval '1 hour' or new.expires_at > now() + interval '30 days 1 minute' then
    raise exception using errcode = '23514', message = 'share_expiry_invalid';
  end if;
  new.revoked_at := null;
  new.created_at := now();
  if (select count(*) from public.album_shares s
      where s.album_id = new.album_id and s.revoked_at is null and s.expires_at > now()) >= 10 then
    raise exception using errcode = 'P0001', message = 'share_limit_reached';
  end if;
  return new;
end $$;

drop trigger if exists album_shares_check_new on public.album_shares;
create trigger album_shares_check_new before insert on public.album_shares
  for each row execute function public.album_shares_check_new();

-- Turning a link off is for good, and the time is the server's.
create or replace function public.album_shares_revoke_once() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.revoked_at is not null then
    new.revoked_at := old.revoked_at;
  elsif new.revoked_at is not null then
    new.revoked_at := now();
  end if;
  return new;
end $$;

drop trigger if exists album_shares_revoke_once on public.album_shares;
create trigger album_shares_revoke_once before update on public.album_shares
  for each row execute function public.album_shares_revoke_once();

-- ---------------------------------------------------------------- reading a shared album

-- The live share for a token, or an error: share_not_found (unknown/malformed) or share_expired (expired/turned off).
create or replace function public.share_for_token(p_token text) returns public.album_shares
language plpgsql stable security definer set search_path = '' as $$
declare s public.album_shares;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception using errcode = 'P0002', message = 'share_not_found';
  end if;
  select * into s from public.album_shares where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if not found then raise exception using errcode = 'P0002', message = 'share_not_found'; end if;
  if s.revoked_at is not null or s.expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'share_expired';
  end if;
  return s;
end $$;

-- What a link shows: album name, who shared it (display name only), when it ends, and the photos'
-- previews and captions. For anyone holding the link, signed in or not.
create or replace function public.shared_album(p_token text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare s public.album_shares; result json;
begin
  s := public.share_for_token(p_token);
  select json_build_object(
    'album', a.name,
    'from', coalesce((select pr.display_name from public.profiles pr where pr.id = a.owner_id), 'A friend'),
    'expires_at', s.expires_at,
    'photos', coalesce((
      select json_agg(json_build_object(
        'id', p.id, 'caption', p.caption, 'thumb', p.thumb, 'shots', p.shots,
        'width', p.width, 'height', p.height, 'taken_at', p.taken_at
      ) order by p.taken_at desc)
      from public.photos p where p.album_id = a.id and p.file_ready
    ), '[]'::json)
  ) into result
  from public.albums a where a.id = s.album_id;
  return result;
end $$;

-- Storage paths of a shared album's photos: only for the Edge Function (service role), never the browser.
create or replace function public.shared_album_paths(p_token text) returns table (id uuid, storage_path text)
language plpgsql stable security definer set search_path = '' as $$
declare s public.album_shares;
begin
  s := public.share_for_token(p_token);
  return query select p.id, p.storage_path from public.photos p where p.album_id = s.album_id and p.file_ready;
end $$;

revoke execute on function public.share_for_token(text), public.shared_album(text), public.shared_album_paths(text) from public, anon, authenticated;
revoke execute on function public.album_shares_check_new(), public.album_shares_revoke_once() from public, anon, authenticated;
grant execute on function public.shared_album(text) to anon, authenticated;
grant execute on function public.shared_album_paths(text) to service_role;
