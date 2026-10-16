-- ZEP: public enquiries (leads), sales-agent referral links, and private
-- commission / direct-discount attribution on projects.
--
-- Business rule (internal only — never shown on public pages):
--   * A project filed by a sales agent, or an enquiry that arrived through an
--     agent's referral link, earns that agent a commission.
--   * A customer who comes to ZEP directly (public website, walk-in handled by
--     a manager/founder) is eligible for the direct-customer discount.
-- Percentages are founder settings. Clients never see these fields (they read
-- projects only through the curated client functions).

-- ---------------------------------------------------------------------------
-- Settings: commission and discount percentages
-- ---------------------------------------------------------------------------
alter table public.app_settings drop constraint if exists app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check check (key in (
  'agency_name', 'default_deadline_days', 'default_currency', 'default_priority',
  'agent_commission_percent', 'direct_discount_percent'
));
insert into public.app_settings (key, value) values
  ('agent_commission_percent', '10'::jsonb),
  ('direct_discount_percent', '10'::jsonb)
on conflict (key) do nothing;

-- Commission and discount rates are internal: client accounts may read only
-- the non-sensitive settings.
drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings for select to authenticated
  using (private.is_staff() or (private.current_app_role() is not null and key in ('agency_name', 'default_currency')));

create or replace function private.setting_percent(p_key text)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select least(greatest((value #>> '{}')::numeric, 0), 50) from public.app_settings where key = p_key), 0);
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
  elsif p_key in ('agent_commission_percent', 'direct_discount_percent') then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 0 and 50 then
      raise exception 'Percentages must be between 0 and 50.';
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

-- ---------------------------------------------------------------------------
-- Referral codes for sales agents
-- ---------------------------------------------------------------------------
alter table public.profiles add column referral_code text unique check (referral_code is null or referral_code ~ '^[A-Z0-9]{8}$');

create or replace function private.assign_referral_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role::text in ('sales', 'manager', 'founder') and new.referral_code is null then
    new.referral_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  end if;
  return new;
end;
$$;
create trigger profiles_referral_code before insert or update of role on public.profiles
  for each row execute function private.assign_referral_code();

update public.profiles set referral_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
where referral_code is null and role::text in ('sales', 'manager', 'founder');

-- ---------------------------------------------------------------------------
-- Leads (public enquiries)
-- ---------------------------------------------------------------------------
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('LEAD'),
  name text not null check (char_length(trim(name)) between 1 and 120),
  phone text not null check (phone ~ '^\+?[0-9][0-9 ()-]{6,19}$'),
  email text not null default '' check (email = '' or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  business_name text not null default '' check (char_length(business_name) <= 160),
  category public.business_category,
  city text not null default '' check (char_length(city) <= 120),
  service text not null check (service in ('website', 'ecommerce', 'custom_software', 'redesign', 'maintenance', 'other')),
  template_id text check (template_id is null or template_id ~ '^[a-z0-9-]{3,80}$'),
  message text not null default '' check (char_length(message) <= 2000),
  source text not null check (source in ('direct', 'agent_link')),
  referred_by uuid references public.profiles (id),
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'converted', 'lost')),
  assigned_to uuid references public.profiles (id),
  project_id uuid references public.projects (id),
  internal_note text not null default '' check (char_length(internal_note) <= 2000),
  ip_hash text check (ip_hash is null or char_length(ip_hash) = 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_status_idx on public.leads (status, created_at desc);
create index leads_referred_idx on public.leads (referred_by);
create index leads_phone_recent_idx on public.leads (phone, created_at desc);
create trigger leads_touch before update on public.leads
  for each row execute function private.touch_updated_at();

revoke all on public.leads from anon, authenticated;
grant select on public.leads to authenticated;
grant all on public.leads to service_role;
alter table public.leads enable row level security;
create policy leads_select on public.leads for select to authenticated
  using (
    private.is_manager_or_founder()
    or (private.current_app_role()::text = 'sales' and (referred_by = auth.uid() or assigned_to = auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- Project attribution (internal)
-- ---------------------------------------------------------------------------
alter table public.projects
  add column acquisition text check (acquisition in ('agent', 'direct', 'agent_referral')),
  add column referral_agent_id uuid references public.profiles (id),
  add column commission_percent numeric(5, 2) check (commission_percent is null or commission_percent between 0 and 50),
  add column discount_percent numeric(5, 2) check (discount_percent is null or discount_percent between 0 and 50),
  add column lead_id uuid references public.leads (id);
create index projects_referral_agent_idx on public.projects (referral_agent_id) where referral_agent_id is not null;

-- Default attribution for new projects: filed by a sales agent -> agent
-- commission; created by a manager/founder -> direct customer discount.
create or replace function private.default_project_attribution()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.acquisition is null then
    if private.current_app_role()::text = 'sales' then
      new.acquisition := 'agent';
      new.referral_agent_id := new.sales_agent_id;
      new.commission_percent := private.setting_percent('agent_commission_percent');
    else
      new.acquisition := 'direct';
      new.discount_percent := private.setting_percent('direct_discount_percent');
    end if;
  end if;
  return new;
end;
$$;
create trigger projects_default_attribution before insert on public.projects
  for each row execute function private.default_project_attribution();

-- Existing projects: treat as filed by their sales agent.
update public.projects set acquisition = 'agent', referral_agent_id = sales_agent_id,
  commission_percent = private.setting_percent('agent_commission_percent')
where acquisition is null;

-- Founder/manager correction of attribution (audited).
create or replace function public.set_project_acquisition(p_project_id uuid, p_acquisition text, p_agent_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if p_acquisition not in ('agent', 'direct', 'agent_referral') then
    raise exception 'Choose how this customer came to us.';
  end if;
  if p_acquisition <> 'direct' and not exists (
    select 1 from public.profiles where id = p_agent_id and role::text in ('sales', 'manager', 'founder')
  ) then
    raise exception 'Choose the agent who should receive the commission.';
  end if;
  update public.projects set
    acquisition = p_acquisition,
    referral_agent_id = case when p_acquisition = 'direct' then null else p_agent_id end,
    commission_percent = case when p_acquisition = 'direct' then null else private.setting_percent('agent_commission_percent') end,
    discount_percent = case when p_acquisition = 'direct' then private.setting_percent('direct_discount_percent') else null end
  where id = p_project_id;
  perform private.audit('project.attribution_changed', 'project', p_project_id, jsonb_build_object(
    'from', v_project.acquisition, 'to', p_acquisition, 'agent_id', p_agent_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Lead functions
-- ---------------------------------------------------------------------------

-- Service role only: called by the public enquiry form after validation.
create or replace function public.submit_public_lead(
  p_name text, p_phone text, p_email text, p_business_name text, p_category text, p_city text,
  p_service text, p_template_id text, p_message text, p_referral_code text, p_ip_hash text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agent uuid;
  v_lead public.leads;
begin
  -- Simple abuse protection: limit repeated submissions.
  if (select count(*) from public.leads where phone = trim(p_phone) and created_at > now() - interval '24 hours') >= 3
     or (p_ip_hash is not null and (select count(*) from public.leads where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 5) then
    raise exception 'We already received your request. Our team will contact you soon.';
  end if;

  if p_referral_code ~ '^[A-Z0-9]{8}$' then
    select id into v_agent from public.profiles
    where referral_code = p_referral_code and is_active and role::text in ('sales', 'manager', 'founder');
  end if;

  insert into public.leads (name, phone, email, business_name, category, city, service, template_id, message, source, referred_by, assigned_to, ip_hash)
  values (
    trim(p_name), trim(p_phone), lower(trim(coalesce(p_email, ''))), trim(coalesce(p_business_name, '')),
    nullif(p_category, '')::public.business_category, trim(coalesce(p_city, '')), p_service,
    nullif(p_template_id, ''), trim(coalesce(p_message, '')),
    case when v_agent is null then 'direct' else 'agent_link' end, v_agent, v_agent, p_ip_hash
  )
  returning * into v_lead;

  insert into public.notifications (user_id, title, body, link)
  select p.id, 'New website enquiry', v_lead.name || coalesce(' · ' || nullif(v_lead.business_name, ''), ''), '/leads/' || v_lead.id
  from public.profiles p
  where p.is_active and (p.role::text in ('founder', 'manager') or p.id = v_agent);

  perform private.audit_as(null, 'lead.created', 'lead', v_lead.id, jsonb_build_object('source', v_lead.source));
  return v_lead.reference;
end;
$$;

create or replace function public.update_lead(p_lead_id uuid, p_status text default null, p_assigned_to uuid default null, p_internal_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_role text := private.current_app_role()::text;
begin
  perform private.require_role(array['founder', 'manager', 'sales']::public.app_role[]);
  select * into v_lead from public.leads where id = p_lead_id for update;
  if v_lead.id is null or not (v_role in ('founder', 'manager') or v_lead.referred_by = auth.uid() or v_lead.assigned_to = auth.uid()) then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if p_status is not null and p_status not in ('new', 'contacted', 'qualified', 'lost') then
    raise exception 'Use “Convert to project” to convert an enquiry.';
  end if;
  if p_assigned_to is not null and (v_role = 'sales' or not exists (
    select 1 from public.profiles where id = p_assigned_to and is_active and role::text in ('sales', 'manager', 'founder')
  )) then
    raise exception 'Only managers can assign enquiries, and only to sales, managers or founders.';
  end if;
  update public.leads set
    status = coalesce(p_status, status),
    assigned_to = coalesce(p_assigned_to, assigned_to),
    internal_note = coalesce(left(trim(p_internal_note), 2000), internal_note)
  where id = p_lead_id;
  perform private.audit('lead.updated', 'lead', p_lead_id, jsonb_build_object('status', coalesce(p_status, v_lead.status)));
end;
$$;

-- Creates a draft project from an enquiry, keeping the attribution.
create or replace function public.convert_lead_to_project(p_lead_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_role text := private.current_app_role()::text;
  v_client_id uuid;
  v_project_id uuid;
  v_owner uuid;
begin
  perform private.require_role(array['founder', 'manager', 'sales']::public.app_role[]);
  select * into v_lead from public.leads where id = p_lead_id for update;
  if v_lead.id is null or not (v_role in ('founder', 'manager') or v_lead.referred_by = auth.uid() or v_lead.assigned_to = auth.uid()) then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if v_lead.project_id is not null then
    return v_lead.project_id;
  end if;

  v_client_id := private.write_client(null, jsonb_build_object(
    'contact_name', v_lead.name, 'phone', v_lead.phone, 'email', v_lead.email,
    'business_name', coalesce(nullif(v_lead.business_name, ''), v_lead.name),
    'category', coalesce(v_lead.category::text, 'other'), 'city', v_lead.city
  ), auth.uid());

  -- The referring agent owns the request (and earns commission); otherwise the person converting it.
  v_owner := coalesce(v_lead.referred_by, auth.uid());
  insert into public.projects (client_id, title, requirements, sales_agent_id, acquisition, referral_agent_id,
                               commission_percent, discount_percent, lead_id)
  values (
    v_client_id,
    left(coalesce(nullif(v_lead.business_name, ''), v_lead.name) || ' website', 200),
    left(trim(
      'Website enquiry ' || v_lead.reference || ' (' || replace(v_lead.service, '_', ' ') || ').' ||
      case when v_lead.template_id is not null then E'\nDesign the customer liked: ' || v_lead.template_id else '' end ||
      case when v_lead.message <> '' then E'\n\n' || v_lead.message else '' end), 5000),
    v_owner,
    case when v_lead.referred_by is null then 'direct' else 'agent_referral' end,
    v_lead.referred_by,
    case when v_lead.referred_by is null then null else private.setting_percent('agent_commission_percent') end,
    case when v_lead.referred_by is null then private.setting_percent('direct_discount_percent') else null end,
    v_lead.id
  )
  returning id into v_project_id;

  insert into public.project_status_history (project_id, from_status, to_status, changed_by, note)
  values (v_project_id, null, 'draft', auth.uid(), 'Created from website enquiry ' || v_lead.reference);
  update public.leads set status = 'converted', project_id = v_project_id where id = p_lead_id;
  perform private.audit('lead.converted', 'lead', p_lead_id, jsonb_build_object('project_id', v_project_id));
  return v_project_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.setting_percent(text), private.assign_referral_code(), private.default_project_attribution(),
  public.set_project_acquisition(uuid, text, uuid),
  public.submit_public_lead(text, text, text, text, text, text, text, text, text, text, text),
  public.update_lead(uuid, text, uuid, text),
  public.convert_lead_to_project(uuid)
from public, anon, authenticated;

grant execute on function
  public.set_project_acquisition(uuid, text, uuid),
  public.update_lead(uuid, text, uuid, text),
  public.convert_lead_to_project(uuid)
to authenticated;

grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
