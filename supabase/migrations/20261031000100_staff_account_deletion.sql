-- Permanent account cleanup. Project, payment and audit references are never
-- cascaded; an account with retained business history cannot be hard-deleted.

-- Auth deletion is the single commit point: it removes the corresponding
-- profile in the same Postgres transaction. Restrictive foreign keys below
-- still prevent deletion when durable business history refers to that profile.
alter table public.profiles drop constraint profiles_id_fkey;
alter table public.profiles add constraint profiles_id_fkey
  foreign key (id) references auth.users(id) on delete cascade;

create or replace function private.assert_profile_has_no_protected_references(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fk record;
  v_referenced boolean;
begin
  for v_fk in
    select c.conrelid as relid, a.attname as column_name
    from pg_catalog.pg_constraint c
    join lateral unnest(c.conkey) with ordinality fk(attnum, ord) on true
    join lateral unnest(c.confkey) with ordinality pk(attnum, ord) on pk.ord = fk.ord
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = fk.attnum
    where c.contype = 'f'
      and c.confrelid = 'public.profiles'::regclass
      and pk.attnum = (
        select attnum from pg_catalog.pg_attribute
        where attrelid = 'public.profiles'::regclass and attname = 'id'
      )
      and c.confdeltype not in ('n', 'c')
  loop
    execute format('select exists(select 1 from %s where %I = $1)', v_fk.relid::regclass, v_fk.column_name)
      into v_referenced using p_user_id;
    if v_referenced then
      raise exception 'This account is linked to project, payment, support or audit history. Keep it deactivated so those records remain accurate.';
    end if;
  end loop;
end;
$$;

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
  if v_actor = 'manager' and v_target.role <> 'sales' then
    raise exception 'Managers may permanently delete deactivated sales accounts only.' using errcode = '42501';
  end if;
  if v_actor not in ('founder', 'manager') then
    raise exception 'Only the founder or a manager can delete an account.' using errcode = '42501';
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
  if v_actor not in ('founder', 'manager') or p_user_id = auth.uid() then
    raise exception 'You cannot record this account deletion.' using errcode = '42501';
  end if;
  if (v_actor = 'manager' and p_role <> 'sales') or p_role = 'founder' then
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

revoke all on function private.assert_profile_has_no_protected_references(uuid),
  public.assert_staff_account_deletable(uuid),
  public.record_staff_account_deleted(uuid, public.app_role, text)
from public, anon, authenticated;
grant execute on function private.assert_profile_has_no_protected_references(uuid) to service_role;
grant execute on function public.assert_staff_account_deletable(uuid),
  public.record_staff_account_deleted(uuid, public.app_role, text) to authenticated, service_role;
