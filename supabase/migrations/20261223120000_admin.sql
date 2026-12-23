-- ParkFinder: admin accounts.
--
-- Admins (app_metadata role "admin") manage other people's accounts through the
-- admin-users function (supabase/functions/admin-users). They can't delete their
-- own account, so there's always someone who can.
--
-- Run after the three earlier scripts, and again if you re-run the third one.
-- It is safe to run more than once.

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
  -- Read from the server, not the login token, which may be out of date.
  if exists (select 1 from auth.users u where u.id = me and u.raw_app_meta_data ->> 'role' = 'admin') then
    raise exception 'Admin accounts can''t be deleted.';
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
