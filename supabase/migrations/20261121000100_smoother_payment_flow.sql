-- Smoother money flow: referral → quote accepted → booking link → paid →
-- shares credited after the manager approves the website.
--
-- 1. Developer and manager shares are credited to earnings when the manager
--    approves the preview (project becomes ready_for_delivery), instead of
--    waiting for "completed". Later payments, refunds and disputes still
--    adjust them through the same ledger deltas. The split itself is
--    unchanged (sales 30 · founder 30 · developer 25 · manager 15) and staff
--    payouts still need a manager/founder review.
-- 2. When a client accepts a staff-approved quote online and the project is
--    ready for payment, the booking request is created at once (approved by
--    the rules, like sales booking links) so the client can pay straight away.
--    Payment status still changes only through apply_payment_event.
-- 3. The sales person who brought the client is told when the quote is
--    accepted, and when the booking link is ready to share.

create or replace function private.distribute_project_shares(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_role text;
  v_kind text;
  v_pool bigint;
  v_people uuid[];
  v_n int;
  v_i int;
  v_target bigint;
  v_current bigint;
  v_manager_role text;
begin
  select * into v_project from public.projects where id = p_project_id for update;
  if v_project.id is null or v_project.commission_split is null then return; end if;
  -- Credited once the manager has approved the finished website (preview
  -- approved → ready_for_delivery), then topped up as later payments arrive.
  if v_project.status not in ('ready_for_delivery', 'delivered', 'completed') and not exists (
    select 1 from public.earnings_ledger where project_id = p_project_id and kind in ('developer_share', 'manager_share')
  ) then
    return;
  end if;

  foreach v_role in array array['developer', 'manager'] loop
    v_kind := v_role || '_share';
    select coalesce(sum(amount), 0) into v_pool from public.payment_allocations
    where project_id = p_project_id and role = v_role;
    -- Recipients are fixed by the first distribution.
    select array_agg(beneficiary_id order by first_at) into v_people from (
      select beneficiary_id, min(created_at) as first_at from public.earnings_ledger
      where project_id = p_project_id and kind = v_kind group by beneficiary_id
    ) x;
    if v_people is null then
      if v_role = 'developer' then
        v_people := array_remove(array[v_project.developer_id, v_project.co_developer_id], null);
      else
        select role::text into v_manager_role from public.profiles where id = v_project.manager_id;
        v_people := case when v_manager_role = 'manager' then array[v_project.manager_id] else array[]::uuid[] end;
      end if;
    end if;
    v_n := coalesce(array_length(v_people, 1), 0);
    continue when v_n = 0; -- nobody in that role: the company keeps this share
    for v_i in 1 .. v_n loop
      v_target := (v_pool / v_n) + case when v_i = 1 then v_pool - (v_pool / v_n) * v_n else 0 end;
      select coalesce(sum(amount), 0) into v_current from public.earnings_ledger
      where project_id = p_project_id and kind = v_kind and beneficiary_id = v_people[v_i];
      continue when v_target = v_current;
      insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, stage, base_amount,
                                          rate_percent, amount, note)
      values (v_people[v_i], v_role, v_kind, p_project_id, 'completion', greatest(v_pool, 0),
              (v_project.commission_split ->> v_role)::numeric, v_target - v_current,
              case when v_current = 0 then initcap(v_role) || ' share for ' || v_project.title
                   else 'Adjusted after a refund or dispute: ' || v_project.title end);
      perform private.notify(v_people[v_i],
        case when v_target > v_current then 'Project share earned' else 'Project share adjusted' end,
        private.inr(v_target - v_current) || ' for ' || v_project.title || '.', '/earnings');
    end loop;
  end loop;
  perform private.audit_as(null, 'earnings.shares_distributed', 'project', p_project_id, '{}'::jsonb);
end;
$$;


drop trigger if exists projects_distribute_shares on public.projects;
create trigger projects_distribute_shares after update of status on public.projects
  for each row when (new.status in ('ready_for_delivery', 'delivered', 'completed')
                     and old.status is distinct from new.status and new.commission_split is not null)
  execute function private.projects_distribute_shares();

-- Service role only: called by the website right after the client accepts.
-- Returns the booking payment id, or null when the project is not ready for a
-- booking payment yet (then managers and sales are simply notified).
create or replace function public.prepare_booking_after_acceptance(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes := private.quote_by_token(p_token, false);
  v_version public.quote_versions;
  v_project public.projects;
  v_project_id uuid;
  v_total bigint;
  v_amount bigint;
  v_payment_id uuid;
  v_sales uuid;
begin
  if v_quote.status <> 'accepted' or v_quote.accepted_version is null then
    return null;
  end if;
  select * into v_version from public.quote_versions where quote_id = v_quote.id and version = v_quote.accepted_version;
  v_project_id := coalesce(v_quote.project_id, (select l.project_id from public.leads l where l.id = v_quote.lead_id));
  v_sales := (select coalesce(l.assigned_to, l.referred_by) from public.leads l where l.id = v_quote.lead_id);
  if v_project_id is not null then
    select * into v_project from public.projects where id = v_project_id for update;
    v_sales := coalesce(v_project.sales_agent_id, v_sales);
  end if;

  if v_sales is not null then
    perform private.notify(v_sales, 'Your client accepted the quote',
      v_quote.customer_name || ' · ' || v_quote.reference || '. The booking link follows as soon as it is ready.',
      case when v_project_id is not null then '/projects/' || v_project_id else '/leads' end);
  end if;

  if v_project.id is null or v_version.approved_by is null
     or v_project.payment_plan_version <> 1
     or v_project.status not in ('submitted', 'manager_review', 'awaiting_assignment')
     or exists (select 1 from public.payments p where p.project_id = v_project.id and p.kind = 'advance'
                and p.status not in ('rejected', 'cancelled', 'expired'))
     or exists (select 1 from public.payments p where p.project_id = v_project.id and p.amount_refunded > 0) then
    return null;
  end if;

  v_total := private.project_agreed_total(v_project.id);
  if v_total is null or v_total <= 0 or v_total <> v_version.total then
    return null;
  end if;
  v_amount := private.project_booking_amount(v_project.id, v_total);
  if v_amount is null or v_amount <= 0 then
    return null;
  end if;

  insert into public.payments (
    project_id, quote_id, kind, description, amount, currency, requested_by,
    notify_customer, status, approved_by, approved_at
  ) values (
    v_project.id, v_quote.id, 'advance', 'Booking payment for quote ' || v_quote.reference,
    v_amount, 'INR', coalesce(v_project.sales_agent_id, v_project.manager_id, v_version.created_by,
      (select f.id from public.profiles f where f.role = 'founder' order by f.created_at limit 1)),
    true, 'approved', null, now()
  ) returning id into v_payment_id;

  perform private.audit_as(null, 'payment.booking_auto_approved', 'payment', v_payment_id,
    jsonb_build_object('project_id', v_project.id, 'quote_id', v_quote.id, 'amount', v_amount,
      'approved_by', 'approved_quote_accepted_online'));
  if v_sales is not null then
    perform private.notify(v_sales, 'Booking link ready',
      'Share it with ' || v_quote.customer_name || ' on WhatsApp, or they can pay on the quote page.',
      '/projects/' || v_project.id);
  end if;
  return v_payment_id;
end;
$$;

revoke all on function public.prepare_booking_after_acceptance(text) from public, anon, authenticated;
grant execute on function public.prepare_booking_after_acceptance(text) to service_role;
