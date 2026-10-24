-- Preserve the selected catalog design on a Sales-created enquiry, and expose
-- Sales call totals only to managers and the founder.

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
  v_id uuid;
begin
  if v_role in ('founder', 'manager') and nullif(p_lead ->> 'owner_id', '') is not null then
    v_owner := (p_lead ->> 'owner_id')::uuid;
    if not exists (select 1 from public.profiles where id = v_owner and is_active and role::text in ('sales', 'manager', 'founder')) then
      raise exception 'Enquiries can be owned only by active sales agents, managers or founders.';
    end if;
  end if;
  perform private.check_follow_up_date(v_follow_up);
  if coalesce(p_lead ->> 'service', '') not in ('website', 'ecommerce', 'custom_software', 'redesign', 'maintenance', 'other') then
    raise exception 'Choose the service the customer needs.';
  end if;
  if v_template_id is not null and v_template_id !~ '^[a-z0-9-]{3,80}$' then
    raise exception 'Choose a valid website design.';
  end if;

  insert into public.leads (name, phone, email, business_name, category, city, service, template_id, message, source,
                            referred_by, created_by, assigned_to, follow_up_on)
  values (
    trim(coalesce(p_lead ->> 'name', '')), trim(coalesce(p_lead ->> 'phone', '')),
    lower(trim(coalesce(p_lead ->> 'email', ''))), trim(coalesce(p_lead ->> 'business_name', '')),
    nullif(p_lead ->> 'category', '')::public.business_category, trim(coalesce(p_lead ->> 'city', '')),
    p_lead ->> 'service', v_template_id, trim(coalesce(p_lead ->> 'message', '')), 'staff_entry',
    case when v_role = 'sales' then auth.uid() end, auth.uid(), v_owner, v_follow_up
  )
  returning id into v_id;

  perform private.notify(v_owner, 'Enquiry assigned to you', trim(p_lead ->> 'name'), '/leads/' || v_id);
  perform private.audit('lead.created', 'lead', v_id, jsonb_build_object('source', 'staff_entry', 'owner', v_owner, 'template_id', v_template_id));
  return v_id;
end;
$$;

create or replace function public.get_sales_call_stats()
returns table (user_id uuid, full_name text, is_active boolean, calls_today bigint, calls_all_time bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_day_start timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata')) at time zone 'Asia/Kolkata';
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  return query
    select p.id, p.full_name, p.is_active,
      count(a.id) filter (where a.created_at >= v_day_start),
      count(a.id)
    from public.profiles p
    left join public.lead_activities a on a.actor_id = p.id and a.kind = 'call'
    where p.role::text = 'sales'
    group by p.id, p.full_name, p.is_active
    order by count(a.id) filter (where a.created_at >= v_day_start) desc, p.full_name;
end;
$$;

revoke all on function public.create_lead(jsonb), public.get_sales_call_stats() from public, anon, authenticated;
grant execute on function public.create_lead(jsonb), public.get_sales_call_stats() to authenticated;
