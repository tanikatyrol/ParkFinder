-- ParkFinder: let people delete their own account (Settings → Delete account).
--
-- Run after 20261222000000_parkfinder.sql. It is safe to run more than once.
--
-- Parking records and photo rows go with the account (on delete cascade). Photo
-- files don't, so the app removes them first, and this refuses while any are
-- left rather than leaving orphaned photos behind.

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
  delete from auth.users where id = me;
end;
$$;

-- Signed-in people only. It can only ever delete the account making the call.
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
