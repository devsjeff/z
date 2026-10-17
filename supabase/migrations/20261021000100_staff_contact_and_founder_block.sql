-- ZEP: required contact details and founder blocks.
--
-- * Every non-founder account (manager, sales, developer, client) must have a
--   phone number. Developers and sales agents must also have a city and
--   district, so work can be filtered by area.
--   Enforced when accounts are created or edited; existing incomplete accounts
--   are asked to complete their profile, and a trigger stops anyone clearing
--   these details later.
-- * When the FOUNDER deactivates someone, the account is "blocked by founder":
--   managers cannot reactivate, edit, reset the password of, change the email
--   of, or send links to that account. Only a founder can unblock.

alter table public.profiles add column if not exists city text
  check (city is null or char_length(trim(city)) between 2 and 80);
alter table public.profiles add column if not exists district text
  check (district is null or char_length(trim(district)) between 2 and 80);
alter table public.profiles add column if not exists blocked_by_founder boolean not null default false;
create index if not exists profiles_city_idx on public.profiles (lower(city)) where city is not null;

-- ---------------------------------------------------------------------------
-- Rules shared by every write path
-- ---------------------------------------------------------------------------
create or replace function private.check_account_contact(p_role text, p_phone text, p_city text, p_district text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_role <> 'founder' and p_phone is null then
    raise exception 'A phone number is required.';
  end if;
  if p_phone is not null and p_phone !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
    raise exception 'Enter a valid phone number.';
  end if;
  if p_role in ('developer', 'sales') and (p_city is null or p_district is null) then
    raise exception 'City and district are required for developers and sales agents.';
  end if;
end;
$$;

-- Nobody (including direct column updates) can remove a phone, city or district once set.
create or replace function private.profiles_keep_contact()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.phone is not null and new.phone is null then
    raise exception 'A phone number is required.';
  end if;
  if (old.city is not null and new.city is null) or (old.district is not null and new.district is null) then
    raise exception 'City and district cannot be removed.';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_keep_contact on public.profiles;
create trigger profiles_keep_contact before update on public.profiles
  for each row execute function private.profiles_keep_contact();

-- ---------------------------------------------------------------------------
-- Manager checks respect founder blocks
-- ---------------------------------------------------------------------------
create or replace function public.assert_can_manage_account(p_target_role public.app_role default null, p_user_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor public.app_role := private.current_app_role();
  v_target public.profiles;
begin
  if v_actor is null or v_actor::text not in ('founder', 'manager') then
    raise exception 'Only the founder or a manager can manage accounts.' using errcode = '42501';
  end if;
  if p_target_role is not null and not private.can_manage_role(v_actor::text, p_target_role::text) then
    raise exception 'You cannot create or assign the % role.', p_target_role using errcode = '42501';
  end if;
  if p_user_id is not null then
    select * into v_target from public.profiles where id = p_user_id;
    if v_target.id is null then
      raise exception 'Account not found.' using errcode = 'P0002';
    end if;
    if p_user_id <> auth.uid() and not private.can_manage_role(v_actor::text, v_target.role::text) then
      raise exception 'You cannot manage a % account.', v_target.role using errcode = '42501';
    end if;
    if v_target.blocked_by_founder and v_actor::text <> 'founder' then
      raise exception 'This account was blocked by the founder. Only the founder can change it.' using errcode = '42501';
    end if;
    return jsonb_build_object('actor_role', v_actor, 'target_role', v_target.role, 'email', v_target.email, 'is_active', v_target.is_active);
  end if;
  return jsonb_build_object('actor_role', v_actor);
end;
$$;

-- ---------------------------------------------------------------------------
-- Create (service role, after assert_can_manage_account on the server)
-- ---------------------------------------------------------------------------
drop function if exists public.create_staff_profile(uuid, text, text, public.app_role, text, uuid);
create or replace function public.create_staff_profile(
  p_user_id uuid, p_email text, p_full_name text, p_role public.app_role, p_phone text, p_created_by uuid,
  p_city text default null, p_district text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_city text := nullif(trim(coalesce(p_city, '')), '');
  v_district text := nullif(trim(coalesce(p_district, '')), '');
begin
  if exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'A staff profile already exists for this account.';
  end if;
  perform private.check_account_contact(p_role::text, v_phone, v_city, v_district);
  insert into public.profiles (id, email, full_name, role, phone, city, district, created_by, last_invited_at)
  values (p_user_id, lower(trim(p_email)), trim(p_full_name), p_role, v_phone, v_city, v_district, p_created_by, now());
  perform private.audit_as(p_created_by, 'staff.invited', 'profile', p_user_id,
    jsonb_build_object('email', lower(trim(p_email)), 'role', p_role, 'city', v_city, 'district', v_district));
end;
$$;
revoke all on function public.create_staff_profile(uuid, text, text, public.app_role, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_staff_profile(uuid, text, text, public.app_role, text, uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Edit (founder: any account; manager: developer / sales / client, not founder-blocked)
-- ---------------------------------------------------------------------------
drop function if exists public.admin_update_staff(uuid, public.app_role, boolean, text, text);
create or replace function public.admin_update_staff(
  p_user_id uuid, p_role public.app_role, p_is_active boolean, p_full_name text, p_phone text,
  p_city text default null, p_district text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.app_role := private.current_app_role();
  v_target public.profiles;
  v_active_projects integer;
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_city text;
  v_district text;
  v_blocked boolean;
begin
  if v_actor is null or v_actor::text not in ('founder', 'manager') then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  select * into v_target from public.profiles where id = p_user_id for update;
  if v_target.id is null then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  if p_role is null or p_is_active is null then
    raise exception 'Role and status are required.';
  end if;
  if not private.can_manage_role(v_actor::text, v_target.role::text) or not private.can_manage_role(v_actor::text, p_role::text) then
    raise exception 'You cannot manage this account or assign that role.' using errcode = '42501';
  end if;
  if v_target.blocked_by_founder and v_actor::text <> 'founder' then
    raise exception 'This account was blocked by the founder. Only the founder can unblock or change it.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() and (p_role <> v_actor or not p_is_active) then
    raise exception 'You cannot change your own role or deactivate yourself.';
  end if;
  if v_target.role = 'founder' and v_target.is_active and (p_role <> 'founder' or not p_is_active)
     and (select count(*) from public.profiles where role = 'founder' and is_active) <= 1 then
    raise exception 'At least one active founder is required.';
  end if;
  if char_length(trim(coalesce(p_full_name, ''))) not between 1 and 120 then
    raise exception 'Enter a name.';
  end if;
  if (v_target.role::text = 'client') <> (p_role::text = 'client') then
    raise exception 'Client accounts and staff accounts cannot be converted into each other. Create a new account instead.';
  end if;

  v_phone := coalesce(v_phone, v_target.phone);
  v_city := coalesce(nullif(trim(coalesce(p_city, '')), ''), v_target.city);
  v_district := coalesce(nullif(trim(coalesce(p_district, '')), ''), v_target.district);
  -- Contact details are required for active accounts (deactivating never needs them).
  if p_is_active then
    perform private.check_account_contact(p_role::text, v_phone, v_city, v_district);
  elsif v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
    raise exception 'Enter a valid phone number.';
  end if;

  -- Founder deactivation blocks the account for managers; founder reactivation unblocks.
  v_blocked := case
    when v_actor::text = 'founder' and not p_is_active then true
    when v_actor::text = 'founder' and p_is_active then false
    else v_target.blocked_by_founder
  end;

  update public.profiles set
    role = p_role,
    is_active = p_is_active,
    full_name = trim(p_full_name),
    phone = v_phone,
    city = v_city,
    district = v_district,
    blocked_by_founder = v_blocked,
    deactivated_at = case when p_is_active then null else coalesce(deactivated_at, now()) end
  where id = p_user_id;

  select count(*) into v_active_projects from public.projects
  where (developer_id = p_user_id or co_developer_id = p_user_id) and status not in ('completed', 'cancelled');

  perform private.audit(
    case when v_blocked and not v_target.blocked_by_founder then 'staff.blocked_by_founder'
         when not v_blocked and v_target.blocked_by_founder then 'staff.unblocked_by_founder'
         else 'staff.updated' end,
    'profile', p_user_id, jsonb_build_object(
    'from_role', v_target.role, 'to_role', p_role, 'from_active', v_target.is_active, 'to_active', p_is_active,
    'city', v_city, 'district', v_district));
  return jsonb_build_object('active_assigned_projects', v_active_projects);
end;
$$;
revoke all on function public.admin_update_staff(uuid, public.app_role, boolean, text, text, text, text) from public, anon;
grant execute on function public.admin_update_staff(uuid, public.app_role, boolean, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Own profile
-- ---------------------------------------------------------------------------
drop function if exists public.update_my_profile(text, text);
create or replace function public.update_my_profile(p_full_name text, p_phone text, p_city text default null, p_district text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me public.profiles;
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_city text;
  v_district text;
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer', 'client']::public.app_role[]);
  select * into v_me from public.profiles where id = auth.uid();
  if char_length(trim(coalesce(p_full_name, ''))) not between 1 and 120 then
    raise exception 'Enter your name.';
  end if;
  v_city := coalesce(nullif(trim(coalesce(p_city, '')), ''), v_me.city);
  v_district := coalesce(nullif(trim(coalesce(p_district, '')), ''), v_me.district);
  perform private.check_account_contact(v_me.role::text, v_phone, v_city, v_district);
  update public.profiles set full_name = trim(p_full_name), phone = v_phone, city = v_city, district = v_district
  where id = auth.uid();
end;
$$;
revoke all on function public.update_my_profile(text, text, text, text) from public, anon;
grant execute on function public.update_my_profile(text, text, text, text) to authenticated;
