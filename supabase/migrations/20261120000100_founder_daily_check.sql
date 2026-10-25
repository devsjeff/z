-- Founder in five minutes a day.
--
-- 1. private.daily_numbers(day): one set of numbers for the dashboard check
--    and the morning summary (sales activity, money in, approvals, blockers).
-- 2. public.get_daily_check(): founder/manager read of today and yesterday.
-- 3. public.send_daily_digest(day): service-role cron. One notification per
--    person per day (founder/manager summary, sales "today's calls").
-- 4. request_payment: a booking that follows a staff-approved, client-accepted
--    quote is approved by the rules, like sales booking links already are.
--    Payment status still changes only through apply_payment_event.

create table private.daily_digests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  digest_on date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, digest_on)
);
alter table private.daily_digests enable row level security;
revoke all on private.daily_digests from public, anon, authenticated;
grant all on private.daily_digests to service_role;

create or replace function private.daily_numbers(p_day date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select (p_day::timestamp at time zone 'Asia/Kolkata') as day_start,
           ((p_day + 1)::timestamp at time zone 'Asia/Kolkata') as day_end
  ), calls as (
    select la.actor_id, la.outcome from public.lead_activities la, b
    where la.kind = 'call' and la.created_at >= b.day_start and la.created_at < b.day_end
  ), new_leads as (
    select l.created_by from public.leads l, b
    where l.created_at >= b.day_start and l.created_at < b.day_end
  ), staff as (
    select p.id, p.full_name, p.role::text as role,
      greatest(
        (select s.last_seen_at from public.staff_presence s where s.user_id = p.id),
        (select max(la.created_at) from public.lead_activities la where la.actor_id = p.id),
        (select max(pu.created_at) from public.project_updates pu where pu.author_id = p.id),
        p.created_at
      ) as active_at
    from public.profiles p
    where p.is_active and p.role::text in ('manager', 'sales', 'developer')
  )
  select jsonb_build_object(
    'day', p_day,
    'calls', (select count(*) from calls),
    'interested', (select count(*) from calls where outcome = 'interested'),
    'new_leads', (select count(*) from new_leads),
    'money_in', (select coalesce(sum(p.amount_paid), 0) from public.payments p, b
                 where p.paid_at >= b.day_start and p.paid_at < b.day_end and p.currency = 'INR'),
    'payments_paid', (select count(*) from public.payments p, b where p.paid_at >= b.day_start and p.paid_at < b.day_end),
    'payments_to_approve', (select count(*) from public.payments p where p.status = 'awaiting_approval'),
    'payouts_to_review', (select count(*) from public.payouts p where p.status = 'pending_review'),
    'refunds_to_decide', (select count(*) from public.refund_requests r where r.status = 'requested'),
    'payment_problems', (select count(*) from public.payment_issues i where i.status not in ('resolved', 'closed'))
                      + (select count(*) from public.payment_webhook_events e where e.status = 'failed'),
    'to_assign', (select count(*) from public.projects p where p.status = 'awaiting_assignment'),
    'to_check', (select count(*) from public.projects p where p.status in ('submitted', 'manager_review', 'internal_review')),
    'late_projects', (select count(*) from public.projects p
                      where p.deadline < p_day and p.status not in ('draft', 'delivered', 'completed', 'cancelled')),
    'unowned_leads', (select count(*) from public.leads l where l.status = 'new' and l.assigned_to is null and l.referred_by is null),
    'quiet_staff', (select count(*) from staff s where s.active_at < now() - interval '2 days'),
    'sales', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.full_name,
        'calls', (select count(*) from calls c where c.actor_id = s.id),
        'interested', (select count(*) from calls c where c.actor_id = s.id and c.outcome = 'interested'),
        'new_leads', (select count(*) from new_leads n where n.created_by = s.id),
        'active_at', s.active_at
      ) order by (select count(*) from calls c where c.actor_id = s.id) desc, s.full_name), '[]'::jsonb)
      from staff s where s.role = 'sales'
    )
  );
$$;

revoke all on function private.daily_numbers(date) from public, anon, authenticated;
grant execute on function private.daily_numbers(date) to service_role;

-- Founder and managers: today's and yesterday's numbers in one call.
create or replace function public.get_daily_check()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_now jsonb;
  v_yesterday jsonb;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  v_now := private.daily_numbers(v_today);
  v_yesterday := private.daily_numbers(v_today - 1);
  if private.current_app_role()::text <> 'founder' then
    -- Payout and refund decisions are the founder's; managers see the team side.
    v_now := v_now - 'payouts_to_review' - 'refunds_to_decide';
    v_yesterday := v_yesterday - 'payouts_to_review' - 'refunds_to_decide';
  end if;
  return jsonb_build_object('today', v_now, 'yesterday', v_yesterday);
end;
$$;

revoke all on function public.get_daily_check() from public, anon;
grant execute on function public.get_daily_check() to authenticated;

