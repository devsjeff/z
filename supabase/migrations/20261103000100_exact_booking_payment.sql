-- ZEP: exact 30% booking payment for new agreements.
--
-- The booking (advance) payment for new projects is exactly 30% of the agreed
-- total, rounded to the nearest paisa (amounts are integer paise). Projects that
-- already exist keep the rule they were agreed under — 30% rounded to the nearest
-- INR 1,000 with an INR 1,000 minimum — so no active contract changes.
--
-- projects.booking_rule: 1 = legacy rounded rule, 2 = exact 30% (default).

alter table public.projects add column if not exists booking_rule smallint;
update public.projects set booking_rule = 1 where booking_rule is null;
alter table public.projects alter column booking_rule set default 2;
alter table public.projects alter column booking_rule set not null;
alter table public.projects drop constraint if exists projects_booking_rule_check;
alter table public.projects add constraint projects_booking_rule_check check (booking_rule in (1, 2));

-- Exact 30%, rounded half-up to the paisa, never more than the total.
create or replace function private.exact_booking_amount(p_total bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case when p_total is null or p_total <= 0 then 0 else least(p_total, (p_total * 30 + 50) / 100) end;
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
    else private.exact_booking_amount(p_total)
  end;
$$;

-- Read helper for the app (same access as the project).
create or replace function public.project_booking_amount(p_project_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.can_access_project(p_project_id) or private.client_can_access_project(p_project_id)) then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  return private.project_booking_amount(p_project_id, private.project_agreed_total(p_project_id));
end;
$$;

-- private.payment_start_clearance: unchanged except the booking amount now follows the project's booking rule.
create or replace function private.payment_start_clearance(p_project_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_total bigint;
  v_advance bigint;
  v_paid bigint;
begin
  select * into v_project from public.projects where id = p_project_id;
  if v_project.id is null then return 'Project not found'; end if;
  if v_project.payment_plan_version = 0 then return null; end if;
  v_total := private.project_agreed_total(p_project_id);
  if v_total is null or v_total <= 0 then
    return 'Add and confirm the written project total before starting the build';
  end if;
  v_advance := private.project_booking_amount(p_project_id, v_total);
  v_paid := private.project_paid_total(p_project_id);
  if exists (
    select 1 from public.payments p where p.project_id = p_project_id
      and p.status in ('refund_pending', 'disputed')
  ) then
    return 'A payment is under refund or dispute review';
  end if;
  if v_paid < v_advance then
    return 'The booking payment has not been confirmed by the payment provider';
  end if;
  return null;
end;
$$;

-- private.enforce_project_payment_stages: unchanged except the booking amount now follows the project's booking rule.
create or replace function private.enforce_project_payment_stages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_advance bigint;
  v_paid bigint;
  v_existing bigint;
  v_source text;
  v_project public.projects;
  v_has_refund boolean := false;
begin
  select * into v_project from public.projects where id = new.project_id for update;
  if v_project.id is null or v_project.payment_plan_version = 0 then
    return new;
  end if;
  v_total := private.project_agreed_total(new.project_id);
  if v_total is null or v_total <= 0 then
    raise exception 'Add a written project total before requesting payment.';
  end if;
  if new.currency <> 'INR' then
    raise exception 'Project payment links must use INR.';
  end if;

  if new.kind = 'advance' and new.quote_id is not null then
    select q.source into v_source from public.quotes q where q.id = new.quote_id;
    if v_source = 'instant' and new.amount = v_total then
      new.amount := private.project_booking_amount(new.project_id, v_total);
    end if;
  end if;

  if new.kind = 'advance' then
    if v_project.status not in ('draft', 'submitted', 'manager_review', 'awaiting_assignment') then
      raise exception 'The booking payment must be settled before developer assignment.';
    end if;
    v_advance := private.project_booking_amount(new.project_id, v_total);
    if new.amount <> v_advance then
      raise exception 'The booking payment must be the approved amount of INR %.', to_char(v_advance / 100.0, 'FM999999999990.00');
    end if;
    if exists (select 1 from public.payments p where p.project_id = new.project_id and p.kind = 'advance'
      and p.status not in ('rejected', 'cancelled', 'expired')) then
      raise exception 'A booking payment already exists for this project. Use its existing payment link.';
    end if;
  elsif new.kind = 'final' then
    if v_project.status <> 'ready_for_delivery' then
      raise exception 'The final payment is requested only after the preview is approved.';
    end if;
    select exists (select 1 from public.payments p where p.project_id = new.project_id and p.amount_refunded > 0)
      into v_has_refund;
    if exists (select 1 from public.payments p where p.project_id = new.project_id and p.status in ('refund_pending', 'disputed')) then
      raise exception 'A payment refund or dispute must be resolved before requesting the final balance.';
    end if;
    if private.payment_start_clearance(new.project_id) is not null and not v_has_refund then
      raise exception 'The booking payment must be confirmed before the final payment is requested.';
    end if;
    if v_has_refund and not exists (
      select 1 from public.payments p where p.project_id = new.project_id and p.kind = 'advance'
        and p.amount_paid > 0 and p.amount_refunded > 0 and p.status in ('partially_refunded', 'refunded')
    ) then
      raise exception 'A provider-confirmed booking refund requires founder review before another payment can be requested.';
    end if;
    if exists (select 1 from public.payments p where p.project_id = new.project_id and p.kind = 'final'
      and p.status not in ('rejected', 'cancelled', 'expired')) then
      raise exception 'A final payment request already exists. Use its existing payment link.';
    end if;
    v_paid := private.project_paid_total(new.project_id);
    v_existing := greatest(0, v_total - v_paid);
    if v_existing <= 0 or new.amount <> v_existing then
      raise exception 'The final payment must equal the remaining confirmed balance of INR %.', to_char(greatest(0, v_existing) / 100.0, 'FM999999999990.00');
    end if;
  else
    raise exception 'New projects use one booking payment and one final payment after preview approval.';
  end if;
  return new;
end;
$$;

-- public.request_payment: unchanged except the booking amount now follows the project's booking rule.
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
  v_quote_id uuid;
  v_currency text := upper(coalesce(nullif(trim(p_currency), ''), 'INR'));
  v_total bigint;
  v_amount bigint;
  v_auto_approved boolean := false;
  v_has_refund boolean := false;
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if v_project.status = 'draft' then raise exception 'Payments cannot be requested for a draft project.'; end if;
  if v_project.status in ('cancelled', 'completed') then raise exception 'Payments cannot be requested for a closed project.'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then
    raise exception 'Enter an amount greater than zero.';
  end if;
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'The description must be 500 characters or fewer.';
  end if;

  if v_project.payment_plan_version = 0 then
    if v_currency !~ '^[A-Z]{3}$' then raise exception 'Currency must be a 3-letter code such as INR.'; end if;
  else
    v_total := private.project_agreed_total(p_project_id);
    if v_total is null or v_total <= 0 then
      raise exception 'Add and confirm the written project total before requesting payment.';
    end if;
    if v_currency <> 'INR' then raise exception 'Project payment links must use INR.'; end if;
    if p_kind = 'advance' then
      v_amount := private.project_booking_amount(p_project_id, v_total);
      if p_amount <> v_amount then
        raise exception 'The booking payment is INR % (the agreed 30%% booking amount).', to_char(v_amount / 100.0, 'FM999999999990.00');
      end if;
    elsif p_kind = 'final' then
      if v_project.status <> 'ready_for_delivery' then
        raise exception 'Request the final payment after the manager approves the preview.';
      end if;
      select exists (select 1 from public.payments p where p.project_id = p_project_id and p.amount_refunded > 0)
        into v_has_refund;
      if exists (select 1 from public.payments p where p.project_id = p_project_id and p.status in ('refund_pending', 'disputed')) then
        raise exception 'A payment refund or dispute must be resolved before requesting the final balance.';
      end if;
      if private.payment_start_clearance(p_project_id) is not null and not v_has_refund then
        raise exception 'The booking payment must be confirmed before the final payment is requested.';
      end if;
      if v_has_refund and not exists (
        select 1 from public.payments p where p.project_id = p_project_id and p.kind = 'advance'
          and p.amount_paid > 0 and p.amount_refunded > 0 and p.status in ('partially_refunded', 'refunded')
      ) then
        raise exception 'A provider-confirmed booking refund requires founder review before another payment can be requested.';
      end if;
      if exists (select 1 from public.payments p where p.project_id = p_project_id and p.kind = 'final'
        and p.status not in ('rejected', 'cancelled', 'expired')) then
        raise exception 'A final payment request already exists. Use its existing payment link.';
      end if;
      v_amount := greatest(0, v_total - private.project_paid_total(p_project_id));
      if p_amount <> v_amount or v_amount <= 0 then
        raise exception 'The final payment must match the remaining confirmed project balance.';
      end if;
      v_auto_approved := not v_has_refund;
    else
      raise exception 'Choose the booking payment or final payment stage.';
    end if;
  end if;

  select q.id into v_quote_id from public.quotes q
    where q.status = 'accepted' and (q.project_id = p_project_id or exists (
      select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
    ))
    order by q.accepted_at desc limit 1;

  insert into public.payments (
    project_id, quote_id, kind, description, amount, currency,
    requested_by, notify_customer, status, approved_by, approved_at
  )
  values (
    p_project_id, v_quote_id, p_kind, trim(coalesce(p_description, '')), p_amount, v_currency,
    auth.uid(), coalesce(p_notify_customer, false),
    case when v_auto_approved then 'approved'::public.payment_status else 'awaiting_approval'::public.payment_status end,
    null, case when v_auto_approved then now() else null end
  )
  returning id into v_id;

  if v_auto_approved then
    perform private.audit('payment.final_auto_approved', 'payment', v_id,
      jsonb_build_object('project_id', p_project_id, 'amount', p_amount, 'currency', v_currency, 'approved_by', 'system_after_manager_preview_approval'));
  else
    perform private.notify_roles(array['founder']::public.app_role[], 'Payment request needs approval',
      v_project.title || ': ' || p_kind || ' ' || v_currency || ' ' || to_char(p_amount / 100.0, 'FM999999999990.00'),
      '/payments/' || v_id);
    perform private.audit('payment.requested', 'payment', v_id,
      jsonb_build_object('project_id', p_project_id, 'amount', p_amount, 'currency', v_currency, 'kind', p_kind));
  end if;
  return v_id;
end;
$$;

-- public.request_quote_payment: unchanged except the booking amount now follows the project's booking rule.
create or replace function public.request_quote_payment(
  p_quote_id uuid, p_kind public.payment_kind, p_amount bigint default null, p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes;
  v_version public.quote_versions;
  v_project_id uuid;
  v_remaining bigint;
  v_amount bigint;
  v_payment_id uuid;
  v_project public.projects;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if v_quote.id is null then raise exception 'Quote not found.' using errcode = 'P0002'; end if;
  if v_quote.status <> 'accepted' then raise exception 'Payment can be requested only after the customer accepts the quote.'; end if;
  v_project_id := coalesce(v_quote.project_id, (select project_id from public.leads where id = v_quote.lead_id));
  if v_project_id is null then raise exception 'Convert the enquiry to a project before requesting payment.'; end if;
  if v_quote.project_id is null then update public.quotes set project_id = v_project_id where id = p_quote_id; end if;
  select * into v_version from public.quote_versions where quote_id = p_quote_id and version = v_quote.accepted_version;
  select * into v_project from public.projects where id = v_project_id for update;
  if v_project.payment_plan_version = 1 then
    if p_kind = 'advance' then
      v_amount := private.project_booking_amount(v_project_id, v_version.total);
      if p_amount is not null and p_amount <> v_amount then
        raise exception 'The booking payment is INR % (the agreed 30%% booking amount).', to_char(v_amount / 100.0, 'FM999999999990.00');
      end if;
    elsif p_kind = 'final' then
      if v_project.status <> 'ready_for_delivery' then raise exception 'Request the final balance after the manager approves the preview.'; end if;
      v_amount := greatest(0, v_version.total - private.project_paid_total(v_project_id));
      if p_amount is not null and p_amount <> v_amount then raise exception 'The final payment must match the remaining confirmed balance.'; end if;
    else
      raise exception 'Choose the booking payment or final payment stage.';
    end if;
    if v_amount <= 0 then raise exception 'There is no balance to request for this stage.'; end if;
  else
    select coalesce(sum(amount), 0) into v_remaining from public.payments
      where quote_id = p_quote_id and status not in ('rejected', 'cancelled', 'expired');
    v_remaining := v_version.total - v_remaining;
    if v_remaining <= 0 then raise exception 'Payment for the full quote amount has already been requested.'; end if;
    v_amount := coalesce(p_amount, v_remaining);
  end if;
  if v_amount <= 0 then raise exception 'The payment amount must be greater than zero.'; end if;

  v_payment_id := public.request_payment(v_project_id, p_kind, v_amount, v_version.currency,
    coalesce(nullif(trim(coalesce(p_description, '')), ''), 'Quote ' || v_quote.reference || ' (version ' || v_version.version || ')'), false);
  update public.payments set quote_id = p_quote_id where id = v_payment_id;
  return v_payment_id;
end;
$$;

revoke all on function private.exact_booking_amount(bigint), private.project_booking_amount(uuid, bigint) from public, anon, authenticated;
grant execute on function private.exact_booking_amount(bigint), private.project_booking_amount(uuid, bigint) to service_role;
revoke all on function public.project_booking_amount(uuid) from public, anon;
grant execute on function public.project_booking_amount(uuid) to authenticated;
