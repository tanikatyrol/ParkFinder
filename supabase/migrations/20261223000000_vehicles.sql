-- ParkFinder: more than one vehicle, and sharing a vehicle with family.
--
-- Run after the two earlier scripts. It is safe to run more than once, and it
-- keeps the records you already have.
--
-- The rule throughout: a parking record on a vehicle can be seen and changed by
-- everyone with access to that vehicle. A record with no vehicle is only yours.

-- Helpers for the rules live outside the schemas the API exposes.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.vehicles (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  plate       text,
  owner_label text, -- the owner's email, for the people it's shared with
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint vehicles_text_lengths check (
    char_length(btrim(name)) between 1 and 40 and char_length(coalesce(plate, '')) <= 20
  )
);
create index if not exists vehicles_owner_idx on public.vehicles (owner_id);

create table if not exists public.vehicle_members (
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  label      text not null default '', -- their email, so the owner knows who's who
  joined_at  timestamptz not null default now(),
  primary key (vehicle_id, user_id)
);
create index if not exists vehicle_members_user_idx on public.vehicle_members (user_id);

-- Only a hash of each invite is kept, so reading this table can't let anyone in.
create table if not exists public.vehicle_invites (
  token_hash text primary key,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists vehicle_invites_vehicle_idx on public.vehicle_invites (vehicle_id);

alter table public.parking_sessions
  add column if not exists vehicle_id uuid references public.vehicles (id) on delete set null;
create index if not exists parking_sessions_vehicle_idx on public.parking_sessions (vehicle_id, parked_at desc);
create index if not exists parking_photos_url_idx on public.parking_photos (photo_url);

-- ---------------------------------------------------------------------------
-- Who has access to a vehicle
-- ---------------------------------------------------------------------------

create or replace function private.owns_vehicle(vehicle uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.vehicles v where v.id = vehicle and v.owner_id = (select auth.uid()))
$$;

create or replace function private.can_use_vehicle(vehicle uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.owns_vehicle(vehicle)
    or exists (
      select 1 from public.vehicle_members m where m.vehicle_id = vehicle and m.user_id = (select auth.uid())
    )
$$;

-- The same list, for rules that check many rows: it's looked up once per query.
create or replace function private.my_vehicle_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select v.id from public.vehicles v where v.owner_id = (select auth.uid())
  union all
  select m.vehicle_id from public.vehicle_members m where m.user_id = (select auth.uid())
$$;

revoke execute on function private.owns_vehicle(uuid), private.can_use_vehicle(uuid), private.my_vehicle_ids() from public;
grant execute on function private.owns_vehicle(uuid), private.can_use_vehicle(uuid), private.my_vehicle_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- Vehicles, members and invites
-- ---------------------------------------------------------------------------

create or replace function private.prepare_vehicle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- An account's first vehicle uses the account's own id, so nobody else may take it.
  if new.id <> new.owner_id and exists (select 1 from auth.users u where u.id = new.id) then
    raise exception 'That vehicle id is not available.';
  end if;
  -- Never taken from the app, so nobody can pose as someone else.
  new.owner_label := (select u.email from auth.users u where u.id = new.owner_id);
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  elsif not exists (select 1 from public.vehicles v where v.id = new.id)
     and (select count(*) from public.vehicles v where v.owner_id = new.owner_id) >= 20 then
    raise exception 'This account has reached its limit of 20 vehicles.';
  end if;
  return new;
end;
$$;

drop trigger if exists vehicles_prepare on public.vehicles;
create trigger vehicles_prepare
  before insert or update on public.vehicles
  for each row execute function private.prepare_vehicle();

-- Deleting a vehicle keeps its history, but nothing stays "parked now".
create or replace function private.close_vehicle_spots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.parking_sessions
    set ended_at = now(), remind_at = null
    where vehicle_id = old.id and ended_at is null;
  return old;
end;
$$;

drop trigger if exists vehicles_close_spots on public.vehicles;
create trigger vehicles_close_spots
  before delete on public.vehicles
  for each row execute function private.close_vehicle_spots();

-- Removing someone also turns off the invite links, so they can't walk back in.
create or replace function private.revoke_invites_on_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is distinct from old.user_id then
    delete from public.vehicle_invites i where i.vehicle_id = old.vehicle_id;
  end if;
  return old;
end;
$$;

drop trigger if exists vehicle_members_revoke_invites on public.vehicle_members;
create trigger vehicle_members_revoke_invites
  after delete on public.vehicle_members
  for each row execute function private.revoke_invites_on_removal();

revoke all on public.vehicles, public.vehicle_members, public.vehicle_invites from anon, authenticated;
grant select, insert, update, delete on public.vehicles to authenticated;
grant select, delete on public.vehicle_members to authenticated;
grant select, delete on public.vehicle_invites to authenticated;
grant all on public.vehicles, public.vehicle_members, public.vehicle_invites to service_role;

alter table public.vehicles enable row level security;
alter table public.vehicle_members enable row level security;
alter table public.vehicle_invites enable row level security;

drop policy if exists "Read vehicles you can use" on public.vehicles;
create policy "Read vehicles you can use" on public.vehicles
  for select to authenticated
  using (owner_id = (select auth.uid()) or private.can_use_vehicle(id));

drop policy if exists "Add your own vehicles" on public.vehicles;
create policy "Add your own vehicles" on public.vehicles
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "Change your own vehicles" on public.vehicles;
create policy "Change your own vehicles" on public.vehicles
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "Delete your own vehicles" on public.vehicles;
create policy "Delete your own vehicles" on public.vehicles
  for delete to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "See who shares a vehicle" on public.vehicle_members;
create policy "See who shares a vehicle" on public.vehicle_members
  for select to authenticated
  using (private.can_use_vehicle(vehicle_id));

drop policy if exists "Leave, or remove someone from your vehicle" on public.vehicle_members;
create policy "Leave, or remove someone from your vehicle" on public.vehicle_members
  for delete to authenticated
  using (user_id = (select auth.uid()) or private.owns_vehicle(vehicle_id));

drop policy if exists "Owners see their invites" on public.vehicle_invites;
create policy "Owners see their invites" on public.vehicle_invites
  for select to authenticated
  using (private.owns_vehicle(vehicle_id));

drop policy if exists "Owners turn off invites" on public.vehicle_invites;
create policy "Owners turn off invites" on public.vehicle_invites
  for delete to authenticated
  using (private.owns_vehicle(vehicle_id));

-- ---------------------------------------------------------------------------
-- Parking records. The policy names match the first script on purpose: running
-- that one again replaces these with stricter rules, never adds looser ones.
-- ---------------------------------------------------------------------------

drop policy if exists "Read own parking sessions" on public.parking_sessions;
create policy "Read own parking sessions" on public.parking_sessions
  for select to authenticated
  using (
    (vehicle_id is null and user_id = (select auth.uid()))
    or vehicle_id = any (array(select private.my_vehicle_ids()))
  );

drop policy if exists "Create own parking sessions" on public.parking_sessions;
create policy "Create own parking sessions" on public.parking_sessions
  for insert to authenticated
  with check (
    user_id = (select auth.uid()) and (vehicle_id is null or private.can_use_vehicle(vehicle_id))
  );

drop policy if exists "Update own parking sessions" on public.parking_sessions;
create policy "Update own parking sessions" on public.parking_sessions
  for update to authenticated
  using (
    case when vehicle_id is null then user_id = (select auth.uid()) else private.can_use_vehicle(vehicle_id) end
  )
  with check (
    case when vehicle_id is null then user_id = (select auth.uid()) else private.can_use_vehicle(vehicle_id) end
  );

-- Only the person who saved a record, or the vehicle's owner, can delete it.
drop policy if exists "Delete own parking sessions" on public.parking_sessions;
create policy "Delete own parking sessions" on public.parking_sessions
  for delete to authenticated
  using (
    case
      when vehicle_id is null then user_id = (select auth.uid())
      else private.owns_vehicle(vehicle_id) or (user_id = (select auth.uid()) and private.can_use_vehicle(vehicle_id))
    end
  );

-- A record stays with the person who saved it, and only they can move it.
create or replace function private.protect_parking_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'A parking record can''t be moved to another account.';
  end if;
  if new.vehicle_id is distinct from old.vehicle_id
     and me is not null and me <> old.user_id
     -- Deleting a vehicle clears it from everyone's records.
     and not (new.vehicle_id is null and not exists (select 1 from public.vehicles v where v.id = old.vehicle_id)) then
    raise exception 'Only the person who saved a record can move it to another vehicle.';
  end if;
  return new;
end;
$$;

drop trigger if exists parking_sessions_protect on public.parking_sessions;
create trigger parking_sessions_protect
  before update on public.parking_sessions
  for each row execute function private.protect_parking_session();

-- ---------------------------------------------------------------------------
-- Photos: whoever can see a record can see its photos and add more.
-- ---------------------------------------------------------------------------

drop policy if exists "Read own parking photos" on public.parking_photos;
create policy "Read own parking photos" on public.parking_photos
  for select to authenticated
  using (exists (select 1 from public.parking_sessions s where s.id = parking_photos.parking_session_id));

drop policy if exists "Add photos to own sessions" on public.parking_photos;
create policy "Add photos to own sessions" on public.parking_photos
  for insert to authenticated
  with check (
    split_part(photo_url, '/', 1) = (select auth.uid())::text
    and split_part(photo_url, '/', 2) = parking_session_id::text
    and exists (select 1 from public.parking_sessions s where s.id = parking_photos.parking_session_id)
  );

-- Your own photos, or any photo on a record you are allowed to delete.
drop policy if exists "Delete own parking photos" on public.parking_photos;
create policy "Delete own parking photos" on public.parking_photos
  for delete to authenticated
  using (
    exists (
      select 1 from public.parking_sessions s
      where s.id = parking_photos.parking_session_id
        and (
          split_part(parking_photos.photo_url, '/', 1) = (select auth.uid())::text
          or s.user_id = (select auth.uid())
          or private.owns_vehicle(s.vehicle_id)
        )
    )
  );

-- ---------------------------------------------------------------------------
-- Photo files are stored as <who uploaded>/<record>/<photo>.jpg. Someone else's
-- file is only reachable when it is listed as a photo of a record you can see,
-- and only the uploader can list it (see "Add photos to own sessions").
-- ---------------------------------------------------------------------------

create or replace function private.can_see_photo_file(path text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return false;
  end if;
  return (storage.foldername(path))[1] = (select auth.uid())::text
    or exists (select 1 from public.parking_photos p where p.photo_url = path);
end;
$$;

create or replace function private.can_remove_photo_file(path text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return false;
  end if;
  return (storage.foldername(path))[1] = (select auth.uid())::text
    or exists (
      select 1 from public.parking_photos p
      join public.parking_sessions s on s.id = p.parking_session_id
      where p.photo_url = path and (s.user_id = (select auth.uid()) or private.owns_vehicle(s.vehicle_id))
    );
end;
$$;

revoke execute on function private.can_see_photo_file(text), private.can_remove_photo_file(text) from public;
grant execute on function private.can_see_photo_file(text), private.can_remove_photo_file(text) to anon, authenticated;

drop policy if exists "Read own parking photo files" on storage.objects;
create policy "Read own parking photo files" on storage.objects
  for select to authenticated
  using (bucket_id = 'parking-photos' and private.can_see_photo_file(name));

drop policy if exists "Delete own parking photo files" on storage.objects;
create policy "Delete own parking photo files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'parking-photos' and private.can_remove_photo_file(name));

-- The safety net from the first script, now allowing for shared vehicles.
-- Uploads still only ever go into your own folder.
drop policy if exists "Parking photos stay private" on storage.objects;
create policy "Parking photos stay private" on storage.objects
  as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'parking-photos' or private.can_see_photo_file(name))
  with check (
    bucket_id <> 'parking-photos'
    or (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- Invites
-- ---------------------------------------------------------------------------

-- A new invite link's secret, for your own vehicle. It works for 7 days.
create or replace function public.create_vehicle_invite(vehicle uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.owns_vehicle(vehicle) then
    raise exception 'Only the person who added this vehicle can share it.';
  end if;
  delete from public.vehicle_invites i where i.vehicle_id = vehicle and i.expires_at <= now();
  if (select count(*) from public.vehicle_invites i where i.vehicle_id = vehicle) >= 20 then
    raise exception 'Too many invite links. Turn them off, then make a new one.';
  end if;
  insert into public.vehicle_invites (token_hash, vehicle_id, expires_at)
  values (encode(sha256(convert_to(token, 'utf8')), 'hex'), vehicle, now() + interval '7 days');
  return token;
end;
$$;

-- What an invite is for, so people can see it before accepting.
create or replace function public.vehicle_invite_info(token text)
returns table (vehicle_id uuid, name text, plate text, owner_label text, joined boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.name, v.plate, v.owner_label, private.can_use_vehicle(v.id)
  from public.vehicle_invites i
  join public.vehicles v on v.id = i.vehicle_id
  where (select auth.uid()) is not null
    and i.token_hash = encode(sha256(convert_to(token, 'utf8')), 'hex')
    and i.expires_at > now()
$$;

create or replace function public.join_vehicle(token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  target uuid;
begin
  if me is null then
    raise exception 'Sign in first.';
  end if;
  select i.vehicle_id into target
  from public.vehicle_invites i
  where i.token_hash = encode(sha256(convert_to(token, 'utf8')), 'hex') and i.expires_at > now();
  if target is null then
    raise exception 'This invite link has expired or been turned off. Ask for a new one.';
  end if;
  if private.can_use_vehicle(target) then
    return target;
  end if;
  if (select count(*) from public.vehicle_members m where m.vehicle_id = target) >= 10 then
    raise exception 'This vehicle is already shared with 10 people.';
  end if;
  insert into public.vehicle_members (vehicle_id, user_id, label)
  values (target, me, coalesce((select u.email from auth.users u where u.id = me), ''))
  on conflict do nothing;
  return target;
end;
$$;

revoke execute on function public.create_vehicle_invite(uuid), public.vehicle_invite_info(text), public.join_vehicle(text)
  from public, anon;
grant execute on function public.create_vehicle_invite(uuid), public.vehicle_invite_info(text), public.join_vehicle(text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Deleting an account now also tidies photos you added to other people's records.
-- ---------------------------------------------------------------------------

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Sign in first.';
  end if;
  if exists (
    select 1 from storage.objects o
    where o.bucket_id = 'parking-photos' and (storage.foldername(o.name))[1] = me::text
  ) then
    raise exception 'Some photos could not be removed. Please try again.';
  end if;
  delete from public.parking_photos where split_part(photo_url, '/', 1) = me::text;
  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
