-- New fixed-price agreements use a tidy booking payment; existing payments
-- keep their frozen rule. Clients are invited to create their own passwords
-- and receive access only to the sales-owned project tied to their email.

alter table public.projects alter column booking_rule set default 3;
alter table public.projects drop constraint if exists projects_booking_rule_check;
alter table public.projects add constraint projects_booking_rule_check check (booking_rule in (1, 2, 3));

-- A booking payment is about 30%, rounded half-up to the nearest INR 500.
create or replace function private.rounded_booking_amount(p_total bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when p_total is null or p_total <= 0 then 0
    else least(p_total, greatest(50000, ((p_total * 30 + 50) / 100 + 25000) / 50000 * 50000))
  end;
$$;

create or replace function private.project_booking_amount(p_project_id uuid, p_total bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case (select booking_rule from public.projects where id = p_project_id)
    when 1 then private.booking_amount(p_total)
    when 2 then private.exact_booking_amount(p_total)
    else private.rounded_booking_amount(p_total)
  end;
$$;

revoke all on function private.rounded_booking_amount(bigint) from public, anon, authenticated, service_role;

-- Move only projects without an active booking payment to the new rule.
-- Projects with an active payment retain the terms already shown to the client.
update public.projects p
set booking_rule = 3
where not exists (
  select 1 from public.payments pay
  where pay.project_id = p.id and pay.kind = 'advance'
    and pay.status not in ('rejected', 'cancelled', 'expired')
);

-- Email is part of the sales-client account contract, not an optional field
-- once a fixed-price booking link is requested.
create or replace function public.request_sales_booking_payment(p_project_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_quote_id uuid;
  v_total bigint;
  v_amount bigint;
  v_payment_id uuid;
  v_is_template boolean;
begin
  perform private.require_role(array['sales']::public.app_role[]);
  select * into v_project from public.projects where id = p_project_id for update;
  if v_project.id is null then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  if v_project.sales_agent_id is distinct from auth.uid() then
    raise exception 'Only the sales representative assigned to this project can create its booking link.' using errcode = '42501';
  end if;
  if v_project.payment_plan_version <> 1 or v_project.status not in ('draft', 'submitted', 'manager_review', 'awaiting_assignment') then
    raise exception 'This project is not ready for a booking payment.';
  end if;
  if trim(coalesce((select c.email from public.clients c where c.id = v_project.client_id), '')) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid client email before creating a booking link. The client needs it for a secure portal invitation.';
  end if;

  select p.id into v_payment_id from public.payments p
  where p.project_id = p_project_id and p.kind = 'advance'
    and p.status not in ('rejected', 'cancelled', 'expired')
  order by p.created_at desc limit 1;
  if v_payment_id is not null then
    return v_payment_id;
  end if;

  v_is_template := v_project.design_mode = 'custom'
    or (v_project.design_mode = 'template'
      and private.template_package_slug(v_project.template_id) is not null);
  if v_is_template then
    if v_project.quote_amount is null or v_project.quote_amount <= 0 then
      raise exception 'The selected design has no valid fixed package price. Reopen the brief and choose the design again.';
    end if;
    if v_project.status = 'draft' and (
      not v_project.confirmed or v_project.deadline is null or v_project.deadline < current_date
      or trim(coalesce((select c.contact_name from public.clients c where c.id = v_project.client_id), '')) = ''
      or trim(coalesce((select c.phone from public.clients c where c.id = v_project.client_id), '')) = ''
      or not exists (select 1 from public.project_pages pp where pp.project_id = p_project_id)
    ) then
      raise exception 'Finish the client details, pages and confirmation before creating a booking link.';
    end if;
    v_total := v_project.quote_amount;
  else
    select q.id into v_quote_id
    from public.quotes q
    join public.quote_versions qv on qv.quote_id = q.id and qv.version = q.accepted_version
    where q.status = 'accepted' and q.accepted_version is not null and qv.approved_by is not null
      and (q.project_id = p_project_id or exists (
        select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
      ))
    order by q.accepted_at desc limit 1;
    if v_quote_id is null then
      raise exception 'A manager or founder must approve the custom quote, and the client must accept it, before a booking link can be created.';
    end if;
    v_total := private.project_agreed_total(p_project_id);
  end if;

  if v_total is null or v_total <= 0 then
    raise exception 'The selected package does not have a valid price.';
  end if;
  v_amount := private.project_booking_amount(p_project_id, v_total);
  if v_amount is null or v_amount <= 0 then
    raise exception 'The booking amount could not be calculated.';
  end if;

  insert into public.payments (
    project_id, quote_id, kind, description, amount, currency, requested_by,
    notify_customer, status, approved_by, approved_at
  ) values (
    p_project_id, v_quote_id, 'advance',
    case when v_is_template then 'Fixed package booking payment — about 30%, rounded to INR 500' else 'Booking payment — approved quote' end,
    v_amount, 'INR', auth.uid(), true, 'approved', null, now()
  ) returning id into v_payment_id;

  perform private.audit('payment.sales_booking_preapproved', 'payment', v_payment_id,
    jsonb_build_object('project_id', p_project_id, 'quote_id', v_quote_id,
      'amount', v_amount, 'fixed_template_price', v_is_template, 'requested_by', auth.uid()));
  return v_payment_id;
end;
$$;

revoke all on function public.request_sales_booking_payment(uuid) from public, anon;
grant execute on function public.request_sales_booking_payment(uuid) to authenticated;

-- Expose only the matching client's account details to the sales owner. This
-- does not create an account or grant access.
create or replace function public.get_sales_client_setup(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_client public.clients;
  v_profile public.profiles;
begin
  perform private.require_role(array['sales']::public.app_role[]);
  select * into v_project from public.projects where id = p_project_id;
  if v_project.id is null then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  if v_project.sales_agent_id is distinct from auth.uid() then
    raise exception 'Only the sales representative assigned to this project can set up its client account.' using errcode = '42501';
  end if;
  select * into v_client from public.clients where id = v_project.client_id;
  if trim(coalesce(v_client.email, '')) = '' or v_client.email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'Enter a valid client email before creating a booking link.';
  end if;
  select * into v_profile from public.profiles where lower(email) = lower(trim(v_client.email));
  if found and (v_profile.role <> 'client' or not v_profile.is_active) then
    raise exception 'This email belongs to an inactive or non-client account. Ask a manager to resolve it before sharing a payment link.';
  end if;

  return jsonb_build_object(
    'email', lower(trim(v_client.email)),
    'full_name', coalesce(nullif(trim(v_client.contact_name), ''), trim(v_client.business_name)),
    'phone', v_client.phone,
    'existing_user_id', v_profile.id
  );
end;
$$;

-- Grant only after the client invitation/account exists and the secure ZEP
-- payment page is ready. The project/client email must still match exactly.
create or replace function public.grant_sales_client_project_access(p_project_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_client public.clients;
  v_profile public.profiles;
begin
  perform private.require_role(array['sales']::public.app_role[]);
  select * into v_project from public.projects where id = p_project_id for update;
  if v_project.id is null or v_project.sales_agent_id is distinct from auth.uid() then
    raise exception 'Only the sales representative assigned to this project can grant client access.' using errcode = '42501';
  end if;
  if v_project.status = 'cancelled' then
    raise exception 'Client access cannot be granted to a cancelled project.';
  end if;
  select * into v_client from public.clients where id = v_project.client_id;
  select * into v_profile from public.profiles where id = p_user_id;
  if v_profile.id is null or v_profile.role <> 'client' or not v_profile.is_active
     or lower(v_profile.email) is distinct from lower(trim(v_client.email)) then
    raise exception 'Choose an active client account that matches this project email.';
  end if;
  if not exists (
    select 1 from public.payments pay
    where pay.project_id = p_project_id and pay.kind = 'advance'
      and pay.payment_link_url is not null
      and pay.status in ('created', 'authorized', 'partially_paid', 'paid', 'partially_refunded')
  ) then
    raise exception 'Create the secure booking payment link before granting client access.';
  end if;

  insert into public.client_project_access (project_id, user_id, granted_by)
  values (p_project_id, p_user_id, auth.uid())
  on conflict do nothing;
  perform private.notify(p_user_id, 'You can now follow your website project', v_project.title, '/portal/projects/' || p_project_id);
  perform private.audit('client.access_granted', 'project', p_project_id,
    jsonb_build_object('client_user_id', p_user_id, 'granted_by_sales', auth.uid()));
end;
$$;

revoke all on function public.get_sales_client_setup(uuid) from public, anon;
revoke all on function public.grant_sales_client_project_access(uuid, uuid) from public, anon;
grant execute on function public.get_sales_client_setup(uuid) to authenticated;
grant execute on function public.grant_sales_client_project_access(uuid, uuid) to authenticated;

-- A sales owner needs the exact amount to share an active ZEP payment link.
-- Developers still receive only status and link_url remains limited to Sales.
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
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'reference', p.reference,
        'kind', p.kind,
        'status', p.status,
        'payment_link_url', case
          when private.current_app_role() = 'sales'
            and p.status in ('created', 'failed', 'authorized', 'partially_paid')
            and (p.link_expires_at is null or p.link_expires_at > now())
            then p.payment_link_url
          else null
        end
      ) || case
        when private.current_app_role() = 'sales'
          and p.payment_link_url is not null
          and p.status in ('created', 'failed', 'authorized', 'partially_paid')
          and (p.link_expires_at is null or p.link_expires_at > now())
          then jsonb_build_object('amount', p.amount, 'currency', p.currency)
        else '{}'::jsonb
      end
      order by p.created_at
    ), '[]'::jsonb)
    from public.payments p where p.project_id = p_project_id
  );
end;
$$;

revoke all on function public.get_project_payment_summaries(uuid) from public, anon;
grant execute on function public.get_project_payment_summaries(uuid) to authenticated;

-- The public quote preview must use the same frozen booking rule as the
-- project payment RPC, especially for quotes linked to older projects.
create or replace function public.get_public_quote(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes := private.quote_by_token(p_token, false);
  v_version public.quote_versions;
  v_payment public.payments;
  v_status text;
begin
  select * into v_version from public.quote_versions
    where quote_id = v_quote.id and version = coalesce(v_quote.accepted_version, v_quote.current_version);
  select * into v_payment from public.payments
    where quote_id = v_quote.id
    order by created_at desc limit 1;
  v_status := case when v_quote.status = 'sent' and v_version.valid_until < current_date then 'expired' else v_quote.status end;

  return jsonb_build_object(
    'reference', v_quote.reference,
    'status', v_status,
    'source', v_quote.source,
    'booking_rule', coalesce((select pr.booking_rule from public.projects pr where pr.id = v_quote.project_id), 3),
    'version', v_version.version,
    'customer_name', v_quote.customer_name,
    'customer_business', v_quote.customer_business,
    'package', v_version.package_snapshot - 'id' - 'price_version' - 'mode',
    'lines', v_version.lines,
    'currency', v_version.currency,
    'subtotal', v_version.subtotal,
    'adjustment', v_version.adjustment,
    'gst_mode', v_version.gst_mode,
    'gst_rate_bp', v_version.gst_rate_bp,
    'taxable_amount', v_version.taxable_amount,
    'tax_amount', v_version.tax_amount,
    'total', v_version.total,
    'terms', v_version.terms,
    'valid_until', v_version.valid_until,
    'accepted_at', v_quote.accepted_at,
    'accepted_by_name', v_quote.accepted_by_name,
    'declined_at', v_quote.declined_at,
    'payment', case when v_payment.id is null then null else jsonb_build_object(
      'reference', v_payment.reference,
      'kind', v_payment.kind,
      'status', v_payment.status,
      'amount', v_payment.amount,
      'currency', v_payment.currency,
      'mode', v_payment.mode,
      'pay_url', case when v_payment.status in ('created', 'failed', 'authorized', 'partially_paid') then v_payment.payment_link_url end,
      'paid', v_payment.status = 'paid'
    ) end
  );
end;
$$;
