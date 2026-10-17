-- ZEP: staff onboarding — invitation status, resend, revoke and duplicate guard.
--
-- Invitation status shown on the Team page is derived from:
--   profiles.last_invited_at   (when the last invitation / access link was sent)
--   profiles.invite_revoked_at (set here when an unaccepted invitation is revoked)
--   auth.users.last_sign_in_at (read by the server with the Auth admin API, after
--                               public.assert_can_manage_account() authorised the caller)
--
-- The rules below run AS THE SIGNED-IN founder/manager, so the hierarchy
-- (founder: any account; manager: sales/developer/client only, never an
-- account blocked by the founder) is enforced by the database, not just by the UI.

alter table public.profiles add column if not exists invite_revoked_at timestamptz;

-- Reactivating a revoked account turns it back into a normal (re-invitable) account.
create or replace function private.clear_invite_revocation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_active and not old.is_active then
    new.invite_revoked_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_clear_invite_revocation on public.profiles;
create trigger profiles_clear_invite_revocation before update of is_active on public.profiles
  for each row execute function private.clear_invite_revocation();

create or replace function private.has_signed_in(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users u where u.id = p_user_id and u.last_sign_in_at is not null);
$$;

-- ---------------------------------------------------------------------------
-- Duplicate guard: one account (and one invitation) per email address.
-- Called before any Auth admin call that creates a login.
-- ---------------------------------------------------------------------------
create or replace function public.assert_can_create_account(p_target_role public.app_role, p_email text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_existing public.profiles;
begin
  perform public.assert_can_manage_account(p_target_role, null);
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.';
  end if;

  select * into v_existing from public.profiles where lower(email) = v_email;
  if v_existing.id is not null then
    if not v_existing.is_active and v_existing.invite_revoked_at is not null then
      raise exception 'An invitation to % was revoked. Reactivate that account (Edit → Active) and resend the invitation instead.', v_email;
    elsif not v_existing.is_active then
      raise exception 'A deactivated account already uses %. Reactivate it from Edit instead of creating a new one.', v_email;
    elsif not private.has_signed_in(v_existing.id) then
      raise exception '% already has a pending invitation. Use “Resend” on the Team page instead of inviting again.', v_email;
    else
      raise exception 'An account with % already exists.', v_email;
    end if;
  end if;

  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception '% is already registered in Supabase Auth without a portal profile. Remove it under Supabase → Authentication → Users, then try again.', v_email;
  end if;
  return jsonb_build_object('email', v_email, 'role', p_target_role);
end;
$$;

-- ---------------------------------------------------------------------------
-- Resend: only for active accounts that have never signed in.
-- assert_* runs BEFORE the email is sent; record_* runs after it was sent.
-- ---------------------------------------------------------------------------
create or replace function public.assert_can_resend_invitation(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_target public.profiles;
begin
  perform public.assert_can_manage_account(null, p_user_id);
  if p_user_id = auth.uid() then
    raise exception 'You cannot re-invite yourself.';
  end if;
  select * into v_target from public.profiles where id = p_user_id;
  if v_target.invite_revoked_at is not null and not v_target.is_active then
    raise exception 'This invitation was revoked. Reactivate the account (Edit → Active) to invite them again.';
  end if;
  if not v_target.is_active then
    raise exception 'This account is deactivated. Reactivate it before resending the invitation.';
  end if;
  if private.has_signed_in(p_user_id) then
    raise exception '% has already accepted and signed in. Use “Link” to email a password link instead.', v_target.full_name;
  end if;
  if v_target.last_invited_at is not null and v_target.last_invited_at > now() - interval '60 seconds' then
    raise exception 'An invitation was sent less than a minute ago. Please wait before resending.';
  end if;
  return jsonb_build_object('email', v_target.email, 'role', v_target.role, 'full_name', v_target.full_name);
end;
$$;

create or replace function public.record_invitation_resent(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target jsonb;
begin
  v_target := public.assert_can_resend_invitation(p_user_id);
  update public.profiles set last_invited_at = now() where id = p_user_id;
  perform private.audit('account.invitation_resent', 'profile', p_user_id,
    jsonb_build_object('email', v_target ->> 'email', 'role', v_target ->> 'role'));
end;
$$;

-- ---------------------------------------------------------------------------
-- Revoke: deactivate an account whose invitation was never accepted.
-- The server then bans the Auth user so the emailed link can no longer sign in.
-- Like any founder deactivation, a founder's revoke blocks the account for managers.
-- ---------------------------------------------------------------------------
create or replace function public.revoke_account_invitation(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.profiles;
begin
  perform public.assert_can_manage_account(null, p_user_id);
  if p_user_id = auth.uid() then
    raise exception 'You cannot revoke your own account.';
  end if;
  select * into v_target from public.profiles where id = p_user_id for update;
  if not v_target.is_active then
    raise exception 'This account is already deactivated.';
  end if;
  if private.has_signed_in(p_user_id) then
    raise exception '% has already accepted the invitation and signed in. Deactivate the account from Edit instead.', v_target.full_name;
  end if;

  update public.profiles set
    is_active = false,
    deactivated_at = now(),
    invite_revoked_at = now(),
    blocked_by_founder = blocked_by_founder or private.current_app_role()::text = 'founder'
  where id = p_user_id;

  perform private.audit('account.invitation_revoked', 'profile', p_user_id,
    jsonb_build_object('email', v_target.email, 'role', v_target.role));
  return jsonb_build_object('email', v_target.email, 'role', v_target.role);
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.clear_invite_revocation(),
  private.has_signed_in(uuid),
  public.assert_can_create_account(public.app_role, text),
  public.assert_can_resend_invitation(uuid),
  public.record_invitation_resent(uuid),
  public.revoke_account_invitation(uuid)
from public, anon, authenticated;

grant execute on function
  public.assert_can_create_account(public.app_role, text),
  public.assert_can_resend_invitation(uuid),
  public.record_invitation_resent(uuid),
  public.revoke_account_invitation(uuid)
to authenticated;

grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
