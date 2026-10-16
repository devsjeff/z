-- Agency Ops Portal — business operations
-- Every state change is a SECURITY DEFINER function that (1) identifies the
-- caller from the verified JWT via auth.uid(), (2) checks their role and
-- relationship to the record, (3) validates the business rule, and (4) writes
-- history, notifications and audit entries in the same transaction.
-- Error codes: 42501 = permission denied, P0002 = not found, P0001 = rule violation
-- (P0001 messages are written for end users and shown in the UI).

-- ===========================================================================
-- Internal helpers
-- ===========================================================================

create or replace function private.require_role(p_roles public.app_role[])
returns public.app_role
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.current_app_role();
begin
  if v_role is null then
    raise exception 'Your session has expired or your account is inactive.' using errcode = '42501';
  end if;
  if not (v_role = any (p_roles)) then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  return v_role;
end;
$$;

-- The caller's relationship to a project, or NULL if they have none.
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
    when 'developer' then case when p_project.developer_id = auth.uid() then 'developer_assignee' end
  end;
$$;

-- Lock and return a project the caller can access, or raise "not found"
-- (the same error whether it does not exist or is not theirs).
create or replace function private.lock_project(p_project_id uuid)
returns public.projects
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  select * into v_project from public.projects where id = p_project_id for update;
  if v_project.id is null or not private.can_access_project(p_project_id) then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  return v_project;
end;
$$;

