-- Keep employee project views useful while reserving financial and deal details
-- for managers and the founder. These checks apply to direct Supabase REST too.

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated
  using (private.is_manager_or_founder());

create or replace function private.can_access_quote(p_quote_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_manager_or_founder() and exists (
    select 1 from public.quotes q where q.id = p_quote_id
  );
$$;

drop policy if exists quotes_select on public.quotes;
create policy quotes_select on public.quotes for select to authenticated
  using (private.is_manager_or_founder());
drop policy if exists quote_versions_select on public.quote_versions;
create policy quote_versions_select on public.quote_versions for select to authenticated
  using (private.is_manager_or_founder() and private.can_access_quote(quote_id));

-- Assigned sales/developer accounts can see only the payment reference, kind
-- and status for a project they already have access to. Amounts, links, provider
-- identifiers, refund data, and internal errors remain private.
create or replace function public.get_project_payment_summaries(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['sales', 'developer']::public.app_role[]);
  if not private.can_access_project(p_project_id) then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'reference', p.reference, 'kind', p.kind, 'status', p.status
    ) order by p.created_at), '[]'::jsonb)
    from public.payments p where p.project_id = p_project_id
  );
end;
$$;
revoke all on function public.get_project_payment_summaries(uuid) from public, anon;
grant execute on function public.get_project_payment_summaries(uuid) to authenticated;
grant execute on function private.can_access_quote(uuid) to authenticated;

-- Managers may revoke active sales accounts, while restoring sales access and
-- changing developer, manager or client access is founder controlled. Enforce for both edit and invite
-- revocation RPCs with one profile trigger.
create or replace function private.guard_manager_access_revocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.current_app_role() = 'manager'
     and old.is_active is distinct from new.is_active
     and not (old.is_active and not new.is_active and old.role = 'sales' and new.role = 'sales') then
    raise exception 'Only the founder can revoke or restore this account.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_manager_access_revocation on public.profiles;
create trigger profiles_guard_manager_access_revocation
  before update of is_active on public.profiles
  for each row execute function private.guard_manager_access_revocation();
revoke all on function private.guard_manager_access_revocation() from public, anon, authenticated;
