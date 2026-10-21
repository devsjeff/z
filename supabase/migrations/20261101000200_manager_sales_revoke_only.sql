-- Managers may deactivate active sales accounts, but account restoration is
-- founder-only. Keep the restriction in the database for every staff update.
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
       old.is_active
       and not new.is_active
       and old.role = 'sales'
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