-- Mirror of TRANSITION_RULES in src/lib/domain/project-status.ts.
create or replace function private.project_transition_allowed(
  p_from public.project_status,
  p_to public.project_status,
  p_actor text
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_actor is null or p_actor not in ('sales_owner', 'developer_assignee', 'manager', 'founder') then false
    when p_from = 'draft' and p_to in ('submitted', 'cancelled') then p_actor in ('sales_owner', 'manager', 'founder')
    when p_actor = 'sales_owner' then false
    when p_actor = 'developer_assignee' then
      (p_from in ('assigned', 'revision_requested') and p_to = 'in_progress')
      or (p_from in ('in_progress', 'revision_requested') and p_to = 'internal_review')
    else
      (p_from = 'submitted' and p_to = 'manager_review')
      or (p_from in ('submitted', 'manager_review') and p_to in ('awaiting_assignment', 'draft'))
      or (p_from in ('submitted', 'manager_review', 'awaiting_assignment') and p_to = 'assigned')
      or (p_from in ('assigned', 'revision_requested') and p_to = 'in_progress')
      or (p_from in ('in_progress', 'revision_requested') and p_to = 'internal_review')
      or (p_from in ('internal_review', 'ready_for_delivery', 'delivered') and p_to = 'revision_requested')
      or (p_from = 'internal_review' and p_to = 'ready_for_delivery')
      or (p_from = 'ready_for_delivery' and p_to = 'delivered')
      or (p_from = 'delivered' and p_to = 'completed')
      or (p_from in ('submitted', 'manager_review', 'awaiting_assignment', 'assigned', 'in_progress',
                     'internal_review', 'revision_requested', 'ready_for_delivery', 'delivered')
          and p_to in ('on_hold', 'cancelled'))
      or (p_from = 'on_hold' and p_to in ('submitted', 'manager_review', 'awaiting_assignment', 'assigned',
                     'in_progress', 'internal_review', 'revision_requested', 'ready_for_delivery', 'delivered', 'cancelled'))
  end;
$$;

create or replace function private.audit_as(
  p_actor uuid, p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_actor, p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
$$;

create or replace function private.audit(
  p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.audit_as(auth.uid(), p_action, p_entity_type, p_entity_id, p_metadata);
$$;

create or replace function private.notify(p_user_id uuid, p_title text, p_body text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body, link)
  select p.id, left(p_title, 200), left(coalesce(p_body, ''), 1000), p_link
  from public.profiles p
  where p.id = p_user_id and p.is_active and p.id is distinct from auth.uid();
$$;

create or replace function private.notify_roles(
  p_roles public.app_role[], p_title text, p_body text, p_link text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body, link)
  select p.id, left(p_title, 200), left(coalesce(p_body, ''), 1000), p_link
  from public.profiles p
  where p.role = any (p_roles) and p.is_active and p.id is distinct from auth.uid();
$$;

create or replace function private.apply_status(
  p_project_id uuid, p_from public.project_status, p_to public.project_status, p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects set
    status = p_to,
    status_before_hold = case when p_to = 'on_hold' then p_from when p_from = 'on_hold' then null else status_before_hold end,
    submitted_at = case when p_to = 'submitted' then now() else submitted_at end,
    delivered_at = case when p_to = 'delivered' then now() else delivered_at end,
    completed_at = case when p_to = 'completed' then now() else completed_at end,
    progress_percent = case when p_to = 'completed' then 100 else progress_percent end,
    last_activity_at = now()
  where id = p_project_id;

  insert into public.project_status_history (project_id, from_status, to_status, changed_by, note)
  values (p_project_id, p_from, p_to, auth.uid(), nullif(trim(coalesce(p_note, '')), ''));
end;
$$;

create or replace function private.project_snapshot(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'client', jsonb_build_object(
      'contact_name', c.contact_name, 'business_name', c.business_name, 'phone', c.phone,
      'email', c.email, 'category', c.category, 'city', c.city, 'reference_url', c.reference_url
    ),
    'title', p.title,
    'requirements', p.requirements,
    'package_name', p.package_name,
    'budget_estimate', p.budget_estimate,
    'reference_urls', to_jsonb(p.reference_urls),
    'deadline', p.deadline,
    'priority', p.priority,
    'page_mode', p.page_mode,
    'pages', coalesce(
      (select jsonb_agg(pp.name order by pp.sort_order) from public.project_pages pp where pp.project_id = p.id),
      '[]'::jsonb
    )
  )
  from public.projects p
  join public.clients c on c.id = p.client_id
  where p.id = p_project_id;
$$;

create or replace function private.jsonb_text_array(p_value jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(trim(x)) filter (where trim(x) <> ''), '{}')
  from jsonb_array_elements_text(
    case when jsonb_typeof(p_value) = 'array' then p_value else '[]'::jsonb end
  ) as t(x);
$$;

create or replace function private.replace_pages(p_project_id uuid, p_pages jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_pages is null or jsonb_typeof(p_pages) <> 'array' then
    raise exception 'The page list is invalid.';
  end if;
  if jsonb_array_length(p_pages) > 40 then
    raise exception 'A project can have at most 40 pages.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_pages) e
    where char_length(trim(coalesce(e ->> 'name', ''))) not between 1 and 80
  ) then
    raise exception 'Every page needs a name between 1 and 80 characters.';
  end if;

  delete from public.project_pages where project_id = p_project_id;

  insert into public.project_pages (project_id, name, slug, sort_order, is_default)
  select p_project_id,
         trim(s.e ->> 'name'),
         case when s.rn = 1 then s.base else s.base || '-' || s.rn end,
         s.ord - 1,
         coalesce((s.e ->> 'is_default')::boolean, false)
  from (
    select t.e, t.ord, private.slugify(t.e ->> 'name') as base,
           row_number() over (partition by private.slugify(t.e ->> 'name') order by t.ord) as rn
    from jsonb_array_elements(p_pages) with ordinality as t(e, ord)
  ) s;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Validate and write client fields from a JSON object.
create or replace function private.write_client(p_client_id uuid, p_client jsonb, p_created_by uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_client_id;
  v_business text := trim(coalesce(p_client ->> 'business_name', ''));
  v_category text := nullif(p_client ->> 'category', '');
  v_phone text := trim(coalesce(p_client ->> 'phone', ''));
  v_email text := lower(trim(coalesce(p_client ->> 'email', '')));
  v_ref text := nullif(trim(coalesce(p_client ->> 'reference_url', '')), '');
begin
  if v_business = '' then
    raise exception 'Business name is required.';
  end if;
  if v_category is null then
    raise exception 'Choose a business category.';
  end if;
  if v_phone <> '' and v_phone !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
    raise exception 'Enter a valid phone number.';
  end if;
  if v_email <> '' and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  if v_ref is not null and v_ref !~ '^https://[^\s/?#]+\.[^\s/?#]+' then
    raise exception 'The existing website link must start with https://';
  end if;

  if v_id is null then
    insert into public.clients (contact_name, business_name, phone, email, category, city, reference_url, created_by)
    values (
      left(trim(coalesce(p_client ->> 'contact_name', '')), 120), left(v_business, 160), v_phone, v_email,
      v_category::public.business_category, left(trim(coalesce(p_client ->> 'city', '')), 120), v_ref, p_created_by
    )
    returning id into v_id;
  else
    update public.clients set
      contact_name = left(trim(coalesce(p_client ->> 'contact_name', '')), 120),
      business_name = left(v_business, 160),
      phone = v_phone,
      email = v_email,
      category = v_category::public.business_category,
      city = left(trim(coalesce(p_client ->> 'city', '')), 120),
      reference_url = v_ref
    where id = v_id;
  end if;
  return v_id;
end;
$$;

-- Validate and write editable project requirement fields.
create or replace function private.write_project_fields(p_project_id uuid, p_project jsonb, p_business_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_urls text[] := private.jsonb_text_array(p_project -> 'reference_urls');
  v_budget bigint := (p_project ->> 'budget_estimate')::bigint;
begin
  if cardinality(v_urls) > 10 then
    raise exception 'Add at most 10 reference links.';
  end if;
  if exists (select 1 from unnest(v_urls) u where u !~ '^https://[^\s/?#]+\.[^\s/?#]+' or char_length(u) > 2048) then
    raise exception 'Each reference link must be a full https:// address.';
  end if;
  if v_budget is not null and (v_budget < 0 or v_budget > 10000000000) then
    raise exception 'The budget estimate is not valid.';
  end if;
  if char_length(coalesce(p_project ->> 'requirements', '')) > 5000 then
    raise exception 'Additional requirements must be 5000 characters or fewer.';
  end if;

  update public.projects set
    title = left(coalesce(nullif(trim(p_project ->> 'title'), ''), trim(p_business_name) || ' website'), 200),
    requirements = trim(coalesce(p_project ->> 'requirements', '')),
    package_name = left(trim(coalesce(p_project ->> 'package_name', '')), 120),
    budget_estimate = v_budget,
    reference_urls = v_urls,
    page_mode = case when p_project ->> 'page_mode' = 'custom' then 'custom' else 'default' end,
    deadline = nullif(p_project ->> 'deadline', '')::date,
    priority = coalesce(nullif(p_project ->> 'priority', ''), 'normal')::public.priority_level,
    confirmed = coalesce((p_project ->> 'confirmed')::boolean, false),
    last_activity_at = now()
  where id = p_project_id;
end;
$$;

create or replace function private.open_system_issue(
  p_payment_id uuid, p_title text, p_description text, p_priority public.priority_level
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_issue_id uuid;
  v_project_id uuid;
begin
  select id into v_issue_id from public.payment_issues
  where payment_id = p_payment_id and title = p_title and status not in ('resolved', 'closed')
  limit 1;
  if v_issue_id is not null then
    update public.payment_issues
      set description = left(description || E'\n\n' || to_char(now(), 'YYYY-MM-DD HH24:MI') || ' — ' || p_description, 5000)
      where id = v_issue_id;
    return v_issue_id;
  end if;

  select project_id into v_project_id from public.payments where id = p_payment_id;
  insert into public.payment_issues (project_id, payment_id, title, description, priority, source)
  values (v_project_id, p_payment_id, p_title, left(p_description, 5000), p_priority, 'system')
  returning id into v_issue_id;

  perform private.notify_roles(array['founder', 'manager']::public.app_role[],
    'Payment issue: ' || p_title, p_description, '/issues/' || v_issue_id);
  perform private.audit_as(null, 'issue.created_by_system', 'payment_issue', v_issue_id,
    jsonb_build_object('payment_id', p_payment_id, 'title', p_title));
  return v_issue_id;
end;
$$;

-- Recalculate refund totals from confirmed refunds (idempotent).
create or replace function private.recompute_refunds(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_refunded bigint;
  v_pending boolean;
  v_status public.payment_status;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  select coalesce(sum(amount) filter (where status = 'processed'), 0),
         coalesce(bool_or(status = 'processing'), false)
    into v_refunded, v_pending
  from public.refund_requests where payment_id = p_payment_id;

  v_refunded := least(v_refunded, v_payment.amount_paid);

  if v_payment.status not in ('paid', 'refund_pending', 'partially_refunded', 'refunded') then
    update public.payments set amount_refunded = v_refunded where id = p_payment_id;
    return;
  end if;

  v_status := case
    when v_payment.amount_paid > 0 and v_refunded >= v_payment.amount_paid then 'refunded'
    when v_pending then 'refund_pending'
    when v_refunded > 0 then 'partially_refunded'
    else 'paid'
  end;
  update public.payments set amount_refunded = v_refunded, status = v_status where id = p_payment_id;
end;
$$;

-- ===========================================================================
-- Projects
-- ===========================================================================

create or replace function public.save_project_draft(
  p_project_id uuid, p_client jsonb, p_project jsonb, p_pages jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.require_role(array['sales', 'manager', 'founder']::public.app_role[]);
  v_project public.projects;
  v_client_id uuid;
  v_id uuid;
begin
  if p_project_id is null then
    v_client_id := private.write_client(null, p_client, auth.uid());
    insert into public.projects (client_id, title, sales_agent_id)
    values (v_client_id, left(trim(p_client ->> 'business_name') || ' website', 200), auth.uid())
    returning id into v_id;
    perform private.write_project_fields(v_id, p_project, p_client ->> 'business_name');
    insert into public.project_status_history (project_id, from_status, to_status, changed_by)
    values (v_id, null, 'draft', auth.uid());
    perform private.audit('project.created', 'project', v_id, jsonb_build_object('role', v_role));
  else
    v_project := private.lock_project(p_project_id);
    if v_project.status <> 'draft' then
      raise exception 'Only draft projects can be edited here. Submitted requirements are corrected by a manager.';
    end if;
    if private.actor_for(v_project) not in ('sales_owner', 'manager', 'founder') then
      raise exception 'You do not have permission to do that.' using errcode = '42501';
    end if;
    v_id := v_project.id;
    perform private.write_client(v_project.client_id, p_client, auth.uid());
    perform private.write_project_fields(v_id, p_project, p_client ->> 'business_name');
  end if;

  perform private.replace_pages(v_id, coalesce(p_pages, '[]'::jsonb));
  return v_id;
end;
$$;

create or replace function public.submit_project(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_client public.clients;
  v_pages integer;
begin
  perform private.require_role(array['sales', 'manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if private.actor_for(v_project) not in ('sales_owner', 'manager', 'founder') then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  if v_project.status <> 'draft' then
    raise exception 'This project has already been submitted.';
  end if;

  select * into v_client from public.clients where id = v_project.client_id;
  if trim(v_client.contact_name) = '' then
    raise exception 'Add the contact person''s name before submitting.';
  end if;
  if trim(v_client.phone) = '' then
    raise exception 'Add the client''s phone number before submitting.';
  end if;
  select count(*) into v_pages from public.project_pages where project_id = p_project_id;
  if v_pages = 0 then
    raise exception 'Select at least one website page before submitting.';
  end if;
  if v_project.deadline is null then
    raise exception 'Choose a requested deadline before submitting.';
  end if;
  if v_project.deadline < current_date then
    raise exception 'The requested deadline is in the past. Choose a new date.';
  end if;
  if not v_project.confirmed then
    raise exception 'Please confirm that you have checked the required details.';
  end if;

  update public.projects
    set original_submission = coalesce(original_submission, private.project_snapshot(p_project_id))
    where id = p_project_id;
  perform private.apply_status(p_project_id, 'draft', 'submitted', null);

  perform private.notify_roles(array['manager', 'founder']::public.app_role[],
    'New project submitted', v_project.title || ' (' || v_project.reference || ') is ready for review.',
    '/projects/' || p_project_id);
  perform private.audit('project.submitted', 'project', p_project_id, jsonb_build_object('reference', v_project.reference));
end;
$$;

create or replace function public.transition_project(
  p_project_id uuid, p_to public.project_status, p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_actor text;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_link text := '/projects/' || p_project_id;
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  v_actor := private.actor_for(v_project);

  if p_to = 'submitted' and v_project.status <> 'on_hold' then
    raise exception 'Use "Submit to managers" to submit a project.';
  end if;
  if p_to = 'assigned' and v_project.status <> 'on_hold' then
    raise exception 'Use "Assign developer" to assign this project.';
  end if;
  if not private.project_transition_allowed(v_project.status, p_to, v_actor) then
    raise exception 'You cannot move this project from "%" to "%".',
      replace(v_project.status::text, '_', ' '), replace(p_to::text, '_', ' ')
      using errcode = '42501';
  end if;
  if v_project.status = 'on_hold' and p_to <> 'cancelled' and p_to is distinct from v_project.status_before_hold then
    raise exception 'A project on hold can only resume to its previous stage (%).',
      replace(coalesce(v_project.status_before_hold::text, 'unknown'), '_', ' ');
  end if;
  if v_note is null and (
    p_to in ('revision_requested', 'on_hold', 'draft')
    or (p_to = 'cancelled' and v_project.status <> 'draft')
  ) then
    raise exception 'Please add a short note explaining this change.';
  end if;
  if char_length(coalesce(v_note, '')) > 2000 then
    raise exception 'The note must be 2000 characters or fewer.';
  end if;
  if p_to = 'internal_review' and v_project.preview_url is null and v_project.live_url is null then
    raise exception 'Add a preview or live URL before sending the work for review.';
  end if;
  if p_to = 'delivered' and v_project.live_url is null then
    raise exception 'Add the live URL before marking the project delivered.';
  end if;

  perform private.apply_status(p_project_id, v_project.status, p_to, v_note);

  if p_to = 'revision_requested' then
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'revision_request', 'everyone', v_note);
    perform private.notify(v_project.developer_id, 'Revisions requested', v_project.title || ': ' || v_note, v_link);
  elsif p_to = 'internal_review' then
    perform private.notify_roles(array['manager']::public.app_role[], 'Ready for internal review',
      v_project.title || ' is ready for review.', v_link);
  elsif p_to in ('ready_for_delivery', 'delivered', 'completed') then
    perform private.notify(v_project.sales_agent_id, 'Project ' || replace(p_to::text, '_', ' '),
      v_project.title || ' is now ' || replace(p_to::text, '_', ' ') || '.', v_link);
  elsif p_to = 'draft' then
    perform private.notify(v_project.sales_agent_id, 'More information needed',
      v_project.title || ' was returned: ' || v_note, v_link);
  elsif p_to in ('on_hold', 'cancelled') then
    perform private.notify(v_project.sales_agent_id, 'Project ' || replace(p_to::text, '_', ' '), v_project.title || coalesce(': ' || v_note, ''), v_link);
    perform private.notify(v_project.developer_id, 'Project ' || replace(p_to::text, '_', ' '), v_project.title || coalesce(': ' || v_note, ''), v_link);
  end if;

  perform private.audit('project.status_changed', 'project', p_project_id,
    jsonb_build_object('from', v_project.status, 'to', p_to, 'note', v_note));
end;
$$;

create or replace function public.assign_project(p_project_id uuid, p_developer_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_dev_name text;
  v_link text := '/projects/' || p_project_id;
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);

  if v_project.status in ('draft', 'completed', 'cancelled') then
    raise exception 'A % project cannot be assigned.', replace(v_project.status::text, '_', ' ');
  end if;
  if v_project.status = 'on_hold' then
    raise exception 'Resume the project before changing the developer.';
  end if;
  select full_name into v_dev_name from public.profiles
    where id = p_developer_id and role = 'developer' and is_active;
  if v_dev_name is null then
    raise exception 'Choose an active developer.';
  end if;
  if v_project.developer_id = p_developer_id then
    raise exception 'This developer is already assigned.';
  end if;

  update public.projects
    set developer_id = p_developer_id, manager_id = coalesce(manager_id, auth.uid()), last_activity_at = now()
    where id = p_project_id;

  if v_project.status in ('submitted', 'manager_review', 'awaiting_assignment') then
    perform private.apply_status(p_project_id, v_project.status, 'assigned',
      coalesce(nullif(trim(coalesce(p_note, '')), ''), 'Assigned to ' || v_dev_name));
  else
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'review_note', 'everyone',
      'Developer changed to ' || v_dev_name || coalesce('. ' || nullif(trim(coalesce(p_note, '')), ''), '.'));
  end if;

  perform private.notify(p_developer_id, 'New project assigned', v_project.title || ' (' || v_project.reference || ')', v_link);
  if v_project.developer_id is not null then
    perform private.notify(v_project.developer_id, 'Project reassigned', v_project.title || ' was assigned to another developer.', '/dashboard');
  end if;
  perform private.notify(v_project.sales_agent_id, 'Developer assigned', v_dev_name || ' is working on ' || v_project.title || '.', v_link);
  perform private.audit('project.assigned', 'project', p_project_id,
    jsonb_build_object('from_developer', v_project.developer_id, 'to_developer', p_developer_id));
end;
$$;

create or replace function public.update_project_plan(
  p_project_id uuid, p_priority public.priority_level, p_deadline date, p_reason text default null
)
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
  if v_project.status in ('completed', 'cancelled') then
    raise exception 'Closed projects cannot be re-planned.';
  end if;
  if p_priority is null then
    raise exception 'Choose a priority.';
  end if;
  if v_project.priority = p_priority and v_project.deadline is not distinct from p_deadline then
    return;
  end if;

  update public.projects set priority = p_priority, deadline = p_deadline, last_activity_at = now()
    where id = p_project_id;
  insert into public.project_requirement_changes (project_id, changed_by, reason, before, after)
  values (p_project_id, auth.uid(), coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Priority / deadline updated'),
    jsonb_build_object('priority', v_project.priority, 'deadline', v_project.deadline),
    jsonb_build_object('priority', p_priority, 'deadline', p_deadline));
  perform private.notify(v_project.developer_id, 'Deadline or priority changed', v_project.title, '/projects/' || p_project_id);
  perform private.audit('project.plan_updated', 'project', p_project_id,
    jsonb_build_object('priority', p_priority, 'deadline', p_deadline));
end;
$$;

create or replace function public.update_project_requirements(
  p_project_id uuid, p_client jsonb, p_project jsonb, p_pages jsonb, p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if v_project.status in ('draft', 'completed', 'cancelled') then
    raise exception 'Requirements can only be corrected on active submitted projects.';
  end if;
  if v_reason is null then
    raise exception 'Explain why the requirements are being corrected.';
  end if;
  if trim(coalesce(p_client ->> 'contact_name', '')) = '' or trim(coalesce(p_client ->> 'phone', '')) = '' then
    raise exception 'Contact name and phone number are required.';
  end if;
  if p_pages is not null and jsonb_array_length(p_pages) = 0 then
    raise exception 'Keep at least one website page.';
  end if;

  v_before := private.project_snapshot(p_project_id);
  perform private.write_client(v_project.client_id, p_client, auth.uid());
  perform private.write_project_fields(p_project_id,
    p_project || jsonb_build_object('confirmed', true), p_client ->> 'business_name');
  if p_pages is not null then
    perform private.replace_pages(p_project_id, p_pages);
  end if;
  v_after := private.project_snapshot(p_project_id);

  if v_before = v_after then
    raise exception 'Nothing was changed.';
  end if;

  insert into public.project_requirement_changes (project_id, changed_by, reason, before, after)
  values (p_project_id, auth.uid(), left(v_reason, 1000), v_before, v_after);
  insert into public.project_updates (project_id, author_id, kind, visibility, body)
  values (p_project_id, auth.uid(), 'requirement_change', 'everyone', 'Requirements corrected: ' || left(v_reason, 4000));
  perform private.notify(v_project.developer_id, 'Requirements corrected', v_project.title || ': ' || v_reason, '/projects/' || p_project_id);
  perform private.notify(v_project.sales_agent_id, 'Requirements corrected', v_project.title || ': ' || v_reason, '/projects/' || p_project_id);
  perform private.audit('project.requirements_corrected', 'project', p_project_id, jsonb_build_object('reason', v_reason));
end;
$$;

create or replace function public.set_project_links(p_project_id uuid, p_preview_url text, p_live_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_preview text := nullif(trim(coalesce(p_preview_url, '')), '');
  v_live text := nullif(trim(coalesce(p_live_url, '')), '');
  v_lines text[] := '{}';
begin
  perform private.require_role(array['founder', 'manager', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if private.actor_for(v_project) not in ('developer_assignee', 'manager', 'founder') then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  if v_project.status in ('draft', 'submitted', 'manager_review', 'awaiting_assignment', 'completed', 'cancelled') then
    raise exception 'Links can only be shared once the project is assigned and active.';
  end if;
  if v_preview is not null and (v_preview !~ '^https://[^\s/?#]+\.[^\s/?#]+' or char_length(v_preview) > 2048) then
    raise exception 'The preview URL must be a full https:// link.';
  end if;
  if v_live is not null and (v_live !~ '^https://[^\s/?#]+\.[^\s/?#]+' or char_length(v_live) > 2048) then
    raise exception 'The live URL must be a full https:// link.';
  end if;
  if v_project.preview_url is not distinct from v_preview and v_project.live_url is not distinct from v_live then
    return;
  end if;

  if v_project.preview_url is distinct from v_preview then
    v_lines := v_lines || coalesce('Preview URL: ' || v_preview, 'Preview URL removed');
  end if;
  if v_project.live_url is distinct from v_live then
    v_lines := v_lines || coalesce('Live URL: ' || v_live, 'Live URL removed');
  end if;

  update public.projects set preview_url = v_preview, live_url = v_live, last_activity_at = now()
    where id = p_project_id;
  insert into public.project_updates (project_id, author_id, kind, visibility, body)
  values (p_project_id, auth.uid(), 'delivery', 'everyone', array_to_string(v_lines, E'\n'));
  perform private.notify(v_project.sales_agent_id, 'Website link updated', v_project.title, '/projects/' || p_project_id);
  perform private.notify(v_project.manager_id, 'Website link updated', v_project.title, '/projects/' || p_project_id);
  perform private.audit('project.links_updated', 'project', p_project_id,
    jsonb_build_object('preview_url', v_preview, 'live_url', v_live));
end;
$$;

create or replace function public.set_project_progress(p_project_id uuid, p_percent integer, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform private.require_role(array['founder', 'manager', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if private.actor_for(v_project) not in ('developer_assignee', 'manager', 'founder') then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  if v_project.status not in ('assigned', 'in_progress', 'revision_requested', 'internal_review') then
    raise exception 'Progress can only be updated while the project is being built.';
  end if;
  if p_percent is null or p_percent < 0 or p_percent > 100 then
    raise exception 'Progress must be between 0 and 100.';
  end if;
  if char_length(coalesce(v_note, '')) > 5000 then
    raise exception 'The note is too long.';
  end if;

  update public.projects set progress_percent = p_percent, last_activity_at = now() where id = p_project_id;
  if v_note is not null then
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'progress', 'everyone', v_note || ' (' || p_percent || '% complete)');
  end if;
end;
$$;

create or replace function public.add_project_update(
  p_project_id uuid, p_kind public.update_kind, p_body text, p_visibility public.update_visibility default 'everyone'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_actor text;
  v_body text := trim(coalesce(p_body, ''));
  v_visibility public.update_visibility := coalesce(p_visibility, 'everyone');
  v_id uuid;
  v_title text;
  v_link text := '/projects/' || p_project_id;
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  v_actor := private.actor_for(v_project);
  if v_actor is null then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  if char_length(v_body) not between 1 and 5000 then
    raise exception 'Write a message between 1 and 5000 characters.';
  end if;

  if v_actor = 'sales_owner' then
    if p_kind not in ('comment', 'requirement_change') then
      raise exception 'Sales agents can post comments and requirement changes.' using errcode = '42501';
    end if;
    v_visibility := 'everyone';
  elsif v_actor = 'developer_assignee' then
    if p_kind not in ('progress', 'comment', 'blocker') then
      raise exception 'Developers can post progress notes, comments and blockers.' using errcode = '42501';
    end if;
  elsif p_kind not in ('comment', 'review_note', 'blocker', 'progress', 'requirement_change') then
    raise exception 'Use the dedicated action for this kind of update.';
  end if;

  insert into public.project_updates (project_id, author_id, kind, visibility, body)
  values (p_project_id, auth.uid(), p_kind, v_visibility, v_body)
  returning id into v_id;
  update public.projects set last_activity_at = now() where id = p_project_id;

  v_title := case p_kind
    when 'blocker' then 'Blocker reported'
    when 'requirement_change' then 'Requirement change'
    else 'New project update' end;
  if v_visibility = 'everyone' then
    perform private.notify(v_project.sales_agent_id, v_title, v_project.title, v_link);
  end if;
  perform private.notify(v_project.developer_id, v_title, v_project.title, v_link);
  if v_project.manager_id is not null then
    perform private.notify(v_project.manager_id, v_title, v_project.title, v_link);
  elsif p_kind in ('blocker', 'requirement_change') then
    perform private.notify_roles(array['manager']::public.app_role[], v_title, v_project.title, v_link);
  end if;
  return v_id;
end;
$$;

create or replace function public.register_project_asset(
  p_project_id uuid, p_kind public.asset_kind, p_storage_path text, p_original_name text,
  p_mime_type text, p_size_bytes integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_id uuid;
begin
  perform private.require_role(array['founder', 'manager', 'sales']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if private.actor_for(v_project) not in ('sales_owner', 'manager', 'founder') then
    raise exception 'You do not have permission to upload files to this project.' using errcode = '42501';
  end if;
  if v_project.status in ('completed', 'cancelled') then
    raise exception 'Files cannot be added to a closed project.';
  end if;
  if p_storage_path is null or left(p_storage_path, 46) <> 'projects/' || p_project_id::text || '/' then
    raise exception 'Invalid file location.' using errcode = '42501';
  end if;
  if (select count(*) from public.project_assets where project_id = p_project_id) >= 20 then
    raise exception 'A project can have at most 20 files.';
  end if;

  insert into public.project_assets (project_id, client_id, kind, storage_path, original_name, mime_type, size_bytes, uploaded_by)
  values (p_project_id, v_project.client_id, p_kind, p_storage_path, left(p_original_name, 200), p_mime_type, p_size_bytes, auth.uid())
  returning id into v_id;
  perform private.audit('asset.uploaded', 'project', p_project_id,
    jsonb_build_object('asset_id', v_id, 'kind', p_kind, 'mime_type', p_mime_type, 'size_bytes', p_size_bytes));
  return v_id;
end;
$$;

-- Returns the storage path so the server can remove the object.
create or replace function public.remove_project_asset(p_asset_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset public.project_assets;
  v_project public.projects;
  v_actor text;
begin
  perform private.require_role(array['founder', 'manager', 'sales']::public.app_role[]);
  select * into v_asset from public.project_assets where id = p_asset_id;
  if v_asset.id is null then
    raise exception 'File not found.' using errcode = 'P0002';
  end if;
  v_project := private.lock_project(v_asset.project_id);
  v_actor := private.actor_for(v_project);
  if not (v_actor in ('manager', 'founder') or (v_actor = 'sales_owner' and v_project.status = 'draft')) then
    raise exception 'Only managers can remove files after a project is submitted.' using errcode = '42501';
  end if;
  delete from public.project_assets where id = p_asset_id;
  perform private.audit('asset.removed', 'project', v_asset.project_id,
    jsonb_build_object('asset_id', p_asset_id, 'original_name', v_asset.original_name));
  return v_asset.storage_path;
end;
$$;

-- ===========================================================================
-- Payments (staff-facing)
-- ===========================================================================

create or replace function public.request_payment(
  p_project_id uuid, p_kind public.payment_kind, p_amount bigint, p_currency text,
  p_description text, p_notify_customer boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_id uuid;
  v_currency text := upper(coalesce(nullif(trim(p_currency), ''), 'INR'));
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if v_project.status in ('draft', 'cancelled') then
    raise exception 'Payments cannot be requested for a % project.', v_project.status;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then
    raise exception 'Enter an amount greater than zero.';
  end if;
  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be a 3-letter code such as INR.';
  end if;
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'The description must be 500 characters or fewer.';
  end if;

  insert into public.payments (project_id, kind, description, amount, currency, requested_by, notify_customer)
  values (p_project_id, p_kind, trim(coalesce(p_description, '')), p_amount, v_currency, auth.uid(), coalesce(p_notify_customer, false))
  returning id into v_id;

  perform private.notify_roles(array['founder']::public.app_role[], 'Payment request needs approval',
    v_project.title || ': ' || p_kind || ' ' || v_currency || ' ' || to_char(p_amount / 100.0, 'FM999999999990.00'),
    '/payments/' || v_id);
  perform private.audit('payment.requested', 'payment', v_id,
    jsonb_build_object('project_id', p_project_id, 'amount', p_amount, 'currency', v_currency, 'kind', p_kind));
  return v_id;
end;
$$;

create or replace function public.review_payment_request(p_payment_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform private.require_role(array['founder']::public.app_role[]);
  select * into v_payment from public.payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_payment.status <> 'awaiting_approval' then
    raise exception 'This payment request has already been reviewed.';
  end if;
  if not p_approve and v_note is null then
    raise exception 'Give a reason for rejecting the request.';
  end if;

  if p_approve then
    update public.payments set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_payment_id;
  else
    update public.payments set status = 'rejected', rejected_by = auth.uid(), rejected_at = now(),
      rejection_reason = left(v_note, 1000) where id = p_payment_id;
  end if;

  perform private.notify(v_payment.requested_by, case when p_approve then 'Payment request approved' else 'Payment request rejected' end,
    v_payment.reference || coalesce(': ' || v_note, ''), '/payments/' || p_payment_id);
  perform private.audit(case when p_approve then 'payment.approved' else 'payment.rejected' end, 'payment', p_payment_id,
    jsonb_build_object('note', v_note, 'amount', v_payment.amount));
end;
$$;

create or replace function public.cancel_payment_request(p_payment_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  select * into v_payment from public.payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_payment.status not in ('awaiting_approval', 'approved') then
    raise exception 'Only requests without a payment link can be cancelled here.';
  end if;
  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'Give a reason for cancelling.';
  end if;
  update public.payments set status = 'cancelled', last_error = null where id = p_payment_id;
  perform private.audit('payment.cancelled', 'payment', p_payment_id, jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.request_refund(p_payment_id uuid, p_amount bigint, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_id uuid;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  select * into v_payment from public.payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_payment.status not in ('paid', 'partially_refunded') then
    raise exception 'Only paid payments can be refunded.';
  end if;
  if exists (
    select 1 from public.refund_requests
    where payment_id = p_payment_id and status in ('requested', 'approved', 'processing')
  ) then
    raise exception 'There is already an open refund request for this payment.';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > v_payment.amount_paid - v_payment.amount_refunded then
    raise exception 'The refund amount must be more than zero and no more than the refundable balance.';
  end if;
  if char_length(v_reason) not between 5 and 1000 then
    raise exception 'Explain the reason for the refund (at least 5 characters).';
  end if;

  insert into public.refund_requests (payment_id, project_id, amount, reason, requested_by)
  values (p_payment_id, v_payment.project_id, p_amount, v_reason, auth.uid())
  returning id into v_id;
  perform private.notify_roles(array['founder']::public.app_role[], 'Refund request needs approval',
    v_payment.reference || ': ' || left(v_reason, 200), '/refunds');
  perform private.audit('refund.requested', 'refund_request', v_id,
    jsonb_build_object('payment_id', p_payment_id, 'amount', p_amount, 'reason', v_reason));
  return v_id;
end;
$$;

create or replace function public.review_refund_request(p_refund_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refund public.refund_requests;
  v_payment public.payments;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform private.require_role(array['founder']::public.app_role[]);
  select * into v_refund from public.refund_requests where id = p_refund_id for update;
  if v_refund.id is null then
    raise exception 'Refund request not found.' using errcode = 'P0002';
  end if;
  if v_refund.status <> 'requested' then
    raise exception 'This refund request has already been reviewed.';
  end if;
  if not p_approve and v_note is null then
    raise exception 'Give a reason for rejecting the refund.';
  end if;
  select * into v_payment from public.payments where id = v_refund.payment_id for update;
  if p_approve and v_refund.amount > v_payment.amount_paid - v_payment.amount_refunded then
    raise exception 'The refund is larger than the remaining refundable balance.';
  end if;

  update public.refund_requests
    set status = case when p_approve then 'approved'::public.refund_status else 'rejected'::public.refund_status end,
        reviewed_by = auth.uid(), reviewed_at = now(), review_note = left(v_note, 1000)
    where id = p_refund_id;
  perform private.notify(v_refund.requested_by, case when p_approve then 'Refund approved' else 'Refund rejected' end,
    v_refund.reference || coalesce(': ' || v_note, ''), '/payments/' || v_refund.payment_id);
  perform private.audit(case when p_approve then 'refund.approved' else 'refund.rejected' end, 'refund_request', p_refund_id,
    jsonb_build_object('amount', v_refund.amount, 'note', v_note));
end;
$$;

-- ===========================================================================
-- Payment issues
-- ===========================================================================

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
          select 1 from public.projects pr where pr.id = p_project_id and pr.developer_id = p.id))
      )
  );
$$;

create or replace function public.create_payment_issue(
  p_project_id uuid, p_payment_id uuid, p_title text, p_description text,
  p_priority public.priority_level default 'normal', p_assigned_to uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_id uuid;
begin
  perform private.require_role(array['manager', 'founder', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if p_payment_id is not null and not exists (
    select 1 from public.payments where id = p_payment_id and project_id = p_project_id
  ) then
    raise exception 'That payment does not belong to this project.';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 3 and 200 then
    raise exception 'Give the issue a short title (3 to 200 characters).';
  end if;
  if not private.valid_issue_assignee(p_assigned_to, p_project_id) then
    raise exception 'The issue can only be assigned to a manager, founder or the project''s developer.';
  end if;

  insert into public.payment_issues (project_id, payment_id, title, description, priority, assigned_to, created_by, updated_by)
  values (p_project_id, p_payment_id, trim(p_title), left(trim(coalesce(p_description, '')), 5000),
    coalesce(p_priority, 'normal'), p_assigned_to, auth.uid(), auth.uid())
  returning id into v_id;
  perform private.notify(p_assigned_to, 'Payment issue assigned to you', trim(p_title), '/issues/' || v_id);
  perform private.audit('issue.created', 'payment_issue', v_id,
    jsonb_build_object('project_id', p_project_id, 'payment_id', p_payment_id));
  return v_id;
end;
$$;

-- NULL arguments mean "leave unchanged".
create or replace function public.update_payment_issue(
  p_issue_id uuid, p_status public.issue_status default null, p_priority public.priority_level default null,
  p_assigned_to uuid default null, p_resolution_summary text default null, p_clear_assignee boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role;
  v_issue public.payment_issues;
  v_status public.issue_status;
  v_summary text;
  v_assignee uuid;
begin
  v_role := private.require_role(array['manager', 'founder', 'developer']::public.app_role[]);
  select * into v_issue from public.payment_issues where id = p_issue_id for update;
  if v_issue.id is null or not private.can_access_issue(p_issue_id) then
    raise exception 'Issue not found.' using errcode = 'P0002';
  end if;

  v_status := coalesce(p_status, v_issue.status);
  v_summary := coalesce(nullif(trim(coalesce(p_resolution_summary, '')), ''), v_issue.resolution_summary);
  v_assignee := case when p_clear_assignee then null else coalesce(p_assigned_to, v_issue.assigned_to) end;

  if v_role = 'developer' then
    if p_priority is not null or p_assigned_to is not null or p_clear_assignee or p_resolution_summary is not null
       or (p_status is not null and not (p_status = 'investigating' and v_issue.status = 'open')) then
      raise exception 'Developers can add notes, mark an issue as being investigated, or mark the technical part resolved. Managers handle the rest.'
        using errcode = '42501';
    end if;
  end if;
  if v_status in ('resolved', 'closed') and v_summary is null then
    raise exception 'Add a resolution summary before resolving or closing the issue.';
  end if;
  if not private.valid_issue_assignee(v_assignee, v_issue.project_id) then
    raise exception 'The issue can only be assigned to a manager, founder or the project''s developer.';
  end if;

  update public.payment_issues set
    status = v_status,
    priority = coalesce(p_priority, priority),
    assigned_to = v_assignee,
    resolution_summary = v_summary,
    resolved_at = case
      when v_status in ('resolved', 'closed') then coalesce(resolved_at, now())
      else null end,
    updated_by = auth.uid()
  where id = p_issue_id;

  if v_assignee is distinct from v_issue.assigned_to then
    perform private.notify(v_assignee, 'Payment issue assigned to you', v_issue.title, '/issues/' || p_issue_id);
  end if;
  perform private.audit('issue.updated', 'payment_issue', p_issue_id,
    jsonb_build_object('from_status', v_issue.status, 'to_status', v_status, 'assigned_to', v_assignee));
end;
$$;

create or replace function public.add_payment_issue_note(
  p_issue_id uuid, p_body text, p_technical_resolution boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_issue public.payment_issues;
  v_id uuid;
  v_body text := trim(coalesce(p_body, ''));
begin
  perform private.require_role(array['manager', 'founder', 'developer']::public.app_role[]);
  select * into v_issue from public.payment_issues where id = p_issue_id for update;
  if v_issue.id is null or not private.can_access_issue(p_issue_id) then
    raise exception 'Issue not found.' using errcode = 'P0002';
  end if;
  if v_issue.status = 'closed' then
    raise exception 'This issue is closed. Ask a manager to reopen it.';
  end if;
  if char_length(v_body) not between 1 and 5000 then
    raise exception 'Write a note between 1 and 5000 characters.';
  end if;

  insert into public.payment_issue_notes (issue_id, author_id, body, is_technical_resolution)
  values (p_issue_id, auth.uid(), v_body, coalesce(p_technical_resolution, false))
  returning id into v_id;
  update public.payment_issues set
    updated_by = auth.uid(),
    technical_resolved_at = case when p_technical_resolution then now() else technical_resolved_at end,
    technical_resolved_by = case when p_technical_resolution then auth.uid() else technical_resolved_by end
  where id = p_issue_id;

  perform private.notify(v_issue.assigned_to, 'New note on payment issue', v_issue.title, '/issues/' || p_issue_id);
  if v_issue.created_by is distinct from v_issue.assigned_to then
    perform private.notify(v_issue.created_by, 'New note on payment issue', v_issue.title, '/issues/' || p_issue_id);
  end if;
  return v_id;
end;
$$;

-- ===========================================================================
-- Staff administration and settings
-- ===========================================================================

create or replace function public.admin_update_staff(
  p_user_id uuid, p_role public.app_role, p_is_active boolean, p_full_name text, p_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.profiles;
  v_active_projects integer;
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  perform private.require_role(array['founder']::public.app_role[]);
  select * into v_target from public.profiles where id = p_user_id for update;
  if v_target.id is null then
    raise exception 'Staff member not found.' using errcode = 'P0002';
  end if;
  if p_role is null or p_is_active is null then
    raise exception 'Role and status are required.';
  end if;
  if p_user_id = auth.uid() and (p_role <> 'founder' or not p_is_active) then
    raise exception 'You cannot remove your own founder access.';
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

create or replace function public.update_my_profile(p_full_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  if char_length(trim(coalesce(p_full_name, ''))) not between 1 and 120 then
    raise exception 'Enter your name.';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
    raise exception 'Enter a valid phone number.';
  end if;
  update public.profiles set full_name = trim(p_full_name), phone = v_phone where id = auth.uid();
end;
$$;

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
  else
    raise exception 'Unknown setting.';
  end if;

  insert into public.app_settings (key, value, updated_by, updated_at)
  values (p_key, p_value, auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform private.audit('settings.updated', 'app_setting', null, jsonb_build_object('key', p_key, 'value', p_value));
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
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ===========================================================================
-- Service-role-only operations (called by trusted server code that has
-- already authorised the human actor, or by verified provider webhooks)
-- ===========================================================================

create or replace function public.create_staff_profile(
  p_user_id uuid, p_email text, p_full_name text, p_role public.app_role, p_phone text, p_created_by uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'A staff profile already exists for this account.';
  end if;
  insert into public.profiles (id, email, full_name, role, phone, created_by, last_invited_at)
  values (p_user_id, lower(trim(p_email)), trim(p_full_name), p_role, nullif(trim(coalesce(p_phone, '')), ''), p_created_by, now());
  perform private.audit_as(p_created_by, 'staff.invited', 'profile', p_user_id,
    jsonb_build_object('email', lower(trim(p_email)), 'role', p_role));
end;
$$;

create or replace function public.bootstrap_founder(p_user_id uuid, p_email text, p_full_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Serialise concurrent bootstrap attempts.
  lock table public.profiles in share row exclusive mode;
  if exists (select 1 from public.profiles where role = 'founder') then
    raise exception 'A founder account already exists. Invite additional staff from the Team page.';
  end if;
  insert into public.profiles (id, email, full_name, role, last_invited_at)
  values (p_user_id, lower(trim(p_email)), trim(p_full_name), 'founder', now());
  perform private.audit_as(p_user_id, 'staff.founder_bootstrapped', 'profile', p_user_id,
    jsonb_build_object('email', lower(trim(p_email))));
end;
$$;

create or replace function public.mark_staff_invited(p_user_id uuid, p_actor uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set last_invited_at = now() where id = p_user_id;
  select private.audit_as(p_actor, 'staff.access_link_sent', 'profile', p_user_id, '{}'::jsonb);
$$;

create or replace function public.attach_payment_link(
  p_payment_id uuid, p_mode public.payment_mode, p_link_id text, p_link_url text,
  p_expires_at timestamptz, p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_payment.status <> 'approved' or v_payment.razorpay_payment_link_id is not null then
    raise exception 'A payment link can only be created once, after founder approval.';
  end if;
  update public.payments set
    status = 'created', mode = p_mode, razorpay_payment_link_id = p_link_id,
    payment_link_url = p_link_url, link_expires_at = p_expires_at, last_error = null
  where id = p_payment_id;
  perform private.audit_as(p_actor, 'payment.link_created', 'payment', p_payment_id,
    jsonb_build_object('mode', p_mode, 'link_id', p_link_id));
end;
$$;

create or replace function public.record_payment_link_error(p_payment_id uuid, p_error text, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.payments set last_error = left(p_error, 500) where id = p_payment_id;
  perform private.open_system_issue(p_payment_id, 'Payment link could not be created', left(p_error, 1000), 'high');
  perform private.audit_as(p_actor, 'payment.link_failed', 'payment', p_payment_id, jsonb_build_object('error', left(p_error, 500)));
end;
$$;

-- Idempotent application of a verified provider event. Duplicate event ids
-- are ignored; statuses never move backwards; amounts and currency are
-- checked against the stored request before anything is marked paid.
create or replace function public.apply_payment_event(
  p_event_id text, p_event_type text, p_link_id text, p_order_id text, p_provider_payment_id text,
  p_reference text, p_amount bigint, p_currency text, p_refund_id text, p_refund_amount bigint,
  p_occurred_at timestamptz, p_summary jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_payment public.payments;
  v_refund public.refund_requests;
  v_outcome text;
  v_result public.webhook_event_status := 'processed';
  v_paid_states public.payment_status[] := array['paid', 'refund_pending', 'partially_refunded', 'refunded', 'disputed']::public.payment_status[];
begin
  insert into public.payment_webhook_events (provider_event_id, event_type, summary, occurred_at)
  values (p_event_id, p_event_type, coalesce(p_summary, '{}'::jsonb), p_occurred_at)
  on conflict (provider_event_id) do update
    set status = 'received', outcome = null, processed_at = null
    where public.payment_webhook_events.status = 'failed'
  returning id into v_event_id;

  if v_event_id is null then
    return jsonb_build_object('result', 'duplicate');
  end if;

  if p_link_id is not null then
    select * into v_payment from public.payments where razorpay_payment_link_id = p_link_id for update;
  end if;
  if v_payment.id is null and p_order_id is not null then
    select * into v_payment from public.payments where razorpay_order_id = p_order_id for update;
  end if;
  if v_payment.id is null and p_provider_payment_id is not null then
    select * into v_payment from public.payments where razorpay_payment_id = p_provider_payment_id for update;
  end if;
  if v_payment.id is null and p_reference is not null then
    select * into v_payment from public.payments
      where reference = p_reference and razorpay_payment_link_id is not null for update;
  end if;

  if v_payment.id is null then
    update public.payment_webhook_events
      set status = 'ignored', outcome = 'No matching payment record', processed_at = now()
      where id = v_event_id;
    return jsonb_build_object('result', 'ignored', 'outcome', 'No matching payment record');
  end if;

  if p_event_type in ('payment_link.paid', 'payment.captured', 'order.paid') then
    if p_currency is not null and p_currency <> v_payment.currency then
      v_outcome := 'Currency mismatch — not marked paid';
      perform private.open_system_issue(v_payment.id, 'Payment currency mismatch',
        format('%s reported %s but the request is in %s.', p_event_type, p_currency, v_payment.currency), 'urgent');
    elsif p_amount is null or p_amount <> v_payment.amount then
      v_outcome := 'Amount mismatch — not marked paid';
      perform private.open_system_issue(v_payment.id, 'Payment amount mismatch',
        format('%s reported %s subunits; the request is for %s.', p_event_type, coalesce(p_amount::text, 'no amount'), v_payment.amount), 'urgent');
    elsif v_payment.status = any (v_paid_states) then
      v_outcome := 'Already paid — no change';
      update public.payments set
        razorpay_payment_id = coalesce(razorpay_payment_id, p_provider_payment_id),
        razorpay_order_id = coalesce(razorpay_order_id, p_order_id)
      where id = v_payment.id;
    elsif v_payment.status in ('created', 'authorized', 'partially_paid', 'failed', 'expired') then
      update public.payments set
        status = 'paid', amount_paid = v_payment.amount, paid_at = coalesce(paid_at, p_occurred_at, now()),
        razorpay_payment_id = coalesce(razorpay_payment_id, p_provider_payment_id),
        razorpay_order_id = coalesce(razorpay_order_id, p_order_id),
        last_error = null
      where id = v_payment.id;
      v_outcome := 'Marked paid';
      perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'Payment received',
        v_payment.reference || ' has been paid.', '/payments/' || v_payment.id);
      perform private.notify((select sales_agent_id from public.projects where id = v_payment.project_id),
        'Payment received', v_payment.reference || ' has been paid.', '/projects/' || v_payment.project_id);
    else
      v_outcome := 'Payment received for a request in status ' || v_payment.status;
      perform private.open_system_issue(v_payment.id, 'Payment received for an inactive request',
        format('%s arrived while the request was %s.', p_event_type, v_payment.status), 'urgent');
    end if;

  elsif p_event_type = 'payment.authorized' then
    if v_payment.status in ('created', 'failed') then
      update public.payments set status = 'authorized',
        razorpay_payment_id = coalesce(razorpay_payment_id, p_provider_payment_id) where id = v_payment.id;
      v_outcome := 'Marked authorized';
    else
      v_outcome := 'No change (status ' || v_payment.status || ')';
    end if;

  elsif p_event_type = 'payment.failed' then
    if v_payment.status in ('created', 'authorized', 'failed') then
      update public.payments set status = 'failed',
        last_error = left(coalesce(p_summary ->> 'error_description', 'Payment attempt failed'), 500)
        where id = v_payment.id;
      v_outcome := 'Marked failed';
      perform private.open_system_issue(v_payment.id, 'Customer payment attempt failed',
        coalesce(p_summary ->> 'error_description', 'The provider reported a failed payment attempt.'), 'normal');
    else
      v_outcome := 'No change (status ' || v_payment.status || ')';
    end if;

  elsif p_event_type = 'payment_link.partially_paid' then
    if v_payment.status in ('created', 'authorized', 'failed', 'partially_paid') then
      update public.payments set status = 'partially_paid', amount_paid = least(coalesce(p_amount, 0), v_payment.amount)
        where id = v_payment.id;
      v_outcome := 'Marked partially paid';
      perform private.open_system_issue(v_payment.id, 'Partial payment received',
        format('Received %s of %s subunits.', coalesce(p_amount, 0), v_payment.amount), 'normal');
    else
      v_outcome := 'No change (status ' || v_payment.status || ')';
    end if;

  elsif p_event_type = 'payment_link.expired' then
    if v_payment.status in ('created', 'failed') then
      update public.payments set status = 'expired' where id = v_payment.id;
      v_outcome := 'Marked expired';
    else
      v_outcome := 'No change (status ' || v_payment.status || ')';
    end if;

  elsif p_event_type = 'payment_link.cancelled' then
    if v_payment.status in ('created', 'failed', 'approved') then
      update public.payments set status = 'cancelled' where id = v_payment.id;
      v_outcome := 'Marked cancelled';
    else
      v_outcome := 'No change (status ' || v_payment.status || ')';
    end if;

  elsif p_event_type in ('refund.created', 'refund.processed', 'refund.failed') then
    if p_refund_id is not null then
      select * into v_refund from public.refund_requests where razorpay_refund_id = p_refund_id for update;
    end if;
    if v_refund.id is null then
      select * into v_refund from public.refund_requests
        where payment_id = v_payment.id and status in ('approved', 'processing') and razorpay_refund_id is null
          and amount = p_refund_amount
        order by created_at limit 1 for update;
      if v_refund.id is not null and p_refund_id is not null then
        update public.refund_requests set razorpay_refund_id = p_refund_id where id = v_refund.id;
      end if;
    end if;
    if v_refund.id is null then
      if coalesce(p_refund_amount, 0) <= 0 then
        raise exception 'Refund event without an amount';
      end if;
      insert into public.refund_requests (payment_id, project_id, amount, reason, status, razorpay_refund_id, external, submitted_at)
      values (v_payment.id, v_payment.project_id, p_refund_amount,
        'Refund created outside the portal (for example in the Razorpay Dashboard).', 'processing', p_refund_id, true, now())
      returning * into v_refund;
      perform private.open_system_issue(v_payment.id, 'Refund created outside the portal',
        'A refund was reported by the provider that was not requested through the portal. Please review.', 'high');
    end if;

    if p_event_type = 'refund.processed' then
      if v_refund.status <> 'processed' then
        update public.refund_requests set status = 'processed', processed_at = coalesce(p_occurred_at, now()) where id = v_refund.id;
        v_outcome := 'Refund confirmed';
        perform private.notify(v_refund.requested_by, 'Refund completed', v_refund.reference, '/payments/' || v_payment.id);
      else
        v_outcome := 'Refund already confirmed';
      end if;
    elsif p_event_type = 'refund.failed' then
      if v_refund.status not in ('processed', 'failed') then
        update public.refund_requests set status = 'failed',
          failure_reason = 'The provider reported the refund as failed.' where id = v_refund.id;
        v_outcome := 'Refund failed';
        perform private.open_system_issue(v_payment.id, 'Refund failed',
          'Refund ' || v_refund.reference || ' failed at the provider.', 'high');
      else
        v_outcome := 'No change (refund ' || v_refund.status || ')';
      end if;
    else
      if v_refund.status = 'approved' then
        update public.refund_requests set status = 'processing', submitted_at = coalesce(submitted_at, now()) where id = v_refund.id;
      end if;
      v_outcome := 'Refund created at provider';
    end if;
    perform private.recompute_refunds(v_payment.id);

  elsif p_event_type in ('payment.dispute.created', 'payment.dispute.under_review', 'payment.dispute.action_required') then
    if v_payment.status = any (v_paid_states) then
      update public.payments set status = 'disputed' where id = v_payment.id;
      v_outcome := 'Marked disputed';
      perform private.open_system_issue(v_payment.id, 'Payment disputed by customer',
        'The customer raised a dispute (' || p_event_type || '). Respond in the Razorpay Dashboard.', 'urgent');
    else
      v_outcome := 'No change (status ' || v_payment.status || ')';
    end if;

  elsif p_event_type in ('payment.dispute.won', 'payment.dispute.closed') then
    if v_payment.status = 'disputed' then
      update public.payments set status = 'paid' where id = v_payment.id;
      perform private.recompute_refunds(v_payment.id);
      v_outcome := 'Dispute closed';
    else
      v_outcome := 'No change (status ' || v_payment.status || ')';
    end if;

  elsif p_event_type = 'payment.dispute.lost' then
    v_outcome := 'Dispute lost';
    perform private.open_system_issue(v_payment.id, 'Dispute lost',
      'The provider reported that the dispute was lost.', 'high');

  else
    v_result := 'ignored';
    v_outcome := 'Event type not handled';
  end if;

  update public.payments set last_event_at = now() where id = v_payment.id;
  update public.payment_webhook_events
    set status = v_result, outcome = v_outcome, payment_id = v_payment.id, processed_at = now()
    where id = v_event_id;
  perform private.audit_as(null, 'payment.event_applied', 'payment', v_payment.id,
    jsonb_build_object('event_type', p_event_type, 'event_id', p_event_id, 'outcome', v_outcome));
  return jsonb_build_object('result', v_result, 'outcome', v_outcome, 'payment_id', v_payment.id);
end;
$$;

-- Record a processing failure so it is visible to the founder. The same
-- event id can be retried later (apply_payment_event re-processes 'failed').
create or replace function public.record_webhook_failure(p_event_id text, p_event_type text, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.payment_webhook_events (provider_event_id, event_type, status, outcome, processed_at)
  values (p_event_id, left(p_event_type, 100), 'failed', left(p_error, 500), now())
  on conflict (provider_event_id) do update
    set status = 'failed', outcome = left(p_error, 500), processed_at = now()
    where public.payment_webhook_events.status <> 'processed';
$$;

create or replace function public.begin_refund_processing(p_refund_id uuid, p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refund public.refund_requests;
  v_payment public.payments;
begin
  select * into v_refund from public.refund_requests where id = p_refund_id for update;
  if v_refund.id is null then
    raise exception 'Refund request not found.' using errcode = 'P0002';
  end if;
  if v_refund.status <> 'approved' then
    raise exception 'Only approved refunds that have not been submitted yet can be sent to the provider.';
  end if;
  select * into v_payment from public.payments where id = v_refund.payment_id for update;
  if v_payment.razorpay_payment_id is null then
    raise exception 'The provider payment id is unknown, so the refund cannot be submitted.';
  end if;
  if v_refund.amount > v_payment.amount_paid - v_payment.amount_refunded then
    raise exception 'The refund is larger than the remaining refundable balance.';
  end if;

  update public.refund_requests set status = 'processing', submitted_at = now() where id = p_refund_id;
  perform private.recompute_refunds(v_payment.id);
  perform private.audit_as(p_actor, 'refund.submitted', 'refund_request', p_refund_id,
    jsonb_build_object('amount', v_refund.amount));
  return jsonb_build_object(
    'refund_id', v_refund.id, 'reference', v_refund.reference, 'amount', v_refund.amount,
    'currency', v_payment.currency, 'mode', v_payment.mode, 'payment_id', v_payment.id,
    'razorpay_payment_id', v_payment.razorpay_payment_id
  );
end;
$$;

create or replace function public.record_refund_submission(p_refund_id uuid, p_razorpay_refund_id text, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.refund_requests
    set razorpay_refund_id = coalesce(razorpay_refund_id, p_razorpay_refund_id)
    where id = p_refund_id;
  perform private.audit_as(p_actor, 'refund.provider_accepted', 'refund_request', p_refund_id,
    jsonb_build_object('razorpay_refund_id', p_razorpay_refund_id));
end;
$$;

create or replace function public.record_refund_failure(p_refund_id uuid, p_reason text, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refund public.refund_requests;
begin
  select * into v_refund from public.refund_requests where id = p_refund_id for update;
  if v_refund.id is null or v_refund.status <> 'processing' then
    return;
  end if;
  update public.refund_requests set status = 'failed', failure_reason = left(p_reason, 500) where id = p_refund_id;
  perform private.recompute_refunds(v_refund.payment_id);
  perform private.open_system_issue(v_refund.payment_id, 'Refund failed', 'Refund ' || v_refund.reference || ': ' || left(p_reason, 500), 'high');
  perform private.audit_as(p_actor, 'refund.failed', 'refund_request', p_refund_id, jsonb_build_object('reason', left(p_reason, 500)));
end;
$$;

-- ===========================================================================
-- Maintenance (service role only)
-- ===========================================================================

create or replace function public.run_cleanup(
  p_dry_run boolean, p_draft_retention_days integer, p_notification_retention_days integer, p_triggered_by text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run_id uuid;
  v_drafts jsonb;
  v_ids uuid[];
  v_clients uuid[];
  v_paths text[];
  v_notifications integer;
begin
  if p_draft_retention_days is null or p_draft_retention_days < 14 then
    raise exception 'Draft retention must be at least 14 days.';
  end if;
  if p_notification_retention_days is null or p_notification_retention_days < 30 then
    raise exception 'Notification retention must be at least 30 days.';
  end if;

  insert into public.maintenance_runs (kind, dry_run, triggered_by)
  values ('cleanup', p_dry_run, left(coalesce(p_triggered_by, 'unknown'), 100))
  returning id into v_run_id;

  -- Only abandoned DRAFTS with no financial or issue history are eligible.
  select coalesce(array_agg(p.id), '{}'), coalesce(array_agg(distinct p.client_id), '{}'),
         coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'reference', p.reference, 'title', p.title, 'updated_at', p.updated_at)), '[]'::jsonb)
    into v_ids, v_clients, v_drafts
  from public.projects p
  where p.status = 'draft'
    and p.updated_at < now() - make_interval(days => p_draft_retention_days)
    and p.submitted_at is null
    and not exists (select 1 from public.payments pay where pay.project_id = p.id)
    and not exists (select 1 from public.payment_issues i where i.project_id = p.id)
    and not exists (select 1 from public.refund_requests r where r.project_id = p.id);

  select coalesce(array_agg(a.storage_path), '{}') into v_paths
  from public.project_assets a where a.project_id = any (v_ids);

  select count(*) into v_notifications from public.notifications
  where read_at is not null and created_at < now() - make_interval(days => p_notification_retention_days);

  if not p_dry_run then
    delete from public.projects where id = any (v_ids) and status = 'draft';
    delete from public.clients c
      where c.id = any (v_clients) and not exists (select 1 from public.projects p where p.client_id = c.id);
    delete from public.notifications
      where read_at is not null and created_at < now() - make_interval(days => p_notification_retention_days);
    perform private.audit_as(null, 'maintenance.cleanup', 'maintenance_run', v_run_id,
      jsonb_build_object('drafts_deleted', cardinality(v_ids), 'notifications_deleted', v_notifications));
  end if;

  update public.maintenance_runs set summary = jsonb_build_object(
    'drafts', cardinality(v_ids), 'asset_objects', cardinality(v_paths), 'notifications', v_notifications
  ) where id = v_run_id;

  return jsonb_build_object(
    'run_id', v_run_id, 'dry_run', p_dry_run, 'drafts', v_drafts,
    'asset_paths', to_jsonb(v_paths), 'notifications', v_notifications
  );
end;
$$;

create or replace function public.known_asset_paths(p_paths text[])
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select storage_path from public.project_assets where storage_path = any (p_paths);
$$;

create or replace function public.finish_maintenance_run(p_run_id uuid, p_status text, p_summary jsonb, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.maintenance_runs set
    status = p_status, summary = summary || coalesce(p_summary, '{}'::jsonb),
    error = left(p_error, 2000), finished_at = now()
  where id = p_run_id;
$$;

-- ===========================================================================
-- Function privileges
-- ===========================================================================
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

-- Helpers referenced by RLS policies must be callable by signed-in users.
grant execute on function
  private.current_app_role(),
  private.is_manager_or_founder(),
  private.is_founder(),
  private.can_access_project(uuid),
  private.can_access_client(uuid),
  private.can_access_issue(uuid),
  private.can_access_asset_path(text)
to authenticated;

-- User-facing operations (each checks role and ownership internally).
grant execute on function
  public.save_project_draft(uuid, jsonb, jsonb, jsonb),
  public.submit_project(uuid),
  public.transition_project(uuid, public.project_status, text),
  public.assign_project(uuid, uuid, text),
  public.update_project_plan(uuid, public.priority_level, date, text),
  public.update_project_requirements(uuid, jsonb, jsonb, jsonb, text),
  public.set_project_links(uuid, text, text),
  public.set_project_progress(uuid, integer, text),
  public.add_project_update(uuid, public.update_kind, text, public.update_visibility),
  public.register_project_asset(uuid, public.asset_kind, text, text, text, integer),
  public.remove_project_asset(uuid),
  public.request_payment(uuid, public.payment_kind, bigint, text, text, boolean),
  public.review_payment_request(uuid, boolean, text),
  public.cancel_payment_request(uuid, text),
  public.request_refund(uuid, bigint, text),
  public.review_refund_request(uuid, boolean, text),
  public.create_payment_issue(uuid, uuid, text, text, public.priority_level, uuid),
  public.update_payment_issue(uuid, public.issue_status, public.priority_level, uuid, text, boolean),
  public.add_payment_issue_note(uuid, text, boolean),
  public.admin_update_staff(uuid, public.app_role, boolean, text, text),
  public.update_my_profile(text, text),
  public.update_app_setting(text, jsonb),
  public.mark_all_notifications_read()
to authenticated;

grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
