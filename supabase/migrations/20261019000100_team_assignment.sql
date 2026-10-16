-- ZEP: up to two developers per project, developer capacity, and workload.
--
-- * projects.developer_id stays the LEAD developer (all existing logic keeps
--   working); projects.co_developer_id is an optional second developer.
-- * A developer is "occupied" by every project they are on until it is
--   completed or cancelled. Submitting work, sharing a preview or delivering
--   does not free them.
-- * app_settings.developer_capacity (default 2) caps occupied projects per
--   developer. Assignment locks the developer's profile row, so two managers
--   assigning at the same moment cannot exceed the cap.

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
alter table public.projects add column if not exists co_developer_id uuid references public.profiles (id);
alter table public.projects drop constraint if exists projects_co_developer_check;
alter table public.projects add constraint projects_co_developer_check
  check (co_developer_id is null or (developer_id is not null and co_developer_id <> developer_id));
create index if not exists projects_co_developer_idx on public.projects (co_developer_id);

alter table public.app_settings drop constraint if exists app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check check (key in (
  'agency_name', 'default_deadline_days', 'default_currency', 'default_priority',
  'agent_commission_percent', 'direct_discount_percent', 'developer_capacity'
));
insert into public.app_settings (key, value) values ('developer_capacity', '2'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Access: the second developer has the same access as the lead
-- ---------------------------------------------------------------------------
create or replace function private.is_project_developer(p_project public.projects, p_user uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_user is not null and (p_project.developer_id = p_user or p_project.co_developer_id = p_user);
$$;

create or replace function private.actor_for(p_project public.projects)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case private.current_app_role()
    when 'founder' then 'founder'
    when 'manager' then 'manager'
    when 'sales' then case when p_project.sales_agent_id = auth.uid() then 'sales_owner' end
    when 'developer' then case when private.is_project_developer(p_project, auth.uid()) then 'developer_assignee' end
  end;
$$;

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
        when 'developer' then private.is_project_developer(pr, auth.uid())
        else false
      end
  );
$$;

create or replace function private.valid_issue_assignee(p_user_id uuid, p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is null or exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.is_active
      and (
        p.role in ('manager', 'founder')
        or (p.role = 'developer' and exists (
          select 1 from public.projects pr where pr.id = p_project_id and private.is_project_developer(pr, p.id)))
      )
  );
$$;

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
        or (private.current_app_role()::text = 'developer' and private.is_project_developer(p, auth.uid()))
        or (private.current_app_role()::text = 'sales' and p.sales_agent_id = auth.uid())
        or (private.is_client() and (t.created_by = auth.uid() or private.client_can_access_project(t.project_id)))
      )
  );
$$;

-- Keep the co-developer informed about status changes made by others.
create or replace function private.notify_co_developer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  select * into v_project from public.projects where id = new.project_id;
  if v_project.co_developer_id is not null and v_project.co_developer_id is distinct from new.changed_by then
    perform private.notify(v_project.co_developer_id, 'Project ' || replace(new.to_status::text, '_', ' '),
      v_project.title || coalesce(': ' || new.note, ''), '/projects/' || v_project.id);
  end if;
  return new;
end;
$$;
drop trigger if exists project_status_notify_co_developer on public.project_status_history;
create trigger project_status_notify_co_developer after insert on public.project_status_history
  for each row execute function private.notify_co_developer();

