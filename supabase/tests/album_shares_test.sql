-- Permission tests for album share links. Runs in a transaction and rolls back.
begin;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'gatha@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'raka@example.com');

create function pg_temp.as_user(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
$$;
create function pg_temp.h(t text) returns text language sql as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
-- 43-character base64url tokens, like the app makes
create function pg_temp.tok(c text) returns text language sql as $$ select repeat(c, 43) $$;

create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated, anon, service_role;

set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

do $$
declare trip uuid; p1 uuid;
begin
  perform public.ensure_default_album();
  insert into public.albums (name) values ('Ski trip') returning id into trip;
  insert into public.photos (album_id, content_hash, caption, shots, width, height, bytes, thumb)
    values (trip, lpad('1', 64, '0'), 'First snow', 3, 900, 2134, 300000, 'data:image/jpeg;base64,AAAA') returning id into p1;
  insert into ids values ('trip', trip), ('p1', p1);
end $$;

reset role;
update public.photos set file_ready = true where id = (select v from ids where k = 'p1');
-- a second photo whose upload never finished: never shown
insert into public.photos (owner_id, album_id, content_hash, shots, width, height, bytes, thumb)
  values ('aaaaaaaa-0000-0000-0000-000000000001', (select v from ids where k = 'trip'), lpad('2', 64, '0'), 3, 1, 1, 1, 'data:image/jpeg;base64,AAAA');
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

do $$
declare trip uuid := (select v from ids where k = 'trip'); s1 uuid; n int; j json;
begin
  -- create a link: only the hash is stored, owner from auth.uid()
  insert into public.album_shares (album_id, token_hash, expires_at)
    values (trip, pg_temp.h(pg_temp.tok('a')), now() + interval '7 days') returning id into s1;
  assert (select owner_id from public.album_shares where id = s1) = 'aaaaaaaa-0000-0000-0000-000000000001', 'owner from auth.uid()';
  insert into ids values ('s1', s1);

  -- expiry must be 1 hour to 30 days
  begin
    insert into public.album_shares (album_id, token_hash, expires_at) values (trip, pg_temp.h(pg_temp.tok('b')), now() + interval '90 days');
    assert false, 'expiry over 30 days refused';
  exception when check_violation then null; end;
  begin
    insert into public.album_shares (album_id, token_hash, expires_at) values (trip, pg_temp.h(pg_temp.tok('b')), now() - interval '1 day');
    assert false, 'expiry in the past refused';
  exception when check_violation then null; end;

  -- can't pre-revoke or backdate via insert (only these columns are insertable)
  begin
    insert into public.album_shares (album_id, token_hash, expires_at, created_at) values (trip, pg_temp.h(pg_temp.tok('b')), now() + interval '1 day', now() - interval '1 year');
    assert false, 'created_at not insertable';
  exception when insufficient_privilege then null; end;

  -- 10 live links per album at most
  for i in 1..9 loop
    insert into public.album_shares (album_id, token_hash, expires_at) values (trip, lpad(to_hex(100 + i), 64, '0'), now() + interval '1 day');
  end loop;
  begin
    insert into public.album_shares (album_id, token_hash, expires_at) values (trip, lpad('ff', 64, '0'), now() + interval '1 day');
    assert false, '11th live link refused';
  exception when raise_exception then null; end;
  delete from public.album_shares where token_hash like '00000000%';
  select count(*) into n from public.album_shares;
  assert n = 1, 'own links deletable';

  -- the owner can read their own shared album through the link too
  j := public.shared_album(pg_temp.tok('a'));
  assert j->>'album' = 'Ski trip', 'album name';
  assert json_array_length(j->'photos') = 1, 'only finished photos';
  assert j->'photos'->0->>'caption' = 'First snow', 'caption';
  assert (j->'photos'->0) ->> 'storage_path' is null, 'no storage paths';
  assert j::text not like '%aaaaaaaa%', 'no owner id in the answer';
  assert j::text not like '%gatha@%', 'no email in the answer';

  -- the browser can't get file paths
  begin
    perform public.shared_album_paths(pg_temp.tok('a'));
    assert false, 'paths only for the service role';
  exception when insufficient_privilege then null; end;
end $$;

-- ===== Someone else (signed in) can't see, change or revoke Gatha's links, nor make links to her album
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
declare n int;
begin
  select count(*) into n from public.album_shares;
  assert n = 0, 'other links invisible';
  update public.album_shares set revoked_at = now();
  delete from public.album_shares;
  begin
    insert into public.album_shares (album_id, token_hash, expires_at)
      values ((select v from ids where k = 'trip'), pg_temp.h(pg_temp.tok('z')), now() + interval '1 day');
    assert false, 'no links to someone else''s album';
  exception when foreign_key_violation or insufficient_privilege then null; end;
  -- but with the link, the shared album is readable
  assert public.shared_album(pg_temp.tok('a'))->>'album' = 'Ski trip', 'link works for others';
end $$;

-- ===== Signed out (anon): the link works; nothing else does
reset role;
do $$ begin
  assert (select revoked_at from public.album_shares where id = (select v from ids where k = 's1')) is null, 'other user could not revoke';
end $$;
set local role anon;
select set_config('request.jwt.claims', '', true);
do $$
declare n int;
begin
  assert public.shared_album(pg_temp.tok('a'))->>'from' = 'gatha', 'shared by display name';
  begin select count(*) into n from public.album_shares; assert false, 'anon reads no table';
  exception when insufficient_privilege then null; end;
  begin select count(*) into n from public.photos; assert false, 'anon reads no photos';
  exception when insufficient_privilege then null; end;
  begin perform public.shared_album(pg_temp.tok('q')); assert false, 'unknown token';
  exception when no_data_found then assert sqlerrm = 'share_not_found'; end;
  begin perform public.shared_album('short'); assert false, 'malformed token';
  exception when no_data_found then assert sqlerrm = 'share_not_found'; end;
end $$;

-- ===== The Edge Function (service role) gets the paths for a live link only
reset role;
set local role service_role;
do $$
declare n int;
begin
  select count(*) into n from public.shared_album_paths(pg_temp.tok('a'));
  assert n = 1, 'one finished photo path';
  assert (select storage_path from public.shared_album_paths(pg_temp.tok('a'))) like 'aaaaaaaa-0000-0000-0000-000000000001/%.jpg', 'path in owner folder';
end $$;

-- ===== Revoke: for good, with the server's time
reset role;
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
do $$
declare s1 uuid := (select v from ids where k = 's1'); t timestamptz;
begin
  update public.album_shares set revoked_at = '2000-01-01' where id = s1;
  t := (select revoked_at from public.album_shares where id = s1);
  assert t > now() - interval '1 minute', 'server time, not the client''s';
  update public.album_shares set revoked_at = null where id = s1;
  assert (select revoked_at from public.album_shares where id = s1) = t, 'cannot be switched back on';
  begin perform public.shared_album(pg_temp.tok('a')); assert false, 'revoked link';
  exception when raise_exception then assert sqlerrm = 'share_expired'; end;
end $$;

-- ===== Expired links stop working; deleting the album removes its links
reset role;
insert into public.album_shares (owner_id, album_id, token_hash, expires_at)
  values ('aaaaaaaa-0000-0000-0000-000000000001', (select v from ids where k = 'trip'), pg_temp.h(pg_temp.tok('e')), now() + interval '2 hours');
update public.album_shares set expires_at = now() - interval '1 second' where token_hash = pg_temp.h(pg_temp.tok('e'));
set local role anon;
do $$ begin
  begin perform public.shared_album(pg_temp.tok('e')); assert false, 'expired link';
  exception when raise_exception then assert sqlerrm = 'share_expired'; end;
end $$;
reset role;
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select public.delete_album((select v from ids where k = 'trip'), true);
reset role;
do $$ begin
  assert (select count(*) from public.album_shares) = 0, 'links go with the album';
end $$;

select 'album share tests passed';
rollback;
