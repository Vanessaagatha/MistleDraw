-- Permission tests for albums, photos and the photos bucket. Runs in a transaction and rolls back.
begin;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'gatha@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'raka@example.com');

create function pg_temp.as_user(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
$$;
create function pg_temp.thumb() returns text language sql as $$ select 'data:image/jpeg;base64,AAAA' $$;
create function pg_temp.hash(n int) returns text language sql as $$ select lpad(to_hex(n), 64, '0') $$;

-- ===== Gatha
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

do $$
declare d public.albums; d2 public.albums; trip uuid; p1 uuid; p2 uuid; n int;
begin
  d := public.ensure_default_album();
  d2 := public.ensure_default_album();
  assert d.id = d2.id and d.name = 'My Christmas Memories' and d.is_default, 'one default album';

  insert into public.albums (name) values ('Ski trip') returning id into trip;
  assert (select owner_id from public.albums where id = trip) = 'aaaaaaaa-0000-0000-0000-000000000001', 'owner from auth.uid()';

  insert into public.photos (album_id, content_hash, shots, width, height, bytes, thumb)
    values (trip, pg_temp.hash(1), 3, 900, 2134, 300000, pg_temp.thumb()) returning id into p1;
  insert into public.photos (album_id, content_hash, shots, width, height, bytes, thumb)
    values (trip, pg_temp.hash(2), 4, 900, 2762, 400000, pg_temp.thumb()) returning id into p2;
  assert (select storage_path from public.photos where id = p1) = 'aaaaaaaa-0000-0000-0000-000000000001/' || p1 || '.jpg', 'derived storage path';

  -- duplicate image
  begin
    insert into public.photos (album_id, content_hash, shots, width, height, bytes, thumb) values (trip, pg_temp.hash(1), 3, 900, 2134, 1, pg_temp.thumb());
    raise exception 'FAIL: duplicate hash';
  exception when unique_violation then null; end;

  -- cover: must be in the album; moving it away clears it
  update public.albums set cover_photo_id = p1 where id = trip;
  begin
    update public.albums set cover_photo_id = p1 where id = d.id;
    raise exception 'FAIL: cover from another album';
  exception when check_violation then null; end;
  update public.photos set album_id = d.id where id = p1;
  assert (select cover_photo_id from public.albums where id = trip) is null, 'cover cleared on move';

  -- storage: upload only for own pending photo, exact path
  insert into storage.objects (bucket_id, name) values ('photos', 'aaaaaaaa-0000-0000-0000-000000000001/' || p1 || '.jpg');
  begin
    insert into storage.objects (bucket_id, name) values ('photos', 'aaaaaaaa-0000-0000-0000-000000000001/' || gen_random_uuid() || '.jpg');
    raise exception 'FAIL: upload without a photo row';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('photos', 'bbbbbbbb-0000-0000-0000-000000000002/' || p2 || '.jpg');
    raise exception 'FAIL: upload into someone else''s folder';
  exception when insufficient_privilege then null; end;
  assert public.mark_photo_uploaded(p1), 'marked uploaded';
  assert not public.mark_photo_uploaded(p2), 'no file → not marked';
  begin
    insert into storage.objects (bucket_id, name) values ('photos', 'aaaaaaaa-0000-0000-0000-000000000001/' || p1 || '.jpg');
    raise exception 'FAIL: second upload for a ready photo';
  exception when insufficient_privilege or unique_violation then null; end;

  -- cannot change owner, path or file_ready directly; cannot set is_default by update
  begin update public.photos set owner_id = 'bbbbbbbb-0000-0000-0000-000000000002' where id = p2; raise exception 'FAIL: owner change';
  exception when insufficient_privilege then null; end;
  begin update public.photos set file_ready = true where id = p2; raise exception 'FAIL: file_ready';
  exception when insufficient_privilege then null; end;
  begin update public.albums set is_default = true where id = trip; raise exception 'FAIL: is_default';
  exception when insufficient_privilege then null; end;
  begin insert into public.albums (owner_id, name) values ('bbbbbbbb-0000-0000-0000-000000000002', 'spoof'); raise exception 'FAIL: spoofed owner';
  exception when insufficient_privilege then null; end;

  -- default album can't be deleted (directly or via RPC); non-empty albums only via the RPC
  begin delete from public.albums where id = d.id; raise exception 'FAIL: deleted default';
  exception when insufficient_privilege then null; end;
  begin perform public.delete_album(d.id); raise exception 'FAIL: rpc deleted default';
  exception when insufficient_privilege then null; end;
  begin delete from public.albums where id = trip; raise exception 'FAIL: deleted non-empty album directly';
  exception when foreign_key_violation then null; end;

  select count(*) into n from public.photos;
  assert n = 2, 'two photos';
end $$;

-- ===== Raka can see nothing of Gatha's and can't touch it
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
declare n int; gatha_trip uuid; mine public.albums;
begin
  select count(*) into n from public.albums; assert n = 0, 'no albums visible';
  select count(*) into n from public.photos; assert n = 0, 'no photos visible';
  select count(*) into n from storage.objects; assert n = 0, 'no files visible';
  update public.albums set name = 'hacked'; get diagnostics n = row_count; assert n = 0, 'no album updates';
  delete from public.photos; get diagnostics n = row_count; assert n = 0, 'no photo deletes';
  delete from storage.objects; get diagnostics n = row_count; assert n = 0, 'no file deletes';

  mine := public.ensure_default_album();
  -- Put a photo into Gatha's album: the composite FK (album must have the same owner) refuses.
  reset role;
  select id into gatha_trip from public.albums where name = 'Ski trip';
  set local role authenticated;
  perform pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
  begin
    insert into public.photos (album_id, content_hash, shots, width, height, bytes, thumb) values (gatha_trip, pg_temp.hash(9), 3, 900, 2134, 1, pg_temp.thumb());
    raise exception 'FAIL: photo into another person''s album';
  exception when foreign_key_violation then null; end;
  begin
    perform public.delete_album(gatha_trip);
    raise exception 'FAIL: deleted another person''s album';
  exception when no_data_found then null; end;

  -- Same image as Gatha's is fine in Raka's own account (dedupe is per account).
  insert into public.photos (album_id, content_hash, shots, width, height, bytes, thumb) values (mine.id, pg_temp.hash(1), 3, 900, 2134, 1, pg_temp.thumb());
end $$;

-- ===== Gatha: delete album (move), then (delete photos); the 100-photo limit
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
do $$
declare trip uuid; d uuid; fam uuid; paths text[]; n int; i int;
begin
  select id into trip from public.albums where name = 'Ski trip';
  select id into d from public.albums where is_default;
  paths := public.delete_album(trip);
  assert paths = '{}', 'move: nothing to remove';
  select count(*) into n from public.photos where album_id = d; assert n = 2, 'photos moved to default';

  insert into public.albums (name) values ('Family') returning id into fam;
  update public.photos set album_id = fam;
  paths := public.delete_album(fam, true);
  assert array_length(paths, 1) = 2, 'delete: returns storage paths';
  select count(*) into n from public.photos; assert n = 0, 'photos deleted';

  for i in 1..100 loop
    insert into public.photos (album_id, content_hash, shots, width, height, bytes, thumb) values (d, pg_temp.hash(1000 + i), 3, 900, 2134, 1, pg_temp.thumb());
  end loop;
  begin
    insert into public.photos (album_id, content_hash, shots, width, height, bytes, thumb) values (d, pg_temp.hash(5000), 3, 900, 2134, 1, pg_temp.thumb());
    raise exception 'FAIL: 101st photo';
  exception when raise_exception then
    null;
  end;
end $$;

-- ===== Anonymous visitors: nothing
reset role;
set local role anon;
do $$ begin
  begin perform 1 from public.albums; raise exception 'FAIL: anon albums'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.photos; raise exception 'FAIL: anon photos'; exception when insufficient_privilege then null; end;
  begin perform public.ensure_default_album(); raise exception 'FAIL: anon rpc'; exception when insufficient_privilege then null; end;
end $$;

-- ===== Deleting an account removes its albums and photos (default album included)
reset role;
do $$
declare n int;
begin
  delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  select count(*) into n from public.albums where owner_id = 'aaaaaaaa-0000-0000-0000-000000000001'; assert n = 0, 'albums gone with account';
  select count(*) into n from public.photos where owner_id = 'aaaaaaaa-0000-0000-0000-000000000001'; assert n = 0, 'photos gone with account';
end $$;

select 'cloud album tests passed' as result;
rollback;
