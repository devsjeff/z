-- Agency Ops Portal — access control
-- Principle: authenticated users may only SELECT through Row Level Security.
-- Every write goes through SECURITY DEFINER functions (next migration) that
-- check the caller's role and the business rules. The browser-held
-- publishable key therefore cannot change data in any way the rules forbid.

grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Role helpers (SECURITY DEFINER so policies can read profiles/projects
-- without recursive RLS evaluation). search_path is pinned to ''.
-- ---------------------------------------------------------------------------

-- Role of the caller, or NULL when not signed in / no profile / deactivated.
create or replace function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active;
$$;

create or replace function private.is_manager_or_founder()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() in ('manager', 'founder'), false);
$$;

create or replace function private.is_founder()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'founder', false);
$$;

-- Founders/managers: every project. Sales: projects they own.
-- Developers: projects currently assigned to them.
create or replace function private.can_access_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects pr
    where pr.id = p_project_id
      and case private.current_app_role()
        when 'founder' then true
        when 'manager' then true
        when 'sales' then pr.sales_agent_id = auth.uid()
        when 'developer' then pr.developer_id = auth.uid()
        else false
      end
  );
$$;

create or replace function private.can_access_client(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_manager_or_founder()
    or exists (
      select 1 from public.projects pr
      where pr.client_id = p_client_id and private.can_access_project(pr.id)
    );
$$;

-- Payment issues: managers/founders, plus the developer assigned to the project.
create or replace function private.can_access_issue(p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.payment_issues i
    where i.id = p_issue_id
      and (
        private.is_manager_or_founder()
        or (private.current_app_role() = 'developer' and private.can_access_project(i.project_id))
      )
  );
$$;

-- Storage object paths look like projects/<project uuid>/<object uuid>.<ext>
create or replace function private.can_access_asset_path(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_project uuid;
begin
  if p_name !~ '^projects/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' then
    return false;
  end if;
  v_project := split_part(p_name, '/', 2)::uuid;
  return private.can_access_project(v_project);
end;
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Table privileges: no anonymous access at all; authenticated users read only
-- (filtered by RLS) except two narrow column updates.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

grant update (full_name, phone) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.project_pages enable row level security;
alter table public.project_assets enable row level security;
alter table public.project_updates enable row level security;
alter table public.project_status_history enable row level security;
alter table public.project_requirement_changes enable row level security;
alter table public.payments enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.refund_requests enable row level security;
alter table public.payment_issues enable row level security;
alter table public.payment_issue_notes enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_settings enable row level security;
alter table public.maintenance_runs enable row level security;

-- profiles: active staff can see the team directory; everyone can see their
-- own row (so a deactivated user can be told why access is blocked).
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or private.current_app_role() is not null);
-- Only full_name and phone are updatable (column grant above); role and
-- is_active can only change through admin_update_staff().
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid() and private.current_app_role() is not null)
  with check (id = auth.uid());

create policy clients_select on public.clients for select to authenticated
  using (private.can_access_client(id));

create policy projects_select on public.projects for select to authenticated
  using (private.can_access_project(id));

create policy project_pages_select on public.project_pages for select to authenticated
  using (private.can_access_project(project_id));

create policy project_assets_select on public.project_assets for select to authenticated
  using (private.can_access_project(project_id));

-- Sales agents never see internal delivery-team discussion.
create policy project_updates_select on public.project_updates for select to authenticated
  using (
    private.can_access_project(project_id)
    and (visibility = 'everyone' or private.current_app_role() in ('founder', 'manager', 'developer'))
  );

create policy project_status_history_select on public.project_status_history for select to authenticated
  using (private.can_access_project(project_id));

create policy project_requirement_changes_select on public.project_requirement_changes for select to authenticated
  using (private.can_access_project(project_id));

-- Payment summary is visible to anyone on the project; all changes go
-- through founder/manager functions or verified provider events.
create policy payments_select on public.payments for select to authenticated
  using (private.can_access_project(project_id));

create policy payment_webhook_events_select on public.payment_webhook_events for select to authenticated
  using (private.is_manager_or_founder());

create policy refund_requests_select on public.refund_requests for select to authenticated
  using (private.is_manager_or_founder());

create policy payment_issues_select on public.payment_issues for select to authenticated
  using (private.can_access_issue(id));

create policy payment_issue_notes_select on public.payment_issue_notes for select to authenticated
  using (private.can_access_issue(issue_id));

create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = auth.uid() and private.current_app_role() is not null)
  with check (user_id = auth.uid());

create policy audit_logs_select on public.audit_logs for select to authenticated
  using (private.is_founder());

create policy app_settings_select on public.app_settings for select to authenticated
  using (private.current_app_role() is not null);

create policy maintenance_runs_select on public.maintenance_runs for select to authenticated
  using (private.is_founder());
