-- ZEP: permanent account deletion is FOUNDER-ONLY.
--
-- Managers can revoke invitations and deactivate permitted accounts (and the
-- founder restores or deletes). Deletion still requires a deactivated account
-- with no project, payment, support, commission or audit history: protected
-- foreign keys block it, so durable business records are never removed.

create or replace function public.assert_staff_account_deletable(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.profiles;
  v_actor text := private.current_app_role()::text;
begin
  if v_actor is distinct from 'founder' then
    raise exception 'Only the founder can permanently delete an account. Deactivate it instead.' using errcode = '42501';
  end if;
  perform public.assert_can_manage_account(null, p_user_id);
  if p_user_id = auth.uid() then
    raise exception 'You cannot delete your own account.';
  end if;

  select * into v_target from public.profiles where id = p_user_id for update;
  if v_target.id is null then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  if v_target.role = 'founder' then
    raise exception 'Founder accounts are protected from deletion.' using errcode = '42501';
  end if;
  -- Permanent deletion is founder-only. Managers revoke/deactivate instead.
  if v_actor <> 'founder' then
    raise exception 'Only the founder can permanently delete an account. Deactivate it instead.' using errcode = '42501';
  end if;
  if v_target.is_active then
    raise exception 'Deactivate or revoke this account before permanently deleting it.';
  end if;

  perform private.assert_profile_has_no_protected_references(p_user_id);
  return jsonb_build_object('role', v_target.role, 'email', v_target.email);
end;
$$;

create or replace function public.record_staff_account_deleted(p_user_id uuid, p_role public.app_role, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor text := private.current_app_role()::text;
begin
  if v_actor is distinct from 'founder' or p_user_id = auth.uid() then
    raise exception 'Only the founder can permanently delete an account.' using errcode = '42501';
  end if;
  if p_role = 'founder' then
    raise exception 'You cannot record deletion of this account role.' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = p_user_id)
     or exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'The account has not been fully deleted yet.';
  end if;
  perform private.audit('account.permanently_deleted', 'profile', p_user_id,
    jsonb_build_object('role', p_role, 'email', lower(trim(p_email))));
end;
$$;