-- ---------------------------------------------------------------------------
-- Capacity and workload
-- ---------------------------------------------------------------------------
create or replace function private.developer_capacity()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select least(greatest((value #>> '{}')::numeric, 1), 20)::integer
    from public.app_settings where key = 'developer_capacity'), 2);
$$;

-- Projects that keep a developer occupied (everything not completed/cancelled).
create or replace function private.developer_active_count(p_developer_id uuid, p_exclude_project uuid default null)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.projects pr
  where (pr.developer_id = p_developer_id or pr.co_developer_id = p_developer_id)
    and pr.status not in ('completed', 'cancelled', 'draft')
    and (p_exclude_project is null or pr.id <> p_exclude_project);
$$;

-- Lock an active developer and check they can take this project.
create or replace function private.claim_developer(p_developer_id uuid, p_project_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_count integer;
  v_capacity integer := private.developer_capacity();
begin
  -- Row lock serialises concurrent assignments of the same developer.
  select full_name into v_name from public.profiles
    where id = p_developer_id and role = 'developer' and is_active
    for update;
  if v_name is null then
    raise exception 'Choose an active developer.';
  end if;
  v_count := private.developer_active_count(p_developer_id, p_project_id);
  if v_count >= v_capacity then
    raise exception '% already has % unfinished project(s) (limit %). Choose another developer or raise the limit in Settings.',
      v_name, v_count, v_capacity;
  end if;
  return v_name;
end;
$$;

create or replace function public.get_developer_workload()
returns table (
  developer_id uuid,
  full_name text,
  active_projects integer,
  overdue_projects integer,
  capacity integer,
  available boolean,
  project_refs text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  return query
  select p.id, p.full_name,
    count(pr.id)::integer,
    count(pr.id) filter (where pr.deadline < (now() at time zone 'Asia/Kolkata')::date and pr.status not in ('delivered'))::integer,
    private.developer_capacity(),
    count(pr.id) < private.developer_capacity(),
    coalesce(array_agg(pr.reference order by pr.deadline nulls last) filter (where pr.id is not null), '{}')
  from public.profiles p
  left join public.projects pr
    on (pr.developer_id = p.id or pr.co_developer_id = p.id)
   and pr.status not in ('completed', 'cancelled', 'draft')
  where p.role = 'developer' and p.is_active
  group by p.id, p.full_name
  order by count(pr.id), p.full_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Assignment
-- ---------------------------------------------------------------------------

-- Lead developer only (kept for the existing "Assign developer" control).
-- Now capacity-checked; an existing second developer is kept unless they
-- become the lead.
create or replace function public.assign_project(p_project_id uuid, p_developer_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  select * into v_project from public.projects where id = p_project_id;
  perform public.assign_project_team(
    p_project_id,
    case when v_project.co_developer_id is null or v_project.co_developer_id = p_developer_id
      then array[p_developer_id]
      else array[p_developer_id, v_project.co_developer_id] end,
    p_note);
end;
$$;

-- Assign one or two developers. p_developer_ids[1] becomes the lead.
create or replace function public.assign_project_team(p_project_id uuid, p_developer_ids uuid[], p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_lead uuid;
  v_co uuid;
  v_lead_name text;
  v_co_name text;
  v_link text := '/projects/' || p_project_id;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_old uuid[];
  v_new uuid[];
  v_dev uuid;
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);

  if p_developer_ids is null or cardinality(p_developer_ids) not between 1 and 2 then
    raise exception 'Choose one or two developers.';
  end if;
  v_lead := p_developer_ids[1];
  v_co := case when cardinality(p_developer_ids) = 2 then p_developer_ids[2] end;
  if v_lead is null or v_lead = v_co then
    raise exception 'Choose two different developers.';
  end if;
  if v_project.status in ('draft', 'completed', 'cancelled') then
    raise exception 'A % project cannot be assigned.', replace(v_project.status::text, '_', ' ');
  end if;
  if v_project.status = 'on_hold' then
    raise exception 'Resume the project before changing developers.';
  end if;
  if v_project.developer_id is not distinct from v_lead and v_project.co_developer_id is not distinct from v_co then
    raise exception 'These developers are already assigned.';
  end if;

  -- Lock developers in a fixed order (avoids deadlocks) and check capacity.
  for v_dev in select unnest(array_remove(array[v_lead, v_co], null)) order by 1 loop
    if v_dev = v_lead then v_lead_name := private.claim_developer(v_dev, p_project_id);
    else v_co_name := private.claim_developer(v_dev, p_project_id); end if;
  end loop;

  v_old := array_remove(array[v_project.developer_id, v_project.co_developer_id], null);
  v_new := array_remove(array[v_lead, v_co], null);

  update public.projects
    set developer_id = v_lead, co_developer_id = v_co,
        manager_id = coalesce(manager_id, auth.uid()), last_activity_at = now()
    where id = p_project_id;

  if v_project.status in ('submitted', 'manager_review', 'awaiting_assignment') then
    perform private.apply_status(p_project_id, v_project.status, 'assigned',
      coalesce(v_note, 'Assigned to ' || v_lead_name || coalesce(' and ' || v_co_name, '')));
  else
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'review_note', 'everyone',
      'Developers changed to ' || v_lead_name || coalesce(' (lead) and ' || v_co_name, '') || coalesce('. ' || v_note, '.'));
  end if;

  foreach v_dev in array v_new loop
    if not v_dev = any (v_old) then
      perform private.notify(v_dev, 'New project assigned', v_project.title || ' (' || v_project.reference || ')', v_link);
    end if;
  end loop;
  foreach v_dev in array v_old loop
    if not v_dev = any (v_new) then
      perform private.notify(v_dev, 'Project reassigned', v_project.title || ' was assigned to another developer.', '/dashboard');
    end if;
  end loop;
  perform private.notify(v_project.sales_agent_id, 'Developer assigned',
    v_lead_name || coalesce(' and ' || v_co_name, '') || ' are working on ' || v_project.title || '.', v_link);
  perform private.audit('project.assigned', 'project', p_project_id, jsonb_build_object(
    'from_developer', v_project.developer_id, 'from_co_developer', v_project.co_developer_id,
    'to_developer', v_lead, 'to_co_developer', v_co, 'note', v_note));
end;
$$;

-- Remove the second developer (the lead stays).
create or replace function public.remove_co_developer(p_project_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if v_project.co_developer_id is null then
    raise exception 'This project has no second developer.';
  end if;
  update public.projects set co_developer_id = null, last_activity_at = now() where id = p_project_id;
  insert into public.project_updates (project_id, author_id, kind, visibility, body)
  values (p_project_id, auth.uid(), 'review_note', 'everyone',
    'Second developer removed' || coalesce('. ' || nullif(trim(coalesce(p_note, '')), ''), '.'));
  perform private.notify(v_project.co_developer_id, 'Removed from project', v_project.title || ' no longer needs you.', '/dashboard');
  perform private.audit('project.co_developer_removed', 'project', p_project_id,
    jsonb_build_object('developer', v_project.co_developer_id));
end;
$$;

-- Founder setting for the capacity limit.
create or replace function public.update_app_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['founder']::public.app_role[]);
  if p_key = 'agency_name' then
    if jsonb_typeof(p_value) <> 'string' or char_length(trim(p_value #>> '{}')) not between 1 and 120 then
      raise exception 'Agency name must be 1 to 120 characters.';
    end if;
  elsif p_key = 'default_deadline_days' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 1 and 365
       or (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric) then
      raise exception 'Default deadline must be a whole number of days between 1 and 365.';
    end if;
  elsif p_key = 'default_currency' then
    if jsonb_typeof(p_value) <> 'string' or (p_value #>> '{}') !~ '^[A-Z]{3}$' then
      raise exception 'Currency must be a 3-letter code such as INR.';
    end if;
  elsif p_key = 'default_priority' then
    if jsonb_typeof(p_value) <> 'string' or (p_value #>> '{}') not in ('low', 'normal', 'high', 'urgent') then
      raise exception 'Choose a valid priority.';
    end if;
  elsif p_key in ('agent_commission_percent', 'direct_discount_percent') then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 0 and 50 then
      raise exception 'Percentages must be between 0 and 50.';
    end if;
  elsif p_key = 'developer_capacity' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 1 and 20
       or (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric) then
      raise exception 'Developer capacity must be a whole number between 1 and 20.';
    end if;
  else
    raise exception 'Unknown setting.';
  end if;
  insert into public.app_settings (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform private.audit('settings.updated', 'app_setting', null, jsonb_build_object('key', p_key, 'value', p_value));
end;
$$;

revoke all on function public.assign_project_team(uuid, uuid[], text) from public, anon;
revoke all on function public.remove_co_developer(uuid, text) from public, anon;
revoke all on function public.get_developer_workload() from public, anon;
grant execute on function public.assign_project_team(uuid, uuid[], text) to authenticated;
grant execute on function public.remove_co_developer(uuid, text) to authenticated;
grant execute on function public.get_developer_workload() to authenticated;
