-- Photo styles: original and doodle allowed, anything else refused. Runs in a transaction and rolls back.
begin;
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001', 'gatha@example.com');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000001')::text, true);
do $$
declare d public.albums;
begin
  d := public.ensure_default_album();
  insert into public.photos (album_id, content_hash, style, shots, width, height, bytes, thumb)
    values (d.id, lpad('1', 64, '0'), 'doodle', 3, 900, 2194, 1000, 'data:image/jpeg;base64,AAAA');
  insert into public.photos (album_id, content_hash, style, shots, width, height, bytes, thumb)
    values (d.id, lpad('2', 64, '0'), 'original', 3, 900, 2134, 1000, 'data:image/jpeg;base64,AAAA');
  begin
    insert into public.photos (album_id, content_hash, style, shots, width, height, bytes, thumb)
      values (d.id, lpad('3', 64, '0'), 'sepia', 3, 900, 2134, 1000, 'data:image/jpeg;base64,AAAA');
    assert false, 'unknown style refused';
  exception when check_violation then null; end;
end $$;
select 'doodle style tests passed' as result;
rollback;
