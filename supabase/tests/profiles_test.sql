-- Permission tests for profiles. Runs in a transaction and rolls back.
-- Local: psql -v ON_ERROR_STOP=1 -f _local_auth_stub.sql -f ../migrations/0001_profiles.sql -f profiles_test.sql
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gatha@example.com', '{"full_name":"Gatha Christmas","avatar_url":"https://lh3.googleusercontent.com/a/x"}'),
  ('22222222-2222-2222-2222-222222222222', 'raka@example.com', '{}'),
  ('33333333-3333-3333-3333-333333333333', null, '{"avatar_url":"javascript:alert(1)"}');

do $$
declare n int; nm text; av text;
begin
  select count(*) into n from public.profiles;
  assert n = 3, 'trigger creates one profile per account';
  select display_name, avatar_url into nm, av from public.profiles where id = '11111111-1111-1111-1111-111111111111';
  assert nm = 'Gatha Christmas' and av like 'https://%', 'name + avatar from Google metadata';
  select display_name into nm from public.profiles where id = '22222222-2222-2222-2222-222222222222';
  assert nm = 'raka', 'falls back to the email name';
  select display_name, avatar_url into nm, av from public.profiles where id = '33333333-3333-3333-3333-333333333333';
  assert nm = 'Friend' and av is null, 'no email → Friend; non-https avatar dropped';
end $$;

-- As Gatha
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

do $$
declare n int;
begin
  select count(*) into n from public.profiles;
  assert n = 1, 'sees only own profile';
  update public.profiles set display_name = 'Gatha ✦' where id = '11111111-1111-1111-1111-111111111111';
  update public.profiles set display_name = 'hacked' where id = '22222222-2222-2222-2222-222222222222';
  get diagnostics n = row_count;
  assert n = 0, 'cannot update someone else';
end $$;

do $$ begin
  begin
    update public.profiles set id = '22222222-2222-2222-2222-222222222222' where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'FAIL: changed id';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.profiles (id, display_name) values ('44444444-4444-4444-4444-444444444444', 'x');
    raise exception 'FAIL: inserted';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.profiles;
    raise exception 'FAIL: deleted';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set display_name = '' where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'FAIL: empty name';
  exception when check_violation then null; end;
  begin
    update public.profiles set avatar_url = 'http://insecure' where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'FAIL: http avatar';
  exception when check_violation then null; end;
end $$;

-- Anonymous visitors see nothing at all.
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.profiles;
    raise exception 'FAIL: anon read';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$
declare nm text;
begin
  select display_name into nm from public.profiles where id = '11111111-1111-1111-1111-111111111111';
  assert nm = 'Gatha ✦', 'own update applied';
  select display_name into nm from public.profiles where id = '22222222-2222-2222-2222-222222222222';
  assert nm = 'raka', 'other profile untouched';
end $$;

select 'profiles tests passed' as result;
rollback;
