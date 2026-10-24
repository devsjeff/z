-- ZEP: freeze a 30 / 30 / 15 / 25 split for new projects, with the founder's
-- share recorded against the founder and each verified payment.
-- Existing projects retain their frozen v1 terms; no historic payment is
-- recalculated by this migration.

alter table public.projects
  add column if not exists commission_founder_id uuid references public.profiles(id) on delete restrict;

alter table public.projects drop constraint if exists projects_commission_split_check;
alter table public.projects add constraint projects_commission_split_check check (
  commission_split is null or (
    jsonb_typeof(commission_split) = 'object'
    and case when commission_split ->> 'version' = '2' then
      coalesce((commission_split ->> 'sales')::numeric, -1)
        + coalesce((commission_split ->> 'developer')::numeric, -1)
        + coalesce((commission_split ->> 'manager')::numeric, -1)
        + coalesce((commission_split ->> 'founder')::numeric, -1) = 100
    else
      coalesce((commission_split ->> 'sales')::numeric, -1)
        + coalesce((commission_split ->> 'developer')::numeric, -1)
        + coalesce((commission_split ->> 'manager')::numeric, -1)
        + coalesce((commission_split ->> 'company')::numeric, -1) = 100
    end
  )
);

create or replace function private.default_commission_split()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.commission_split is null then
    new.commission_split := '{"version": 2, "sales": 30, "developer": 25, "manager": 15, "founder": 30}'::jsonb;
  end if;
  if new.commission_split ->> 'version' = '2' then
    select p.id into new.commission_founder_id
    from public.profiles p
    where p.role = 'founder' and p.is_active
    order by p.created_at, p.id
    limit 1;
    if new.commission_founder_id is null then
      select p.id into new.commission_founder_id
      from public.profiles p
      where p.role = 'founder'
      order by p.created_at, p.id
      limit 1;
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.protect_commission_split()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.commission_split is distinct from old.commission_split
     and coalesce(current_setting('zep.attribution_change', true), '') <> 'on' then
    raise exception 'The commission split of a project cannot be changed.' using errcode = '42501';
  end if;
  if new.commission_founder_id is distinct from old.commission_founder_id
     and coalesce(current_setting('zep.commission_terms_change', true), '') <> 'on' then
    raise exception 'The founder share recipient of a project cannot be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists projects_commission_split_guard on public.projects;
create trigger projects_commission_split_guard
  before update of commission_split, commission_founder_id on public.projects
  for each row execute function private.protect_commission_split();

alter table public.payment_allocations drop constraint if exists payment_allocations_role_check;
alter table public.payment_allocations add constraint payment_allocations_role_check
  check (role in ('sales', 'developer', 'manager', 'founder', 'company', 'tax'));

alter table public.earnings_ledger drop constraint if exists earnings_ledger_kind_check;
alter table public.earnings_ledger add constraint earnings_ledger_kind_check check (kind in (
  'commission_earned', 'commission_reversed', 'commission_reinstated',
  'commission_founder_earned', 'commission_founder_reversed', 'commission_founder_reinstated',
  'developer_earned', 'adjustment', 'developer_share', 'manager_share'
));
alter table public.earnings_ledger add constraint earnings_ledger_founder_positive_check
  check (kind <> 'commission_founder_earned' or amount > 0);
alter table public.earnings_ledger add constraint earnings_ledger_founder_reversed_check
  check (kind <> 'commission_founder_reversed' or amount < 0);
create unique index if not exists earnings_ledger_founder_commission_once
  on public.earnings_ledger (payment_id, beneficiary_id) where kind = 'commission_founder_earned';