create or replace function private.rupees(p_paise bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₹' || to_char(coalesce(p_paise, 0) / 100, 'FM99,99,99,99,999');
$$;

revoke all on function private.rupees(bigint) from public, anon, authenticated;
grant execute on function private.rupees(bigint) to service_role;

-- Morning summary, called once a day by the lead-reminders cron. Each person
-- gets at most one per day, so repeated calls are harmless.
create or replace function public.send_daily_digest(p_today date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now jsonb := private.daily_numbers(p_today);
  v_prev jsonb := private.daily_numbers(p_today - 1);
  v_person record;
  v_parts text[];
  v_count integer := 0;
  v_due integer;
  v_new integer;
  v_yours integer;
begin
  for v_person in
    select p.id, p.role::text as role from public.profiles p
    where p.is_active and p.role::text in ('founder', 'manager', 'sales')
  loop
    insert into private.daily_digests (user_id, digest_on) values (v_person.id, p_today)
      on conflict do nothing;
    if not found then
      continue;
    end if;

    if v_person.role in ('founder', 'manager') then
      v_parts := array[]::text[];
      if v_person.role = 'founder' and (v_now ->> 'payments_to_approve')::int > 0 then
        v_parts := v_parts || ('Approve ' || (v_now ->> 'payments_to_approve') || ' payment link(s)');
      end if;
      if v_person.role = 'founder' and (v_now ->> 'payouts_to_review')::int > 0 then
        v_parts := v_parts || ('Review ' || (v_now ->> 'payouts_to_review') || ' staff payout(s)');
      end if;
      if v_person.role = 'founder' and (v_now ->> 'refunds_to_decide')::int > 0 then
        v_parts := v_parts || ('Decide ' || (v_now ->> 'refunds_to_decide') || ' refund(s)');
      end if;
      if (v_now ->> 'to_assign')::int > 0 then
        v_parts := v_parts || ('Assign ' || (v_now ->> 'to_assign') || ' paid project(s)');
      end if;
      if (v_now ->> 'to_check')::int > 0 then
        v_parts := v_parts || ('Check ' || (v_now ->> 'to_check') || ' request(s)/preview(s)');
      end if;
      if (v_now ->> 'late_projects')::int > 0 then
        v_parts := v_parts || ((v_now ->> 'late_projects') || ' late project(s)');
      end if;
      if (v_now ->> 'payment_problems')::int > 0 then
        v_parts := v_parts || ((v_now ->> 'payment_problems') || ' payment problem(s)');
      end if;
      if (v_now ->> 'quiet_staff')::int > 0 then
        v_parts := v_parts || ((v_now ->> 'quiet_staff') || ' staff not active 2+ days');
      end if;
      insert into public.notifications (user_id, title, body, link)
      values (
        v_person.id,
        case when cardinality(v_parts) = 0 then 'Good morning — all clear today' else 'Good morning — ' || cardinality(v_parts) || ' thing(s) need you' end,
        left(
          coalesce(nullif(array_to_string(v_parts, ' · '), '') || E'\n', '')
          || 'Yesterday: ' || (v_prev ->> 'calls') || ' calls, ' || (v_prev ->> 'new_leads') || ' new clients, '
          || (v_prev ->> 'interested') || ' interested, ' || private.rupees((v_prev ->> 'money_in')::bigint) || ' received.',
          1000),
        '/dashboard'
      );
      v_count := v_count + 1;
    else
      select count(*) filter (where l.follow_up_on <= p_today or (l.status = 'new' and l.follow_up_on is null)),
             count(*) filter (where l.status = 'new' and l.last_called_at is null)
        into v_due, v_new
      from public.leads l
      where l.status in ('new', 'contacted', 'qualified', 'quote_sent')
        and (l.assigned_to = v_person.id or (l.assigned_to is null and v_person.id in (l.referred_by, l.created_by)));
      select coalesce((s ->> 'calls')::int, 0) into v_yours
        from jsonb_array_elements(v_prev -> 'sales') s where (s ->> 'id')::uuid = v_person.id;
      insert into public.notifications (user_id, title, body, link)
      values (
        v_person.id,
        case when v_due > 0 then 'Good morning — ' || v_due || ' call(s) to make today' else 'Good morning — find new clients today' end,
        left(
          case when v_new > 0 then v_new || ' new client(s) not called yet. ' else '' end
          || 'Yesterday you made ' || coalesce(v_yours, 0) || ' call(s). Aim for 20 calls today. '
          || 'Need numbers? Open Find clients → Google Maps.',
          1000),
        case when v_due > 0 then '/calls' else '/find-clients' end
      );
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.send_daily_digest(date) from public, anon, authenticated;
grant execute on function public.send_daily_digest(date) to service_role;

-- public.request_payment: unchanged except the approved-quote booking rule above.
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
      -- A booking that follows a staff-approved quote the client accepted is
      -- fully decided by the rules (server price, 30% booking), so it needs no
      -- second founder approval. Sales booking links already work this way.
      -- A manager-typed total, or any refund history, still goes to the founder.
      v_auto_approved := exists (
          select 1 from public.quotes q
          join public.quote_versions qv on qv.quote_id = q.id and qv.version = q.accepted_version
          where q.status = 'accepted' and qv.approved_by is not null and qv.total = v_total
            and (q.project_id = p_project_id or exists (
              select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
            ))
        )
        and not exists (select 1 from public.payments p where p.project_id = p_project_id and p.amount_refunded > 0);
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

  if v_auto_approved and p_kind = 'advance' then
    perform private.audit('payment.booking_auto_approved', 'payment', v_id,
      jsonb_build_object('project_id', p_project_id, 'quote_id', v_quote_id, 'amount', p_amount, 'currency', v_currency, 'approved_by', 'approved_quote'));
  elsif v_auto_approved then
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


revoke all on function public.request_payment(uuid, public.payment_kind, bigint, text, text, boolean) from public, anon;
grant execute on function public.request_payment(uuid, public.payment_kind, bigint, text, text, boolean) to authenticated;
