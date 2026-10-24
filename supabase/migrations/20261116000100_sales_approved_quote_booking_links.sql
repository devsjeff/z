-- Let the assigned sales representative create a booking link after a
-- manager/founder-approved quote has been accepted by the client. The SQL
-- derives the amount and records the request as approved; payment is still
-- unconfirmed until a verified provider webhook arrives.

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

  select q.id into v_quote_id
  from public.quotes q
  join public.quote_versions qv on qv.quote_id = q.id and qv.version = q.accepted_version
  where q.status = 'accepted'
    and q.accepted_version is not null
    and qv.approved_by is not null
    and (q.project_id = p_project_id or exists (
      select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
    ))
  order by q.accepted_at desc
  limit 1;
  if v_quote_id is null then
    raise exception 'A manager or founder must approve the quote, and the client must accept it, before a booking link can be created.';
  end if;

  v_total := private.project_agreed_total(p_project_id);
  if v_total is null or v_total <= 0 then
    raise exception 'The accepted quote does not have a valid total.';
  end if;
  v_amount := private.booking_amount(v_total);
  if exists (select 1 from public.payments p where p.project_id = p_project_id and p.kind = 'advance'
    and p.status not in ('rejected', 'cancelled', 'expired')) then
    raise exception 'A booking payment already exists. Use the existing payment link.';
  end if;

  insert into public.payments (
    project_id, quote_id, kind, description, amount, currency, requested_by,
    notify_customer, status, approved_by, approved_at
  ) values (
    p_project_id, v_quote_id, 'advance', 'Booking payment — about 30%, rounded to nearest INR 1,000',
    v_amount, 'INR', auth.uid(), true, 'approved', null, now()
  ) returning id into v_payment_id;

  perform private.audit('payment.sales_booking_preapproved', 'payment', v_payment_id,
    jsonb_build_object('project_id', p_project_id, 'quote_id', v_quote_id,
      'amount', v_amount, 'approved_by', 'approved_quote', 'requested_by', auth.uid()));
  return v_payment_id;
end;
$$;

revoke all on function public.request_sales_booking_payment(uuid) from public, anon;
grant execute on function public.request_sales_booking_payment(uuid) to authenticated;