create or replace function private.sync_payment_commission(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_project public.projects;
  v_earned public.earnings_ledger;
  v_founder_earned public.earnings_ledger;
  v_role text;
  v_net bigint;
  v_base bigint;
  v_target bigint;
  v_current bigint;
  v_delta bigint;
  v_split jsonb;
  v_targets jsonb;
  v_reason text;
  v_has_agent boolean;
  v_is_v2 boolean;
begin
  select * into v_payment from public.payments where id = p_payment_id;
  if v_payment.id is null then return; end if;
  select * into v_project from public.projects where id = v_payment.project_id;
  v_split := v_project.commission_split;
  v_is_v2 := v_split ->> 'version' = '2';
  v_net := case when v_payment.status in ('paid', 'refund_pending', 'partially_refunded', 'refunded')
                then greatest(0, v_payment.amount_paid - v_payment.amount_refunded) else 0 end;

  if v_split is not null then
    -- Do not allocate an unconfirmed or partial payment for the first time.
    if not exists (select 1 from public.payment_allocations where payment_id = p_payment_id)
       and (v_payment.status <> 'paid' or v_payment.amount_paid < v_payment.amount) then
      return;
    end if;
    v_base := private.commission_base(v_project.id, v_net);
    -- Attribution is frozen per payment. A direct customer has no sales
    -- beneficiary; the unassigned sales portion remains company funds.
    v_has_agent := case when exists (select 1 from public.payment_allocations where payment_id = p_payment_id)
                        then exists (select 1 from public.payment_allocations where payment_id = p_payment_id and role = 'sales')
                        else v_project.referral_agent_id is not null end;
    v_targets := jsonb_build_object(
      'sales', case when v_has_agent then round(v_base * (v_split ->> 'sales')::numeric / 100.0)::bigint else 0 end,
      'developer', round(v_base * (v_split ->> 'developer')::numeric / 100.0)::bigint,
      'manager', round(v_base * (v_split ->> 'manager')::numeric / 100.0)::bigint,
      'founder', case when v_is_v2 and v_project.commission_founder_id is not null
        then round(v_base * (v_split ->> 'founder')::numeric / 100.0)::bigint else 0 end,
      'tax', v_net - v_base
    );
    v_targets := v_targets || jsonb_build_object('company',
      v_base - (v_targets ->> 'sales')::bigint - (v_targets ->> 'developer')::bigint
        - (v_targets ->> 'manager')::bigint - (v_targets ->> 'founder')::bigint);
    v_reason := case
      when v_payment.status = 'disputed' then 'dispute'
      when not exists (select 1 from public.payment_allocations where payment_id = p_payment_id) then 'confirmed'
      else null end;
    foreach v_role in array array['sales', 'developer', 'manager', 'founder', 'company', 'tax'] loop
      select coalesce(sum(amount), 0) into v_current from public.payment_allocations
      where payment_id = p_payment_id and role = v_role;
      v_delta := (v_targets ->> v_role)::bigint - v_current;
      continue when v_delta = 0;
      insert into public.payment_allocations (payment_id, project_id, role, rate_percent, base_amount, amount, reason, payment_mode)
      values (p_payment_id, v_project.id, v_role,
        case when v_role = 'tax' then null else (v_split ->> v_role)::numeric end,
        v_base, v_delta, coalesce(v_reason, case when v_delta < 0 then 'refund' else 'reinstated' end), v_payment.mode);
    end loop;

    -- Sales commission is attached to the verified payment and its project.
    v_target := (v_targets ->> 'sales')::bigint;
    select * into v_earned from public.earnings_ledger
    where payment_id = p_payment_id and kind = 'commission_earned' order by created_at limit 1;
    if v_earned.id is null then
      if v_has_agent and v_project.referral_agent_id is not null and v_target > 0 then
        insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                            base_amount, rate_percent, amount, currency, payment_mode, note)
        select v_project.referral_agent_id, coalesce(p.role::text, 'sales'), 'commission_earned', v_project.id, v_payment.id,
               v_payment.kind::text, v_base, (v_split ->> 'sales')::numeric, v_target, v_payment.currency, v_payment.mode,
               'Sales commission on ' || v_payment.reference
        from public.profiles p where p.id = v_project.referral_agent_id
        on conflict do nothing;
        perform private.notify(v_project.referral_agent_id, 'Commission earned',
          private.inr(v_target) || ' on ' || v_payment.reference || ' (' || v_project.title || ').', '/earnings');
        perform private.audit_as(null, 'earnings.commission_earned', 'payment', v_payment.id,
          jsonb_build_object('beneficiary', v_project.referral_agent_id, 'project_id', v_project.id,
            'amount', v_target, 'rate', v_split ->> 'sales'));
      end if;
    else
      select coalesce(sum(amount), 0) into v_current from public.earnings_ledger
      where payment_id = p_payment_id and beneficiary_id = v_earned.beneficiary_id
        and kind in ('commission_earned', 'commission_reversed', 'commission_reinstated');
      v_delta := v_target - v_current;
      if v_delta <> 0 then
        insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                            base_amount, rate_percent, amount, currency, payment_mode, note)
        values (v_earned.beneficiary_id, v_earned.beneficiary_role,
          case when v_delta < 0 then 'commission_reversed' else 'commission_reinstated' end,
          v_project.id, v_payment.id, v_earned.stage, v_base, v_earned.rate_percent, v_delta,
          v_earned.currency, v_payment.mode,
          case when v_delta < 0 then
            case when v_payment.status = 'disputed' then 'Held: the customer disputed ' else 'Refund on ' end
          else 'Reinstated: ' end || v_payment.reference);
        perform private.notify(v_earned.beneficiary_id,
          case when v_delta < 0 then 'Commission reversed' else 'Commission reinstated' end,
          private.inr(abs(v_delta)) || ' on ' || v_payment.reference || '.', '/earnings');
        perform private.audit_as(null,
          case when v_delta < 0 then 'earnings.commission_reversed' else 'earnings.commission_reinstated' end,
          'payment', v_payment.id, jsonb_build_object('beneficiary', v_earned.beneficiary_id,
            'project_id', v_project.id, 'amount', v_delta, 'status', v_payment.status));
      end if;
    end if;

    -- The founder's fixed 30% is credited on each verified payment. The
    -- recipient was snapshotted when this project was created.
    v_target := (v_targets ->> 'founder')::bigint;
    if v_is_v2 and v_project.commission_founder_id is not null then
      select * into v_founder_earned from public.earnings_ledger
      where payment_id = p_payment_id and kind = 'commission_founder_earned'
      order by created_at limit 1;
      if v_founder_earned.id is null then
        if v_target > 0 then
          insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                              base_amount, rate_percent, amount, currency, payment_mode, note)
          values (v_project.commission_founder_id, 'founder', 'commission_founder_earned', v_project.id, v_payment.id,
            v_payment.kind::text, v_base, (v_split ->> 'founder')::numeric, v_target, v_payment.currency,
            v_payment.mode, 'Founder share on ' || v_payment.reference)
          on conflict do nothing;
          perform private.notify(v_project.commission_founder_id, 'Founder share recorded',
            private.inr(v_target) || ' on ' || v_payment.reference || ' (' || v_project.title || ').', '/earnings');
          perform private.audit_as(null, 'earnings.founder_share_earned', 'payment', v_payment.id,
            jsonb_build_object('beneficiary', v_project.commission_founder_id, 'project_id', v_project.id,
              'amount', v_target, 'rate', v_split ->> 'founder'));
        end if;
      else
        select coalesce(sum(amount), 0) into v_current from public.earnings_ledger
        where payment_id = p_payment_id and beneficiary_id = v_project.commission_founder_id
          and kind in ('commission_founder_earned', 'commission_founder_reversed', 'commission_founder_reinstated');
        v_delta := v_target - v_current;
        if v_delta <> 0 then
          insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                              base_amount, rate_percent, amount, currency, payment_mode, note)
          values (v_project.commission_founder_id, 'founder',
            case when v_delta < 0 then 'commission_founder_reversed' else 'commission_founder_reinstated' end,
            v_project.id, v_payment.id, v_founder_earned.stage, v_base, v_founder_earned.rate_percent,
            v_delta, v_founder_earned.currency, v_payment.mode,
            case when v_delta < 0 then
              case when v_payment.status = 'disputed' then 'Held: the customer disputed ' else 'Refund on ' end
            else 'Reinstated: ' end || v_payment.reference);
          perform private.notify(v_project.commission_founder_id,
            case when v_delta < 0 then 'Founder share reversed' else 'Founder share reinstated' end,
            private.inr(abs(v_delta)) || ' on ' || v_payment.reference || '.', '/earnings');
          perform private.audit_as(null,
            case when v_delta < 0 then 'earnings.founder_share_reversed' else 'earnings.founder_share_reinstated' end,
            'payment', v_payment.id, jsonb_build_object('beneficiary', v_project.commission_founder_id,
              'project_id', v_project.id, 'amount', v_delta, 'status', v_payment.status));
        end if;
      end if;
    end if;

    -- Developer and manager shares are allocated per confirmed payment, then
    -- credited to the assigned people only after project completion.
    perform private.distribute_project_shares(v_project.id);
    return;
  end if;

  -- Legacy projects created before the split keep their original sales rule.
  select * into v_earned from public.earnings_ledger
  where payment_id = p_payment_id and kind = 'commission_earned' order by created_at limit 1;
  if v_earned.id is null then
    if v_payment.status <> 'paid' or v_payment.amount_paid < v_payment.amount then return; end if;
    if v_project.referral_agent_id is null or coalesce(v_project.commission_percent, 0) <= 0 then return; end if;
    v_target := round(v_payment.amount_paid * v_project.commission_percent / 100.0)::bigint;
    if v_target <= 0 then return; end if;
    select role::text into v_role from public.profiles where id = v_project.referral_agent_id;
    insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                        base_amount, rate_percent, amount, currency, payment_mode, note)
    values (v_project.referral_agent_id, coalesce(v_role, 'sales'), 'commission_earned', v_project.id, v_payment.id,
            v_payment.kind::text, v_payment.amount_paid, v_project.commission_percent, v_target, v_payment.currency,
            v_payment.mode, 'Commission on ' || v_payment.reference)
    on conflict do nothing;
    perform private.notify(v_project.referral_agent_id, 'Commission earned',
      private.inr(v_target) || ' on ' || v_payment.reference || ' (' || v_project.title || ').', '/earnings');
    perform private.audit_as(null, 'earnings.commission_earned', 'payment', v_payment.id,
      jsonb_build_object('beneficiary', v_project.referral_agent_id, 'amount', v_target, 'rate', v_project.commission_percent));
    return;
  end if;

  v_target := round(v_net * v_earned.rate_percent / 100.0)::bigint;
  select coalesce(sum(amount), 0) into v_current from public.earnings_ledger
  where payment_id = p_payment_id and beneficiary_id = v_earned.beneficiary_id
    and kind in ('commission_earned', 'commission_reversed', 'commission_reinstated');
  v_delta := v_target - v_current;
  if v_delta = 0 then return; end if;
  insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                      base_amount, rate_percent, amount, currency, payment_mode, note)
  values (v_earned.beneficiary_id, v_earned.beneficiary_role,
          case when v_delta < 0 then 'commission_reversed' else 'commission_reinstated' end,
          v_earned.project_id, v_payment.id, v_earned.stage, v_net, v_earned.rate_percent, v_delta,
          v_earned.currency, v_payment.mode,
          case when v_delta < 0 then
            case when v_payment.status = 'disputed' then 'Held: the customer disputed ' else 'Refund on ' end
          else 'Reinstated: ' end || v_payment.reference);
  perform private.notify(v_earned.beneficiary_id,
    case when v_delta < 0 then 'Commission reversed' else 'Commission reinstated' end,
    private.inr(abs(v_delta)) || ' on ' || v_payment.reference || '.', '/earnings');
  perform private.audit_as(null,
    case when v_delta < 0 then 'earnings.commission_reversed' else 'earnings.commission_reinstated' end,
    'payment', v_payment.id, jsonb_build_object('beneficiary', v_earned.beneficiary_id,
      'project_id', v_earned.project_id, 'amount', v_delta, 'status', v_payment.status));
