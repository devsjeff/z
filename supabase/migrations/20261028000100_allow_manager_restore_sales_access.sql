-- Managers may revoke and restore sales accounts they are allowed to manage.
-- Founder blocks remain founder-only, and all other account access changes stay
-- founder controlled.
create or replace function private.guard_manager_access_revocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.current_app_role() = 'manager'
     and old.is_active is distinct from new.is_active
     and not (
       old.role = 'sales'
       and new.role = 'sales'
       and not old.blocked_by_founder
       and not new.blocked_by_founder
     ) then
    raise exception 'Only the founder can revoke or restore this account.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_manager_access_revocation() from public, anon, authenticated;

notify pgrst, 'reload schema';
