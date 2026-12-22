-- ParkFinder database setup
--
-- How to run: Supabase Dashboard → SQL Editor → New query → paste this whole
-- file → Run. It is safe to run more than once.
--
-- Creates the parking tables, a private photo bucket and Row Level Security so
-- every user can only see and change their own records.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.parking_sessions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parking_location  text,
  floor             text,
  parking_zone      text,
  parking_bay       text,
  notes             text,
  latitude          double precision,
  longitude         double precision,
  location_accuracy double precision, -- GPS accuracy in metres
  parked_at         timestamptz not null default now(),
  ended_at          timestamptz,      -- set when the car has been found
  remind_at         timestamptz,      -- optional parking reminder
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint parking_sessions_latitude_range check (latitude is null or latitude between -90 and 90),
  constraint parking_sessions_longitude_range check (longitude is null or longitude between -180 and 180),
  constraint parking_sessions_coordinates_pair check ((latitude is null) = (longitude is null)),
  constraint parking_sessions_text_lengths check (
    char_length(coalesce(parking_location, '')) <= 200
    and char_length(coalesce(floor, '')) <= 50
    and char_length(coalesce(parking_zone, '')) <= 50
    and char_length(coalesce(parking_bay, '')) <= 50
    and char_length(coalesce(notes, '')) <= 2000
  )
);

create index if not exists parking_sessions_user_parked_idx
  on public.parking_sessions (user_id, parked_at desc);

create table if not exists public.parking_photos (
  id                 uuid primary key default gen_random_uuid(),
  parking_session_id uuid not null references public.parking_sessions (id) on delete cascade,
  -- Path of the file in the private "parking-photos" bucket:
  -- <user id>/<session id>/<photo id>.jpg. The app downloads it with the
  -- signed-in user's permission; it is never a public link.
  photo_url          text not null,
  created_at         timestamptz not null default now()
);

create index if not exists parking_photos_session_idx
  on public.parking_photos (parking_session_id);

-- Keep updated_at current.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists parking_sessions_set_updated_at on public.parking_sessions;
create trigger parking_sessions_set_updated_at
  before update on public.parking_sessions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Permissions. New Supabase projects don't expose tables to the API until you
-- grant access, and Row Level Security then filters rows per user.
-- ---------------------------------------------------------------------------

revoke all on public.parking_sessions from anon, authenticated;
revoke all on public.parking_photos from anon, authenticated;

grant select, insert, update, delete on public.parking_sessions to authenticated;
grant select, insert, delete on public.parking_photos to authenticated;
grant all on public.parking_sessions, public.parking_photos to service_role;

alter table public.parking_sessions enable row level security;
alter table public.parking_photos enable row level security;

drop policy if exists "Read own parking sessions" on public.parking_sessions;
create policy "Read own parking sessions" on public.parking_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Create own parking sessions" on public.parking_sessions;
create policy "Create own parking sessions" on public.parking_sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Update own parking sessions" on public.parking_sessions;
create policy "Update own parking sessions" on public.parking_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Delete own parking sessions" on public.parking_sessions;
create policy "Delete own parking sessions" on public.parking_sessions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Read own parking photos" on public.parking_photos;
create policy "Read own parking photos" on public.parking_photos
  for select to authenticated
  using (
    exists (
      select 1 from public.parking_sessions s
      where s.id = parking_photos.parking_session_id
        and s.user_id = (select auth.uid())
    )
  );

drop policy if exists "Add photos to own sessions" on public.parking_photos;
create policy "Add photos to own sessions" on public.parking_photos
  for insert to authenticated
  with check (
    split_part(photo_url, '/', 1) = (select auth.uid())::text
    and exists (
      select 1 from public.parking_sessions s
      where s.id = parking_photos.parking_session_id
        and s.user_id = (select auth.uid())
    )
  );

drop policy if exists "Delete own parking photos" on public.parking_photos;
create policy "Delete own parking photos" on public.parking_photos
  for delete to authenticated
  using (
    exists (
      select 1 from public.parking_sessions s
      where s.id = parking_photos.parking_session_id
        and s.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Limits, far above normal use, so one account can't fill the project.
-- ---------------------------------------------------------------------------

create or replace function public.limit_parking_sessions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Saving an existing record again (a retried upload) must still work.
  if not exists (select 1 from public.parking_sessions s where s.id = new.id)
     and (select count(*) from public.parking_sessions s where s.user_id = new.user_id) >= 10000 then
    raise exception 'This account has reached its limit of 10,000 parking records.';
  end if;
  return new;
end;
$$;

drop trigger if exists parking_sessions_limit on public.parking_sessions;
create trigger parking_sessions_limit
  before insert on public.parking_sessions
  for each row execute function public.limit_parking_sessions();

-- ---------------------------------------------------------------------------
-- Photo storage: a private bucket where each user can only access their folder.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'parking-photos',
  'parking-photos',
  false,
  5242880, -- 5 MB per photo (the app compresses photos well below this)
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- How many photo files the signed-in user has, for the limit on uploads below.
create or replace function public.parking_photo_file_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from storage.objects o
  where o.bucket_id = 'parking-photos'
    and (storage.foldername(o.name))[1] = (select auth.uid())::text
$$;

revoke execute on function public.parking_photo_file_count() from public, anon;
grant execute on function public.parking_photo_file_count() to authenticated;

drop policy if exists "Read own parking photo files" on storage.objects;
create policy "Read own parking photo files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'parking-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Upload own parking photo files" on storage.objects;
create policy "Upload own parking photo files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'parking-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.parking_photo_file_count() < 1000
  );

drop policy if exists "Delete own parking photo files" on storage.objects;
create policy "Delete own parking photo files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'parking-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Safety net: policies are normally combined with OR, so one broad policy (a
-- common copy-paste from tutorials) could expose everyone's photos. This
-- "restrictive" policy is combined with AND, so parking photos stay private
-- whatever other policies exist. Other buckets are unaffected.
drop policy if exists "Parking photos stay private" on storage.objects;
create policy "Parking photos stay private" on storage.objects
  as restrictive
  for all to anon, authenticated
  using (
    bucket_id <> 'parking-photos'
    or (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id <> 'parking-photos'
    or (storage.foldername(name))[1] = (select auth.uid())::text
  );