end;
$$;

create or replace function public.get_commission_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  perform private.require_role(array['founder']::public.app_role[]);
  with alloc as (
    select a.role, a.project_id, sum(a.amount) as amount
    from public.payment_allocations a group by a.role, a.project_id
  ), dist as (
    select project_id, kind, sum(amount) as amount from public.earnings_ledger
    where kind in ('developer_share', 'manager_share') group by project_id, kind
  ), sales_credited as (
    select coalesce(sum(l.amount), 0) as amount from public.earnings_ledger l
    join public.projects p on p.id = l.project_id
    where p.commission_split is not null
      and l.kind in ('commission_earned', 'commission_reversed', 'commission_reinstated')
  ), founder_credited as (
    select coalesce(sum(l.amount), 0) as amount from public.earnings_ledger l
    join public.projects p on p.id = l.project_id
    where p.commission_split ->> 'version' = '2'
      and l.kind in ('commission_founder_earned', 'commission_founder_reversed', 'commission_founder_reinstated')
  ), role_totals as (
    select a.role,
      sum(a.amount) as allocated,
      sum(a.amount) filter (where pr.status <> 'completed' and d.amount is null) as pending_completion,
      sum(greatest(a.amount - coalesce(d.amount, 0), 0)) filter (where pr.status = 'completed' or d.amount is not null) as unclaimed
    from alloc a
    join public.projects pr on pr.id = a.project_id
    left join dist d on d.project_id = a.project_id and d.kind = a.role || '_share'
    group by a.role
  )
  select jsonb_build_object(
    'collected', (select coalesce(sum(greatest(0, amount_paid - amount_refunded)), 0) from public.payments
                  where status in ('paid', 'refund_pending', 'partially_refunded', 'refunded') and mode is distinct from 'simulated'),
    'collected_simulated', (select coalesce(sum(greatest(0, amount_paid - amount_refunded)), 0) from public.payments
                  where status in ('paid', 'refund_pending', 'partially_refunded', 'refunded') and mode = 'simulated'),
    'allocated', coalesce((select jsonb_object_agg(role, allocated) from role_totals), '{}'::jsonb),
    'pending_completion', coalesce((select jsonb_object_agg(role, coalesce(pending_completion, 0)) from role_totals where role in ('developer', 'manager')), '{}'::jsonb),
    'unclaimed', jsonb_build_object(
      'sales', greatest(coalesce((select allocated from role_totals where role = 'sales'), 0) - (select amount from sales_credited), 0),
      'developer', coalesce((select unclaimed from role_totals where role = 'developer'), 0),
      'manager', coalesce((select unclaimed from role_totals where role = 'manager'), 0),
      'founder', greatest(coalesce((select allocated from role_totals where role = 'founder'), 0) - (select amount from founder_credited), 0)),
    'staff_earned', (select coalesce(sum(amount), 0) from public.earnings_ledger),
    'staff_paid', (select coalesce(sum(amount), 0) from public.payouts where status = 'paid'),
    'staff_in_payout', (select coalesce(sum(amount), 0) from public.payouts where status in ('pending_review', 'approved', 'queued', 'processing', 'disputed')),
    'payouts', (select jsonb_build_object(
        'pending', count(*) filter (where status in ('pending_review', 'approved', 'queued', 'processing')),
        'paid', count(*) filter (where status = 'paid'),
        'failed', count(*) filter (where status in ('failed', 'reversed')),
        'disputed', count(*) filter (where status = 'disputed'),
        'needs_reconciliation', count(*) filter (where needs_reconciliation)) from public.payouts),
    'reversals', (select coalesce(sum(amount), 0) from public.earnings_ledger where amount < 0),
    'automatic', private.setting_bool('payouts_automatic'),
    'paused', private.setting_bool('payouts_paused')
  ) into v;
  return v;
end;
$$;
