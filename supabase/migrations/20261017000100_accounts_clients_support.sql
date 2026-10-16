-- ZEP: account hierarchy, client (customer) accounts and support queries.
--
-- Hierarchy (enforced here, not just in the UI):
--   founder  -> may create/manage every account, including managers and other founders
--   manager  -> may create/manage developer, sales and client accounts only
--   others   -> may not manage accounts
-- Account creation and password/email changes use the Supabase Auth admin API
-- on the server, but only after public.assert_can_manage_account() confirms
-- (as the signed-in caller) that the caller is allowed to manage that account.
--
-- Clients get NO table access to projects through RLS. They read their
-- projects through curated functions that return only customer-safe fields.
--
-- Note: values added to an enum in this migration are compared as text in SQL
-- functions and policies, because a new enum value cannot be used before the
-- transaction that adds it commits.

alter type public.app_role add value if not exists 'client';

alter type public.business_category add value if not exists 'real_estate' before 'other';
alter type public.business_category add value if not exists 'photography' before 'other';
alter type public.business_category add value if not exists 'automobile' before 'other';
alter type public.business_category add value if not exists 'interior_design' before 'other';
alter type public.business_category add value if not exists 'event_planner' before 'other';

update public.app_settings set value = '"ZEP Tech Solution"'::jsonb
where key = 'agency_name' and value = '"Our Agency"'::jsonb;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role()::text in ('founder', 'manager', 'sales', 'developer'), false);
$$;

create or replace function private.is_client()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role()::text = 'client', false);
$$;

-- founder: everything; manager: developer, sales and client accounts.
create or replace function private.can_manage_role(p_actor text, p_target text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_actor = 'founder' then p_target in ('founder', 'manager', 'sales', 'developer', 'client')
    when p_actor = 'manager' then p_target in ('sales', 'developer', 'client')
    else false
  end;
$$;

-- Staff can see the team directory; clients only see their own profile.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_staff());

