-- Website template selection, extra business categories and optional address fields.
-- Forward-only and safe for existing rows: every new column is nullable or has a
-- default, and existing projects keep design_mode = NULL ("no template recorded").

-- ---------------------------------------------------------------------------
-- 1. New business categories (kept before 'other')
-- ---------------------------------------------------------------------------
alter type public.business_category add value if not exists 'salon_spa' before 'other';
alter type public.business_category add value if not exists 'coaching_education' before 'other';
alter type public.business_category add value if not exists 'hotel_travel' before 'other';
alter type public.business_category add value if not exists 'retail_shop' before 'other';
alter type public.business_category add value if not exists 'home_services' before 'other';

-- ---------------------------------------------------------------------------
-- 2. Optional Indian address details for clients (used for Maps links)
-- ---------------------------------------------------------------------------
alter table public.clients
  add column state text not null default '' check (char_length(state) <= 60),
  add column pincode text not null default '' check (pincode = '' or pincode ~ '^[1-9][0-9]{5}$'),
  add column address text not null default '' check (char_length(address) <= 300);

-- ---------------------------------------------------------------------------
-- 3. Chosen design template. The catalog lives in application code; the
--    project keeps the id, version and a snapshot so later catalog edits never
--    silently change what was agreed with the client.
-- ---------------------------------------------------------------------------
alter table public.projects
  add column design_mode text check (design_mode in ('template', 'custom')),
  add column template_id text check (template_id is null or template_id ~ '^[a-z0-9-]{3,80}$'),
  add column template_version integer check (template_version is null or template_version between 1 and 1000),
  add column template_snapshot jsonb check (
    template_snapshot is null
    or (jsonb_typeof(template_snapshot) = 'object' and pg_column_size(template_snapshot) <= 16384)
  ),
  add constraint projects_design_consistent check (
    (design_mode is null and template_id is null and template_version is null and template_snapshot is null)
    or (design_mode = 'custom' and template_id is null and template_version is null and template_snapshot is null)
    or (
      design_mode = 'template' and template_id is not null and template_version is not null
      and template_snapshot is not null and template_snapshot ->> 'id' = template_id
    )
  );

create index projects_template_idx on public.projects (template_id) where template_id is not null;

-- ---------------------------------------------------------------------------
-- 4. Updated write helpers (same signatures; privileges are preserved)
-- ---------------------------------------------------------------------------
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
  v_state text := trim(coalesce(p_client ->> 'state', ''));
  v_pincode text := trim(coalesce(p_client ->> 'pincode', ''));
  v_address text := trim(coalesce(p_client ->> 'address', ''));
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
  if v_pincode <> '' and v_pincode !~ '^[1-9][0-9]{5}$' then
    raise exception 'Enter a valid 6-digit PIN code.';
  end if;
  if char_length(v_state) > 60 or char_length(v_address) > 300 then
    raise exception 'The address details are too long.';
  end if;

  if v_id is null then
    insert into public.clients (contact_name, business_name, phone, email, category, city, reference_url, state, pincode, address, created_by)
    values (
      left(trim(coalesce(p_client ->> 'contact_name', '')), 120), left(v_business, 160), v_phone, v_email,
      v_category::public.business_category, left(trim(coalesce(p_client ->> 'city', '')), 120), v_ref,
      v_state, v_pincode, v_address, p_created_by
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
      reference_url = v_ref,
      state = v_state,
      pincode = v_pincode,
      address = v_address
    where id = v_id;
  end if;
  return v_id;
end;
$$;

create or replace function private.write_project_fields(p_project_id uuid, p_project jsonb, p_business_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_urls text[] := private.jsonb_text_array(p_project -> 'reference_urls');
  v_budget bigint := (p_project ->> 'budget_estimate')::bigint;
  v_mode text := nullif(p_project ->> 'design_mode', '');
  v_template_id text := nullif(p_project ->> 'template_id', '');
  v_keep boolean := coalesce((p_project ->> 'template_keep')::boolean, false);
  v_version integer;
  v_snapshot jsonb := case when jsonb_typeof(p_project -> 'template_snapshot') = 'object' then p_project -> 'template_snapshot' end;
  v_existing public.projects;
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

  -- Design choice ------------------------------------------------------------
  if v_mode is null or v_mode = 'custom' then
    v_template_id := null;
    v_version := null;
    v_snapshot := null;
  elsif v_mode = 'template' then
    if v_template_id is null or v_template_id !~ '^[a-z0-9-]{3,80}$' then
      raise exception 'Choose a valid design template.';
    end if;
    if v_keep then
      -- Keep the snapshot agreed earlier; only allowed for the same template.
      select * into v_existing from public.projects where id = p_project_id;
      if v_existing.template_id is distinct from v_template_id or v_existing.template_snapshot is null then
        raise exception 'The design template selection is not valid. Choose the template again.';
      end if;
      v_version := v_existing.template_version;
      v_snapshot := v_existing.template_snapshot;
    else
      v_version := (p_project ->> 'template_version')::integer;
      if v_version is null or v_version < 1 or v_version > 1000 then
        raise exception 'The design template version is not valid.';
      end if;
      if v_snapshot is null
        or v_snapshot ->> 'id' is distinct from v_template_id
        or (v_snapshot ->> 'version') is distinct from v_version::text
        or pg_column_size(v_snapshot) > 16384 then
        raise exception 'The design template details are not valid.';
      end if;
    end if;
  else
    raise exception 'Choose a design template or custom design.';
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
    design_mode = v_mode,
    template_id = v_template_id,
    template_version = v_version,
    template_snapshot = v_snapshot,
    last_activity_at = now()
  where id = p_project_id;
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
      'email', c.email, 'category', c.category, 'city', c.city, 'reference_url', c.reference_url,
      'state', c.state, 'pincode', c.pincode, 'address', c.address
    ),
    'design', jsonb_build_object(
      'mode', p.design_mode,
      'template_id', p.template_id,
      'template_version', p.template_version,
      'template_name', p.template_snapshot ->> 'name'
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

-- Submission now also requires a design choice (template or custom design).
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
  if v_project.design_mode is null then
    raise exception 'Choose a design template or "Custom design" before submitting.';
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
  perform private.audit('project.submitted', 'project', p_project_id,
    jsonb_build_object('reference', v_project.reference, 'design_mode', v_project.design_mode, 'template_id', v_project.template_id));
end;
$$;

-- Corrections now announce design-template changes explicitly in the history.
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
  v_design_note text;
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

  if v_before -> 'design' is distinct from v_after -> 'design' then
    v_design_note := 'Design changed from '
      || coalesce(v_before #>> '{design,template_name}', case v_before #>> '{design,mode}' when 'custom' then 'custom design' else 'not chosen' end)
      || ' to '
      || coalesce(v_after #>> '{design,template_name}', case v_after #>> '{design,mode}' when 'custom' then 'custom design' else 'not chosen' end)
      || '.';
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'requirement_change', 'everyone', v_design_note);
  end if;

  perform private.notify(v_project.developer_id, 'Requirements corrected', v_project.title || ': ' || v_reason, '/projects/' || p_project_id);
  perform private.notify(v_project.sales_agent_id, 'Requirements corrected', v_project.title || ': ' || v_reason, '/projects/' || p_project_id);
  perform private.audit('project.requirements_corrected', 'project', p_project_id, jsonb_build_object(
    'reason', v_reason,
    'design_before', v_before -> 'design',
    'design_after', v_after -> 'design'
  ));
end;
$$;
