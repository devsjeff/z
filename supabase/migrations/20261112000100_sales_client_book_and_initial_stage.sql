-- Let Sales save a prospect directly in the three plain-language stages used
-- by the client book. The value is allow-listed here and remains separate from
-- payment state, project status, and referral ownership.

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
  v_template_id text := nullif(trim(coalesce(p_lead ->> 'template_id', '')), '');
  v_status text := coalesce(nullif(p_lead ->> 'status', ''), 'new');
  v_id uuid;
begin
  if v_role in ('founder', 'manager') and nullif(p_lead ->> 'owner_id', '') is not null then
    v_owner := (p_lead ->> 'owner_id')::uuid;
    if not exists (select 1 from public.profiles where id = v_owner and is_active and role::text in ('sales', 'manager', 'founder')) then
      raise exception 'Records can be owned only by active sales agents, managers or founders.';
    end if;
  end if;
  perform private.check_follow_up_date(v_follow_up);
  if coalesce(p_lead ->> 'service', '') not in ('website', 'ecommerce', 'custom_software', 'redesign', 'maintenance', 'other') then
    raise exception 'Choose the service the customer needs.';
  end if;
  if v_template_id is not null and v_template_id !~ '^[a-z0-9-]{3,80}$' then
    raise exception 'Choose a valid website design.';
  end if;
  if v_status not in ('new', 'contacted', 'qualified') then
    raise exception 'Choose New contact, Interested or Serious.';
  end if;

  insert into public.leads (name, phone, email, business_name, category, city, service, template_id, message, source,
                            referred_by, created_by, assigned_to, follow_up_on, status)
  values (
    trim(coalesce(p_lead ->> 'name', '')), trim(coalesce(p_lead ->> 'phone', '')),
    lower(trim(coalesce(p_lead ->> 'email', ''))), trim(coalesce(p_lead ->> 'business_name', '')),
    nullif(p_lead ->> 'category', '')::public.business_category, trim(coalesce(p_lead ->> 'city', '')),
    p_lead ->> 'service', v_template_id, trim(coalesce(p_lead ->> 'message', '')), 'staff_entry',
    case when v_role = 'sales' then auth.uid() end, auth.uid(), v_owner, v_follow_up, v_status
  )
  returning id into v_id;

  perform private.notify(v_owner, 'Client record added', trim(p_lead ->> 'name'), '/leads/' || v_id);
  perform private.audit('lead.created', 'lead', v_id, jsonb_build_object('source', 'staff_entry', 'owner', v_owner, 'template_id', v_template_id, 'status', v_status));
  return v_id;
end;
$$;

revoke all on function public.create_lead(jsonb) from public, anon, authenticated;
grant execute on function public.create_lead(jsonb) to authenticated;
