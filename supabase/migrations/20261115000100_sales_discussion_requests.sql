-- Record Sales callback requests distinctly from website project leads.
-- Referrer attribution remains the immutable source for any later project.

alter table public.leads
  add column request_type text not null default 'project';

alter table public.leads
  add constraint leads_request_type_check
  check (request_type in ('project', 'discussion'));

create or replace function private.protect_lead_attribution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.source is distinct from old.source
     or new.referred_by is distinct from old.referred_by
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or new.reference is distinct from old.reference
     or new.request_type is distinct from old.request_type then
    raise exception 'How an enquiry arrived, who referred it, and its request type cannot be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.create_lead(p_lead jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_role(array['founder', 'manager', 'sales']::public.app_role[])::text;
  v_owner uuid := auth.uid();
  v_follow_up date := nullif(p_lead ->> 'follow_up_on', '')::date;
  v_request_type text := coalesce(nullif(p_lead ->> 'request_type', ''), 'project');
  v_id uuid;
  v_name text := trim(coalesce(p_lead ->> 'name', ''));
  v_phone text := trim(coalesce(p_lead ->> 'phone', ''));
begin
  if v_role in ('founder', 'manager') and nullif(p_lead ->> 'owner_id', '') is not null then
    v_owner := (p_lead ->> 'owner_id')::uuid;
    if not exists (select 1 from public.profiles where id = v_owner and is_active and role::text in ('sales', 'manager', 'founder')) then
      raise exception 'Enquiries can be owned only by active sales agents, managers or founders.';
    end if;
  end if;
  if v_request_type not in ('project', 'discussion') then
    raise exception 'Choose a valid client request type.';
  end if;
  perform private.check_follow_up_date(v_follow_up);
  if coalesce(p_lead ->> 'service', '') not in ('website', 'ecommerce', 'custom_software', 'redesign', 'maintenance', 'other') then
    raise exception 'Choose the service the customer needs.';
  end if;

  insert into public.leads (name, phone, email, business_name, category, city, service, message, source,
                            referred_by, created_by, assigned_to, follow_up_on, request_type)
  values (
    v_name, v_phone,
    lower(trim(coalesce(p_lead ->> 'email', ''))), trim(coalesce(p_lead ->> 'business_name', '')),
    nullif(p_lead ->> 'category', '')::public.business_category, trim(coalesce(p_lead ->> 'city', '')),
    p_lead ->> 'service', trim(coalesce(p_lead ->> 'message', '')), 'staff_entry',
    case when v_role = 'sales' then auth.uid() end, auth.uid(), v_owner, v_follow_up, v_request_type
  )
  returning id into v_id;

  if v_request_type = 'discussion' then
    perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'Client wants to discuss',
      v_name || ' · ' || v_phone, '/leads/' || v_id);
  else
    perform private.notify(v_owner, 'Enquiry assigned to you', v_name, '/leads/' || v_id);
  end if;
  perform private.audit('lead.created', 'lead', v_id,
    jsonb_build_object('source', 'staff_entry', 'owner', v_owner, 'request_type', v_request_type));
  return v_id;
end;
$$;

create or replace function public.convert_lead_to_project(p_lead_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_client_id uuid;
  v_project_id uuid;
  v_owner uuid;
  v_role text := private.require_role(array['founder', 'manager', 'sales']::public.app_role[])::text;
begin
  v_lead := private.lock_lead_for_work(p_lead_id);
  if v_lead.request_type = 'discussion' and v_role not in ('founder', 'manager') then
    raise exception 'A manager or founder must handle the requested discussion before starting a project.' using errcode = '42501';
  end if;
  if v_lead.project_id is not null then
    return v_lead.project_id;
  end if;

  v_client_id := private.write_client(null, jsonb_build_object(
    'contact_name', v_lead.name, 'phone', v_lead.phone, 'email', v_lead.email,
    'business_name', coalesce(nullif(v_lead.business_name, ''), v_lead.name),
    'category', coalesce(v_lead.category::text, 'other'), 'city', v_lead.city
  ), auth.uid());

  -- The original referring agent owns the project and earns commission,
  -- even when a manager or founder converts the callback request.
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
    case when v_lead.referred_by is null then 'direct' when v_lead.source = 'staff_entry' then 'agent' else 'agent_referral' end,
    v_lead.referred_by,
    case when v_lead.referred_by is null then null else private.setting_percent('agent_commission_percent') end,
    case when v_lead.referred_by is null then private.setting_percent('direct_discount_percent') else null end,
    v_lead.id
  )
  returning id into v_project_id;

  insert into public.project_status_history (project_id, from_status, to_status, changed_by, note)
  values (v_project_id, null, 'draft', auth.uid(), 'Created from website enquiry ' || v_lead.reference);
  update public.leads set
    status = 'won', project_id = v_project_id, follow_up_on = null, lost_reason = '',
    status_changed_at = case when status = 'won' then status_changed_at else now() end
  where id = p_lead_id;
  perform private.add_lead_activity(p_lead_id, 'converted', 'Converted to a project request', v_lead.status, 'won');
  perform private.audit('lead.converted', 'lead', p_lead_id,
    jsonb_build_object('project_id', v_project_id, 'referral_agent_id', v_lead.referred_by));
  return v_project_id;
end;
$$;
