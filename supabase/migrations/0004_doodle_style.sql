-- MistleDraw · doodle strips: photos in the account can be "original" or "doodle".
-- Run once in Supabase → SQL Editor, after 0002_cloud_albums.sql. Safe to re-run.
alter table public.photos drop constraint if exists photos_style_check;
alter table public.photos add constraint photos_style_check check (style in ('original', 'doodle'));