-- ---------------------------------------------------------------------------
-- Client access to projects
-- ---------------------------------------------------------------------------
create table public.client_project_access (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index client_project_access_user_idx on public.client_project_access (user_id);

create or replace function private.client_can_access_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_client() and exists (
    select 1 from public.client_project_access a where a.project_id = p_project_id and a.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- Support queries: bugs, questions, remote support, change requests
-- ---------------------------------------------------------------------------
create type public.ticket_kind as enum ('bug', 'query', 'remote_support', 'change_request', 'other');
create type public.ticket_status as enum ('open', 'in_progress', 'waiting_on_client', 'resolved', 'closed');

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('TKT'),
  project_id uuid not null references public.projects (id) on delete restrict,
  kind public.ticket_kind not null,
  title text not null check (char_length(trim(title)) between 3 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  priority public.priority_level not null default 'normal',
  status public.ticket_status not null default 'open',
  preferred_time text check (preferred_time is null or char_length(preferred_time) <= 200),
  created_by uuid references public.profiles (id),
  assigned_to uuid references public.profiles (id),
  resolved_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_status_idx on public.support_tickets (status, created_at desc);
create index support_tickets_project_idx on public.support_tickets (project_id);
create index support_tickets_creator_idx on public.support_tickets (created_by);
create index support_tickets_assignee_idx on public.support_tickets (assigned_to);
create trigger support_tickets_touch before update on public.support_tickets
  for each row execute function private.touch_updated_at();

create table public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid references public.profiles (id),
  body text not null check (char_length(trim(body)) between 1 and 5000),
  -- Internal notes are visible to staff only, never to the client.
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index support_ticket_messages_ticket_idx on public.support_ticket_messages (ticket_id, created_at);

create or replace function private.can_access_ticket(p_ticket_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.support_tickets t
    join public.projects p on p.id = t.project_id
    where t.id = p_ticket_id
      and (
        private.is_manager_or_founder()
        or (private.current_app_role()::text = 'developer' and p.developer_id = auth.uid())
        or (private.current_app_role()::text = 'sales' and p.sales_agent_id = auth.uid())
        or (private.is_client() and (t.created_by = auth.uid() or private.client_can_access_project(t.project_id)))
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Privileges and RLS for the new tables
-- ---------------------------------------------------------------------------
revoke all on public.client_project_access, public.support_tickets, public.support_ticket_messages from anon, authenticated;
grant select on public.client_project_access, public.support_tickets, public.support_ticket_messages to authenticated;
grant all on public.client_project_access, public.support_tickets, public.support_ticket_messages to service_role;

alter table public.client_project_access enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;

create policy client_project_access_select on public.client_project_access for select to authenticated
  using (private.is_manager_or_founder() or user_id = auth.uid());

create policy support_tickets_select on public.support_tickets for select to authenticated
  using (private.can_access_ticket(id));

create policy support_ticket_messages_select on public.support_ticket_messages for select to authenticated
  using (private.can_access_ticket(ticket_id) and (not internal or private.is_staff()));

-- ---------------------------------------------------------------------------
-- Account management (founder / manager)
-- ---------------------------------------------------------------------------

-- Called by the server, AS THE SIGNED-IN USER, before any Auth admin API call.
-- p_target_role: the role being created or assigned (optional)
-- p_user_id:     the existing account being changed (optional)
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
    return jsonb_build_object('actor_role', v_actor, 'target_role', v_target.role, 'email', v_target.email, 'is_active', v_target.is_active);
  end if;
  return jsonb_build_object('actor_role', v_actor);
end;
$$;

-- Audit trail for Auth-admin operations done on the server after the check above.
create or replace function public.log_account_action(p_user_id uuid, p_action text, p_metadata jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_account(null, p_user_id);
  if p_action not in ('account.password_set', 'account.email_changed', 'account.sessions_revoked') then
    raise exception 'Unknown account action.';
  end if;
  perform private.audit(p_action, 'profile', p_user_id, coalesce(p_metadata, '{}'::jsonb) - 'password');
  perform private.notify(p_user_id,
    case p_action when 'account.password_set' then 'Your password was changed' when 'account.email_changed' then 'Your sign-in email was changed' else 'You were signed out of other devices' end,
    'Changed by an administrator. Contact the founder if this was unexpected.', null);
end;
$$;

-- Service role: keep profiles.email in sync after an Auth email change.
create or replace function public.sync_profile_email(p_user_id uuid, p_email text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set email = lower(trim(p_email)) where id = p_user_id;
$$;

-- Founder: any account. Manager: developer / sales / client accounts only.
create or replace function public.admin_update_staff(
  p_user_id uuid, p_role public.app_role, p_is_active boolean, p_full_name text, p_phone text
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
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
    raise exception 'Enter a valid phone number.';
  end if;
  if (v_target.role::text = 'client') <> (p_role::text = 'client') then
    raise exception 'Client accounts and staff accounts cannot be converted into each other. Create a new account instead.';
  end if;

  update public.profiles set
    role = p_role,
    is_active = p_is_active,
    full_name = trim(p_full_name),
    phone = v_phone,
    deactivated_at = case when p_is_active then null else coalesce(deactivated_at, now()) end
  where id = p_user_id;

  select count(*) into v_active_projects from public.projects
  where developer_id = p_user_id and status not in ('completed', 'cancelled', 'delivered');

  perform private.audit('staff.updated', 'profile', p_user_id, jsonb_build_object(
    'from_role', v_target.role, 'to_role', p_role, 'from_active', v_target.is_active, 'to_active', p_is_active));
  return jsonb_build_object('active_assigned_projects', v_active_projects);
end;
$$;

create or replace function public.grant_client_project_access(p_user_id uuid, p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  if not exists (select 1 from public.profiles where id = p_user_id and role::text = 'client' and is_active) then
    raise exception 'Choose an active client account.';
  end if;
  v_project := private.lock_project(p_project_id);
  if v_project.submitted_at is null or v_project.status = 'cancelled' then
    raise exception 'Clients can only be given access to submitted, active projects.';
  end if;
  insert into public.client_project_access (project_id, user_id, granted_by)
  values (p_project_id, p_user_id, auth.uid())
  on conflict do nothing;
  perform private.notify(p_user_id, 'You can now follow your website project', v_project.title, '/portal/projects/' || p_project_id);
  perform private.audit('client.access_granted', 'project', p_project_id, jsonb_build_object('client_user_id', p_user_id));
end;
$$;

create or replace function public.revoke_client_project_access(p_user_id uuid, p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  delete from public.client_project_access where user_id = p_user_id and project_id = p_project_id;
  perform private.audit('client.access_revoked', 'project', p_project_id, jsonb_build_object('client_user_id', p_user_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Client read model (customer-safe fields only)
-- ---------------------------------------------------------------------------
create or replace function private.client_project_json(p_project_id uuid, p_detail boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'reference', p.reference,
    'title', p.title,
    'business_name', c.business_name,
    'status', p.status,
    'progress_percent', p.progress_percent,
    'deadline', p.deadline,
    'preview_url', p.preview_url,
    'live_url', p.live_url,
    'updated_at', p.last_activity_at,
    'design', case when p.design_mode = 'template'
      then jsonb_build_object('name', p.template_snapshot ->> 'name', 'slug', p.template_snapshot ->> 'slug')
      when p.design_mode = 'custom' then jsonb_build_object('name', 'Custom design') end,
    'open_tickets', (select count(*) from public.support_tickets t where t.project_id = p.id and t.status not in ('resolved', 'closed'))
  ) || case when p_detail then jsonb_build_object(
    'pages', coalesce((select jsonb_agg(pp.name order by pp.sort_order) from public.project_pages pp where pp.project_id = p.id), '[]'::jsonb),
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at)
                          from public.project_status_history h where h.project_id = p.id), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
                            'reference', pay.reference, 'kind', pay.kind, 'amount', pay.amount, 'currency', pay.currency,
                            'status', pay.status, 'mode', pay.mode,
                            'pay_url', case when pay.status in ('created', 'failed', 'authorized', 'partially_paid') then pay.payment_link_url end)
                          order by pay.created_at)
                          from public.payments pay where pay.project_id = p.id
                            and pay.status not in ('awaiting_approval', 'rejected', 'approved', 'cancelled')), '[]'::jsonb)
  ) else '{}'::jsonb end
  from public.projects p
  join public.clients c on c.id = p.client_id
  where p.id = p_project_id;
$$;

create or replace function public.get_client_projects()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_client() then
    raise exception 'This view is for client accounts.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(private.client_project_json(a.project_id, false) order by a.created_at desc)
    from public.client_project_access a where a.user_id = auth.uid()
  ), '[]'::jsonb);
end;
$$;

create or replace function public.get_client_project(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.client_can_access_project(p_project_id) then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  return private.client_project_json(p_project_id, true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Support ticket operations
-- ---------------------------------------------------------------------------
create or replace function public.create_support_ticket(
  p_project_id uuid, p_kind public.ticket_kind, p_title text, p_description text,
  p_priority public.priority_level default 'normal', p_preferred_time text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_id uuid;
  v_title text := trim(coalesce(p_title, ''));
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer', 'client']::public.app_role[]);
  select * into v_project from public.projects where id = p_project_id;
  if v_project.id is null or not (private.can_access_project(p_project_id) or private.client_can_access_project(p_project_id)) then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  if char_length(v_title) not between 3 and 200 then
    raise exception 'Give your request a short title (3 to 200 characters).';
  end if;
  if char_length(coalesce(p_description, '')) > 5000 then
    raise exception 'The description must be 5000 characters or fewer.';
  end if;

  insert into public.support_tickets (project_id, kind, title, description, priority, preferred_time, created_by, assigned_to)
  values (p_project_id, p_kind, v_title, trim(coalesce(p_description, '')), coalesce(p_priority, 'normal'),
          nullif(trim(coalesce(p_preferred_time, '')), ''), auth.uid(), v_project.developer_id)
  returning id into v_id;

  perform private.notify_roles(array['manager', 'founder']::public.app_role[], 'New support request: ' || v_title,
    v_project.title || ' · ' || replace(p_kind::text, '_', ' '), '/support/' || v_id);
  perform private.notify(v_project.developer_id, 'New support request on your project', v_title, '/support/' || v_id);
  perform private.audit('ticket.created', 'support_ticket', v_id, jsonb_build_object('project_id', p_project_id, 'kind', p_kind));
  return v_id;
end;
$$;

create or replace function public.add_ticket_message(p_ticket_id uuid, p_body text, p_internal boolean default false)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.support_tickets;
  v_id uuid;
  v_client boolean := private.is_client();
  v_link text;
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer', 'client']::public.app_role[]);
  select * into v_ticket from public.support_tickets where id = p_ticket_id for update;
  if v_ticket.id is null or not private.can_access_ticket(p_ticket_id) then
    raise exception 'Request not found.' using errcode = 'P0002';
  end if;
  if v_ticket.status = 'closed' then
    raise exception 'This request is closed. Open a new request instead.';
  end if;
  if char_length(trim(coalesce(p_body, ''))) not between 1 and 5000 then
    raise exception 'Write a message between 1 and 5000 characters.';
  end if;
  if v_client and coalesce(p_internal, false) then
    raise exception 'Clients cannot post internal notes.' using errcode = '42501';
  end if;

  insert into public.support_ticket_messages (ticket_id, author_id, body, internal)
  values (p_ticket_id, auth.uid(), trim(p_body), coalesce(p_internal, false))
  returning id into v_id;

  -- A client reply re-opens a request that was waiting on them or resolved.
  if v_client and v_ticket.status in ('waiting_on_client', 'resolved') then
    update public.support_tickets set status = 'open', resolved_at = null where id = p_ticket_id;
  else
    update public.support_tickets set updated_at = now() where id = p_ticket_id;
  end if;

  if v_client then
    perform private.notify(v_ticket.assigned_to, 'Client replied: ' || v_ticket.title, left(trim(p_body), 200), '/support/' || p_ticket_id);
    perform private.notify_roles(array['manager']::public.app_role[], 'Client replied: ' || v_ticket.title, left(trim(p_body), 200), '/support/' || p_ticket_id);
  elsif not coalesce(p_internal, false) then
    v_link := case when (select role::text from public.profiles where id = v_ticket.created_by) = 'client'
      then '/portal/support/' || p_ticket_id else '/support/' || p_ticket_id end;
    perform private.notify(v_ticket.created_by, 'New reply: ' || v_ticket.title, left(trim(p_body), 200), v_link);
  end if;
  return v_id;
end;
$$;

-- Staff: status/priority/assignment (developers: status only on their projects).
-- Clients: may only close their own request, or reopen a resolved one.
create or replace function public.update_support_ticket(
  p_ticket_id uuid, p_status public.ticket_status default null,
  p_priority public.priority_level default null, p_assigned_to uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.support_tickets;
  v_role text := private.current_app_role()::text;
  v_status public.ticket_status;
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer', 'client']::public.app_role[]);
  select * into v_ticket from public.support_tickets where id = p_ticket_id for update;
  if v_ticket.id is null or not private.can_access_ticket(p_ticket_id) then
    raise exception 'Request not found.' using errcode = 'P0002';
  end if;
  v_status := coalesce(p_status, v_ticket.status);

  if v_role = 'client' then
    if p_priority is not null or p_assigned_to is not null
       or not ((v_status = 'closed') or (v_ticket.status = 'resolved' and v_status = 'open')) then
      raise exception 'You can close your request or reopen a resolved one.' using errcode = '42501';
    end if;
  elsif v_role in ('developer', 'sales') then
    if p_priority is not null or p_assigned_to is not null or v_status = 'closed' then
      raise exception 'Only managers can change priority, assignment or close requests.' using errcode = '42501';
    end if;
  end if;
  if p_assigned_to is not null and not exists (
    select 1 from public.profiles where id = p_assigned_to and is_active and role::text in ('founder', 'manager', 'developer')
  ) then
    raise exception 'Assign the request to an active manager or developer.';
  end if;

  update public.support_tickets set
    status = v_status,
    priority = coalesce(p_priority, priority),
    assigned_to = coalesce(p_assigned_to, assigned_to),
    resolved_at = case when v_status = 'resolved' then coalesce(resolved_at, now()) when v_status in ('open', 'in_progress', 'waiting_on_client') then null else resolved_at end,
    closed_at = case when v_status = 'closed' then coalesce(closed_at, now()) else null end
  where id = p_ticket_id;

  if v_status is distinct from v_ticket.status and v_role <> 'client' then
    perform private.notify(v_ticket.created_by, 'Request ' || replace(v_status::text, '_', ' ') || ': ' || v_ticket.title, null,
      case when (select role::text from public.profiles where id = v_ticket.created_by) = 'client'
        then '/portal/support/' || p_ticket_id else '/support/' || p_ticket_id end);
  end if;
  if p_assigned_to is not null and p_assigned_to is distinct from v_ticket.assigned_to then
    perform private.notify(p_assigned_to, 'Support request assigned to you', v_ticket.title, '/support/' || p_ticket_id);
  end if;
  perform private.audit('ticket.updated', 'support_ticket', p_ticket_id, jsonb_build_object(
    'from_status', v_ticket.status, 'to_status', v_status, 'assigned_to', coalesce(p_assigned_to, v_ticket.assigned_to)));
end;
$$;

-- Clients may also update their own name/phone and notifications.
create or replace function public.update_my_profile(p_full_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer', 'client']::public.app_role[]);
  if char_length(trim(coalesce(p_full_name, ''))) not between 1 and 120 then
    raise exception 'Enter your name.';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
    raise exception 'Enter a valid phone number.';
  end if;
  update public.profiles set full_name = trim(p_full_name), phone = v_phone where id = auth.uid();
end;
$$;

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer', 'client']::public.app_role[]);
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.is_staff(), private.is_client(), private.can_manage_role(text, text),
  private.client_can_access_project(uuid), private.can_access_ticket(uuid), private.client_project_json(uuid, boolean),
  public.assert_can_manage_account(public.app_role, uuid), public.log_account_action(uuid, text, jsonb),
  public.sync_profile_email(uuid, text), public.grant_client_project_access(uuid, uuid),
  public.revoke_client_project_access(uuid, uuid), public.get_client_projects(), public.get_client_project(uuid),
  public.create_support_ticket(uuid, public.ticket_kind, text, text, public.priority_level, text),
  public.add_ticket_message(uuid, text, boolean),
  public.update_support_ticket(uuid, public.ticket_status, public.priority_level, uuid)
from public, anon, authenticated;

-- Used inside RLS policies.
grant execute on function private.is_staff(), private.is_client(), private.client_can_access_project(uuid), private.can_access_ticket(uuid)
to authenticated;

grant execute on function
  public.assert_can_manage_account(public.app_role, uuid),
  public.log_account_action(uuid, text, jsonb),
  public.grant_client_project_access(uuid, uuid),
  public.revoke_client_project_access(uuid, uuid),
  public.get_client_projects(),
  public.get_client_project(uuid),
  public.create_support_ticket(uuid, public.ticket_kind, text, text, public.priority_level, text),
  public.add_ticket_message(uuid, text, boolean),
  public.update_support_ticket(uuid, public.ticket_status, public.priority_level, uuid)
to authenticated;

grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
