-- ZEP: 30 / 25 / 15 / 30 commission split, staff UPI payout destinations,
-- held commissions and automatic (RazorpayX) payouts.
--
-- Policy (documented in docs/PAYMENTS.md):
-- * NEW projects get commission_split = sales 30%, developer 25%, manager 15%,
--   company 30%, frozen on the project when it is created. Projects that
--   existed before this migration keep their original rule (agent commission
--   only, plus the optional developer rule) — commission_split stays NULL.
-- * Shares are calculated per confirmed payment request, from the money we
--   actually kept (amount_paid - amount_refunded; 0 while disputed), never
--   from the project total. Booking and final payments are therefore never
--   double counted: their shares add up to the shares of the total.
-- * Commission base: if the project's accepted quote contains GST, the tax
--   part is excluded (base = net x taxable / total) and recorded as 'tax'.
--   Razorpay fees are not deducted from staff shares (the company absorbs
--   them). Rounding: each staff share is rounded to the paisa; the company
--   share is the remainder, so the parts always add up exactly.
-- * Every change is an append-only row in payment_allocations (deltas), so
--   refunds and disputes are visible as reversals, never as edits.
-- * The sales share is credited to the referring agent as soon as the payment
--   is confirmed (as before). Direct clients (no agent — e.g. a customer who
--   ordered and paid on the website): the 30% sales share goes to the founder /
--   company share (60% in total); such projects are assigned to a developer by
--   the founder or a manager, never routed to sales.
-- * Developer and manager shares are pooled per project and credited when the
--   project is COMPLETED (existing policy for delivery pay); later refunds
--   adjust them. When the project's manager is not a manager account (e.g. the
--   founder assigned it) that share stays with the founder / company.
-- * Payouts go only to a VERIFIED UPI destination after the cooling-off
--   period. Missing, unverified, rejected or recently changed destinations
--   keep the money HELD (still owed, never re-assigned, never marked paid).
-- * Automatic payouts are off by default and can be paused at any time
--   (app_settings.payouts_automatic / payouts_paused). They also need the
--   server flag PAYOUTS_MODE=razorpayx.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
alter table public.app_settings drop constraint if exists app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check check (key in (
  'agency_name', 'default_deadline_days', 'default_currency', 'default_priority',
  'agent_commission_percent', 'direct_discount_percent', 'developer_capacity',
  'payout_hold_days', 'developer_compensation',
  'payouts_automatic', 'payouts_paused', 'payout_upi_cooling_hours', 'payout_min_amount'
));
insert into public.app_settings (key, value) values
  ('payouts_automatic', 'false'::jsonb),
  ('payouts_paused', 'false'::jsonb),
  ('payout_upi_cooling_hours', '24'::jsonb),
  ('payout_min_amount', '10000'::jsonb)
on conflict (key) do nothing;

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
  elsif p_key = 'developer_capacity' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 1 and 20
       or (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric) then
      raise exception 'Developer capacity must be a whole number between 1 and 20.';
    end if;
  elsif p_key = 'payout_hold_days' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 0 and 90
       or (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric) then
      raise exception 'The payout hold must be a whole number of days between 0 and 90.';
    end if;
  elsif p_key = 'developer_compensation' then
    if jsonb_typeof(p_value) <> 'object' or coalesce(p_value ->> 'mode', '') not in ('off', 'fixed', 'percent') then
      raise exception 'Choose off, a fixed amount or a percentage.';
    end if;
    if p_value ->> 'mode' = 'fixed' and (jsonb_typeof(p_value -> 'amount') is distinct from 'number'
       or (p_value ->> 'amount')::numeric <> trunc((p_value ->> 'amount')::numeric)
       or (p_value ->> 'amount')::numeric not between 100 and 10000000) then
      raise exception 'The fixed amount must be between INR 1 and INR 1,00,000 (in paise).';
    end if;
    if p_value ->> 'mode' = 'percent' and (jsonb_typeof(p_value -> 'percent') is distinct from 'number'
       or (p_value ->> 'percent')::numeric not between 0.5 and 60) then
      raise exception 'The percentage must be between 0.5 and 60.';
    end if;
    p_value := case p_value ->> 'mode'
      when 'fixed' then jsonb_build_object('mode', 'fixed', 'amount', (p_value ->> 'amount')::bigint)
      when 'percent' then jsonb_build_object('mode', 'percent', 'percent', round((p_value ->> 'percent')::numeric, 2))
      else '{"mode": "off"}'::jsonb end;
  elsif p_key in ('payouts_automatic', 'payouts_paused') then
    if jsonb_typeof(p_value) <> 'boolean' then
      raise exception 'Choose on or off.';
    end if;
  elsif p_key = 'payout_upi_cooling_hours' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 0 and 720
       or (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric) then
      raise exception 'The cooling-off period must be a whole number of hours between 0 and 720.';
    end if;
  elsif p_key = 'payout_min_amount' then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 100 and 10000000
       or (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric) then
      raise exception 'The minimum automatic payout must be between INR 1 and INR 1,00,000 (in paise).';
    end if;
  else
    raise exception 'Unknown setting.';
  end if;
  insert into public.app_settings (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform private.audit('settings.updated', 'app_setting', null, jsonb_build_object('key', p_key, 'value', p_value));
  if p_key = 'payouts_paused' then
    perform private.notify_roles(array['founder', 'manager']::public.app_role[],
      case when p_value = 'true'::jsonb then 'Payouts paused' else 'Payouts resumed' end,
      'Automatic staff payouts were ' || case when p_value = 'true'::jsonb then 'paused' else 'resumed' end || ' by the founder.', '/payouts');
  end if;
end;
$$;

create or replace function private.setting_bool(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value = 'true'::jsonb from public.app_settings where key = p_key), false);
$$;

create or replace function private.setting_int(p_key text, p_default int)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = p_key), p_default);
$$;

-- ---------------------------------------------------------------------------
-- Commission split frozen on new projects
-- ---------------------------------------------------------------------------
alter table public.projects add column if not exists commission_split jsonb
  check (commission_split is null or (
    jsonb_typeof(commission_split) = 'object'
    and (commission_split ->> 'sales')::numeric + (commission_split ->> 'developer')::numeric
        + (commission_split ->> 'manager')::numeric + (commission_split ->> 'company')::numeric = 100));

create or replace function private.default_commission_split()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.commission_split is null then
    new.commission_split := '{"version": 1, "sales": 30, "developer": 25, "manager": 15, "company": 30}'::jsonb;
  end if;
  return new;
end;
$$;
-- Existing rows are untouched (NULL = their original rule).
create trigger projects_default_commission_split before insert on public.projects
  for each row execute function private.default_commission_split();

-- The split is part of the agreement: it changes only with the attribution
-- guard bypass (never through ordinary updates).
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
  return new;
end;
$$;
create trigger projects_commission_split_guard before update of commission_split on public.projects
  for each row execute function private.protect_commission_split();

-- Split projects use the 25% developer share instead of the optional developer rule.
create or replace function private.snapshot_developer_compensation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.commission_split is null and new.developer_id is not null and old.developer_id is null
     and new.developer_compensation is null then
    new.developer_compensation := coalesce(
      (select value from public.app_settings where key = 'developer_compensation'), '{"mode": "off"}'::jsonb);
  end if;
  return new;
end;
$$;

-- Tax-exclusive commission base for a net amount on this project.
create or replace function private.commission_base(p_project_id uuid, p_net bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case when v.total > 0 and v.tax_amount > 0 and v.taxable_amount < v.total
                then round(p_net::numeric * v.taxable_amount / v.total)::bigint end
    from public.quotes q
    join public.quote_versions v on v.quote_id = q.id and v.version = q.accepted_version
    where q.status = 'accepted'
      and (q.project_id = p_project_id or exists (
        select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id))
    order by q.accepted_at desc
    limit 1
  ), p_net);
$$;

-- ---------------------------------------------------------------------------
-- Allocation of every confirmed payment (append-only deltas)
-- ---------------------------------------------------------------------------
create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  project_id uuid not null references public.projects (id) on delete restrict,
  role text not null check (role in ('sales', 'developer', 'manager', 'company', 'tax')),
  rate_percent numeric(5, 2),
  base_amount bigint not null check (base_amount >= 0),
  amount bigint not null check (amount <> 0),
  reason text not null check (reason in ('confirmed', 'refund', 'dispute', 'reinstated')),
  payment_mode public.payment_mode,
  created_at timestamptz not null default now()
);
create index payment_allocations_payment_idx on public.payment_allocations (payment_id, role);
create index payment_allocations_project_idx on public.payment_allocations (project_id, role);
create trigger payment_allocations_immutable before update or delete on public.payment_allocations
  for each row execute function private.prevent_ledger_mutation();
create trigger payment_allocations_no_truncate before truncate on public.payment_allocations
  for each statement execute function private.prevent_ledger_mutation();

revoke all on public.payment_allocations from anon, authenticated;
grant select on public.payment_allocations to authenticated;
grant all on public.payment_allocations to service_role;
alter table public.payment_allocations enable row level security;
create policy payment_allocations_select on public.payment_allocations for select to authenticated
  using (private.current_app_role()::text = 'founder');

-- New ledger kinds: pooled developer / manager shares (signed, project level).
alter table public.earnings_ledger drop constraint if exists earnings_ledger_kind_check;
alter table public.earnings_ledger add constraint earnings_ledger_kind_check check (kind in (
  'commission_earned', 'commission_reversed', 'commission_reinstated', 'developer_earned', 'adjustment',
  'developer_share', 'manager_share'
));

-- Credit pooled developer / manager shares once the project is completed.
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
  if v_project.status <> 'completed' and not exists (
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

create or replace function private.projects_distribute_shares()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.distribute_project_shares(new.id);
  return null;
end;
$$;
create trigger projects_distribute_shares after update of status on public.projects
  for each row when (new.status = 'completed' and old.status is distinct from 'completed' and new.commission_split is not null)
  execute function private.projects_distribute_shares();

-- Replaces the earlier commission sync: legacy projects keep their rule,
-- split projects allocate every confirmed payment to all four parts.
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
begin
  select * into v_payment from public.payments where id = p_payment_id;
  if v_payment.id is null then return; end if;
  select * into v_project from public.projects where id = v_payment.project_id;
  v_split := v_project.commission_split;
  v_net := case when v_payment.status in ('paid', 'refund_pending', 'partially_refunded', 'refunded')
                then greatest(0, v_payment.amount_paid - v_payment.amount_refunded) else 0 end;

  if v_split is not null then
    -- Nothing is allocated before the request is fully paid once.
    if not exists (select 1 from public.payment_allocations where payment_id = p_payment_id)
       and (v_payment.status <> 'paid' or v_payment.amount_paid < v_payment.amount) then
      return;
    end if;
    v_base := private.commission_base(v_project.id, v_net);
    -- Was this payment brought in by an agent? Decided once, at the first
    -- allocation, so a later attribution change never adds a commission to
    -- money that was already split. Direct clients (no agent): the 30% sales
    -- share goes to the founder / company share instead.
    v_has_agent := case when exists (select 1 from public.payment_allocations where payment_id = p_payment_id)
                        then exists (select 1 from public.payment_allocations where payment_id = p_payment_id and role = 'sales')
                        else v_project.referral_agent_id is not null end;
    v_targets := jsonb_build_object(
      'sales', case when v_has_agent then round(v_base * (v_split ->> 'sales')::numeric / 100.0)::bigint else 0 end,
      'developer', round(v_base * (v_split ->> 'developer')::numeric / 100.0)::bigint,
      'manager', round(v_base * (v_split ->> 'manager')::numeric / 100.0)::bigint,
      'tax', v_net - v_base);
    v_targets := v_targets || jsonb_build_object('company',
      v_base - (v_targets ->> 'sales')::bigint - (v_targets ->> 'developer')::bigint - (v_targets ->> 'manager')::bigint);
    v_reason := case
      when v_payment.status = 'disputed' then 'dispute'
      when not exists (select 1 from public.payment_allocations where payment_id = p_payment_id) then 'confirmed'
      else null end;
    foreach v_role in array array['sales', 'developer', 'manager', 'company', 'tax'] loop
      select coalesce(sum(amount), 0) into v_current from public.payment_allocations
      where payment_id = p_payment_id and role = v_role;
      v_delta := (v_targets ->> v_role)::bigint - v_current;
      continue when v_delta = 0;
      insert into public.payment_allocations (payment_id, project_id, role, rate_percent, base_amount, amount, reason, payment_mode)
      values (p_payment_id, v_project.id, v_role, case when v_role = 'tax' then null else (v_split ->> v_role)::numeric end,
              v_base, v_delta, coalesce(v_reason, case when v_delta < 0 then 'refund' else 'reinstated' end), v_payment.mode);
    end loop;

    -- Sales share: credited to the referring agent at once (frozen per payment).
    v_target := (v_targets ->> 'sales')::bigint;
    select * into v_earned from public.earnings_ledger
    where payment_id = p_payment_id and kind = 'commission_earned' order by created_at limit 1;
    if v_earned.id is null then
      if v_has_agent and v_project.referral_agent_id is not null and v_target > 0 then
        insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                            base_amount, rate_percent, amount, currency, payment_mode, note)
        select v_project.referral_agent_id, coalesce(p.role::text, 'sales'), 'commission_earned', v_project.id, v_payment.id,
               v_payment.kind::text, v_base, (v_split ->> 'sales')::numeric, v_target, v_payment.currency, v_payment.mode,
               'Commission on ' || v_payment.reference
        from public.profiles p where p.id = v_project.referral_agent_id
        on conflict do nothing;
        perform private.notify(v_project.referral_agent_id, 'Commission earned',
          private.inr(v_target) || ' on ' || v_payment.reference || ' (' || v_project.title || ').', '/earnings');
        perform private.audit_as(null, 'earnings.commission_earned', 'payment', v_payment.id,
          jsonb_build_object('beneficiary', v_project.referral_agent_id, 'amount', v_target, 'rate', v_split ->> 'sales'));
      end if;
    else
      select coalesce(sum(amount), 0) into v_current from public.earnings_ledger
      where payment_id = p_payment_id and beneficiary_id = v_earned.beneficiary_id and kind like 'commission_%';
      v_delta := v_target - v_current;
      if v_delta <> 0 then
        insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                            base_amount, rate_percent, amount, currency, payment_mode, note)
        values (v_earned.beneficiary_id, v_earned.beneficiary_role,
                case when v_delta < 0 then 'commission_reversed' else 'commission_reinstated' end,
                v_project.id, v_payment.id, v_earned.stage, v_base, v_earned.rate_percent, v_delta, v_earned.currency,
                v_payment.mode,
                case when v_delta < 0 then
                  case when v_payment.status = 'disputed' then 'Held: the customer disputed ' else 'Refund on ' end
                else 'Reinstated: ' end || v_payment.reference);
        perform private.notify(v_earned.beneficiary_id,
          case when v_delta < 0 then 'Commission reversed' else 'Commission reinstated' end,
          private.inr(abs(v_delta)) || ' on ' || v_payment.reference || '.', '/earnings');
        perform private.audit_as(null, case when v_delta < 0 then 'earnings.commission_reversed' else 'earnings.commission_reinstated' end,
          'payment', v_payment.id, jsonb_build_object('beneficiary', v_earned.beneficiary_id, 'amount', v_delta, 'status', v_payment.status));
      end if;
    end if;

    -- Developer / manager shares follow the pool once the project is completed.
    perform private.distribute_project_shares(v_project.id);
    return;
  end if;

  -- ---- Legacy projects (created before the split): agent commission only ----
  select * into v_earned from public.earnings_ledger
  where payment_id = p_payment_id and kind = 'commission_earned'
  order by created_at limit 1;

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
  where payment_id = p_payment_id and beneficiary_id = v_earned.beneficiary_id and kind like 'commission_%';
  v_delta := v_target - v_current;
  if v_delta = 0 then return; end if;

  insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, payment_id, stage,
                                      base_amount, rate_percent, amount, currency, payment_mode, note)
  values (v_earned.beneficiary_id, v_earned.beneficiary_role,
          case when v_delta < 0 then 'commission_reversed' else 'commission_reinstated' end,
          v_earned.project_id, v_payment.id, v_earned.stage, v_net, v_earned.rate_percent, v_delta, v_earned.currency,
          v_payment.mode,
          case when v_delta < 0 then
            case when v_payment.status = 'disputed' then 'Held: the customer disputed ' else 'Refund on ' end
          else 'Reinstated: ' end || v_payment.reference);
  perform private.notify(v_earned.beneficiary_id,
    case when v_delta < 0 then 'Commission reversed' else 'Commission reinstated' end,
    private.inr(abs(v_delta)) || ' on ' || v_payment.reference || '.', '/earnings');
  perform private.audit_as(null, case when v_delta < 0 then 'earnings.commission_reversed' else 'earnings.commission_reinstated' end,
    'payment', v_payment.id, jsonb_build_object('beneficiary', v_earned.beneficiary_id, 'amount', v_delta, 'status', v_payment.status));
end;
$$;

-- ---------------------------------------------------------------------------
-- UPI payout destinations (extends payout_accounts)
-- ---------------------------------------------------------------------------
drop function if exists public.set_payout_account(uuid, text, text);

alter table public.payout_accounts alter column razorpayx_fund_account_id drop not null;
alter table public.payout_accounts
  add column if not exists upi_id text check (upi_id is null or upi_id ~ '^[a-z0-9._-]{2,100}@[a-z][a-z0-9.-]{1,63}$'),
  add column if not exists account_name text check (account_name is null or char_length(account_name) between 2 and 120),
  add column if not exists status text not null default 'unverified'
    check (status in ('unverified', 'pending_approval', 'verified', 'rejected')),
  add column if not exists status_note text check (status_note is null or char_length(status_note) <= 1000),
  add column if not exists verification_method text
    check (verification_method is null or verification_method in ('founder_manual', 'razorpayx_validation')),
  add column if not exists verified_by uuid references public.profiles (id),
  add column if not exists verified_at timestamptz,
  add column if not exists razorpayx_contact_id text check (razorpayx_contact_id is null or razorpayx_contact_id ~ '^cont_[A-Za-z0-9]{6,40}$'),
  add column if not exists validation_id text check (validation_id is null or char_length(validation_id) <= 60),
  add column if not exists validated_name text check (validated_name is null or char_length(validated_name) <= 200),
  add column if not exists changed_at timestamptz,
  add column if not exists cooling_off_until timestamptz;

drop policy if exists payout_accounts_select on public.payout_accounts;
-- Each person sees only their own destination; the founder sees all. Managers do not.
create policy payout_accounts_select on public.payout_accounts for select to authenticated
  using (profile_id = auth.uid() or private.current_app_role()::text = 'founder');

create or replace function private.mask_upi(p_upi text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_upi is null then null
    else left(split_part(p_upi, '@', 1), 2) || repeat('*', greatest(char_length(split_part(p_upi, '@', 1)) - 2, 1))
         || '@' || split_part(p_upi, '@', 2) end;
$$;

-- Why a person cannot be paid right now (NULL = eligible).
create or replace function private.payout_hold_reason(p_profile_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.id is null then 'Unknown person'
    when a.profile_id is null or a.upi_id is null then 'No UPI ID added'
    when a.status = 'rejected' then 'UPI ID was rejected — add a correct one'
    when a.status <> 'verified' then 'UPI ID not verified yet'
    when a.cooling_off_until is not null and a.cooling_off_until > now() then
      'UPI ID changed recently — waiting until ' || to_char(a.cooling_off_until at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') || ' IST'
    else null end
  from (select p_profile_id as id) x
  left join public.profiles p on p.id = x.id
  left join public.payout_accounts a on a.profile_id = x.id;
$$;

-- Staff: add or change their own UPI ID. The caller must confirm the warning.
create or replace function public.set_my_payout_upi(p_upi_id text, p_account_name text, p_confirmed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  v_me uuid := auth.uid();
  v_upi text := lower(trim(coalesce(p_upi_id, '')));
  v_name text := nullif(trim(coalesce(p_account_name, '')), '');
  v_old public.payout_accounts;
  v_hours int := private.setting_int('payout_upi_cooling_hours', 24);
begin
  if p_confirmed is distinct from true then
    raise exception 'Please read the warning and confirm that the UPI ID is correct and belongs to you.';
  end if;
  if v_upi !~ '^[a-z0-9._-]{2,100}@[a-z][a-z0-9.-]{1,63}$' then
    raise exception 'Enter a UPI ID like name@bank (letters, numbers, dot, dash or underscore before the @).';
  end if;
  if v_name is null or char_length(v_name) not between 2 and 120 then
    raise exception 'Enter the account holder name exactly as your bank shows it.';
  end if;
  select * into v_old from public.payout_accounts where profile_id = v_me for update;
  if v_old.profile_id is not null and v_old.upi_id = v_upi then
    if v_old.account_name is distinct from v_name then
      update public.payout_accounts set account_name = v_name, updated_by = v_me, updated_at = now() where profile_id = v_me;
      perform private.audit('payout_destination.name_changed', 'profile', v_me, '{}'::jsonb);
    end if;
    return;
  end if;

  insert into public.payout_accounts (profile_id, upi_id, account_name, status, status_note, verification_method,
    verified_by, verified_at, razorpayx_fund_account_id, razorpayx_contact_id, validation_id, validated_name,
    changed_at, cooling_off_until, label, updated_by, updated_at)
  values (v_me, v_upi, v_name, 'unverified', null, null, null, null, null, null, null, null,
    now(), case when v_old.upi_id is not null then now() + make_interval(hours => v_hours) end,
    left(private.mask_upi(v_upi), 60), v_me, now())
  on conflict (profile_id) do update set
    upi_id = excluded.upi_id, account_name = excluded.account_name, status = 'unverified', status_note = null,
    verification_method = null, verified_by = null, verified_at = null, razorpayx_fund_account_id = null,
    razorpayx_contact_id = null, validation_id = null, validated_name = null, changed_at = now(),
    cooling_off_until = excluded.cooling_off_until, label = excluded.label, updated_by = v_me, updated_at = now();

  -- Masked values only: the audit log never holds full UPI IDs.
  perform private.audit(case when v_old.upi_id is null then 'payout_destination.added' else 'payout_destination.changed' end,
    'profile', v_me, jsonb_build_object('from', private.mask_upi(v_old.upi_id), 'to', private.mask_upi(v_upi)));
  insert into public.notifications (user_id, title, body, link)
  values (v_me, 'Payout UPI ID ' || case when v_old.upi_id is null then 'added' else 'changed' end,
    'Payouts to ' || private.mask_upi(v_upi) || ' start after verification. If you did not make this change, tell the founder now.', '/settings');
  perform private.notify_roles(array['founder']::public.app_role[], 'UPI ID needs verification',
    (select full_name from public.profiles where id = v_me) || ' ' ||
    case when v_old.upi_id is null then 'added' else 'changed' end || ' their payout UPI ID.', '/payouts#destinations');
end;
$$;

-- Founder: approve (after RazorpayX validation or a confirmed manual check) or reject.
create or replace function public.review_payout_destination(p_profile_id uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_acc public.payout_accounts;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform private.require_role(array['founder']::public.app_role[]);
  if p_profile_id = auth.uid() then
    raise exception 'You cannot verify your own payout destination.' using errcode = '42501';
  end if;
  select * into v_acc from public.payout_accounts where profile_id = p_profile_id for update;
  if v_acc.profile_id is null or v_acc.upi_id is null then
    raise exception 'This person has not added a UPI ID.';
  end if;
  if v_acc.status not in ('unverified', 'pending_approval') then
    raise exception 'Only an unverified UPI ID can be reviewed.';
  end if;
  if v_note is null or char_length(v_note) < 10 or char_length(v_note) > 1000 then
    raise exception 'Write how you checked it (at least 10 characters), e.g. "RazorpayX name matches" or "INR 1 test received".';
  end if;
  if p_approve then
    update public.payout_accounts set status = 'verified', status_note = v_note, verified_by = auth.uid(), verified_at = now(),
      verification_method = case when v_acc.validated_name is not null then 'razorpayx_validation' else 'founder_manual' end
    where profile_id = p_profile_id;
  else
    update public.payout_accounts set status = 'rejected', status_note = v_note, razorpayx_fund_account_id = null
    where profile_id = p_profile_id;
  end if;
  perform private.audit(case when p_approve then 'payout_destination.verified' else 'payout_destination.rejected' end,
    'profile', p_profile_id, jsonb_build_object('upi', private.mask_upi(v_acc.upi_id), 'note', v_note));
  perform private.notify(p_profile_id, case when p_approve then 'UPI ID verified' else 'UPI ID rejected' end,
    case when p_approve then 'Payouts can now be sent to ' || private.mask_upi(v_acc.upi_id) || '.'
         else 'Please check and add your UPI ID again: ' || v_note end, '/settings');
end;
$$;

-- Service role: result of a RazorpayX contact / fund account / VPA validation.
create or replace function public.record_upi_validation(
  p_profile_id uuid, p_upi_id text, p_contact_id text, p_fund_account_id text,
  p_validation_id text, p_account_status text, p_registered_name text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_acc public.payout_accounts;
begin
  select * into v_acc from public.payout_accounts where profile_id = p_profile_id for update;
  -- The person changed the UPI ID meanwhile: ignore the stale result.
  if v_acc.profile_id is null or v_acc.upi_id is distinct from lower(trim(p_upi_id)) or v_acc.status = 'verified' then
    return 'ignored';
  end if;
  update public.payout_accounts set
    razorpayx_contact_id = coalesce(p_contact_id, razorpayx_contact_id),
    razorpayx_fund_account_id = coalesce(p_fund_account_id, razorpayx_fund_account_id),
    validation_id = coalesce(p_validation_id, validation_id),
    validated_name = case when p_account_status = 'active' then left(p_registered_name, 200) else validated_name end,
    status = case when p_account_status = 'active' then 'pending_approval'
                  when p_account_status = 'invalid' then 'rejected' else status end,
    status_note = case when p_account_status = 'invalid' then 'RazorpayX reported this UPI ID as invalid.' else status_note end
  where profile_id = p_profile_id;
  perform private.audit_as(null, 'payout_destination.validated', 'profile', p_profile_id,
    jsonb_build_object('account_status', coalesce(p_account_status, 'pending'), 'upi', private.mask_upi(v_acc.upi_id)));
  if p_account_status = 'invalid' then
    perform private.notify(p_profile_id, 'UPI ID could not be verified', 'RazorpayX reported it as invalid. Please check it.', '/settings');
  end if;
  return coalesce(p_account_status, 'pending');
end;
$$;

-- ---------------------------------------------------------------------------
-- Payouts: eligibility, automatic creation, reconciliation
-- ---------------------------------------------------------------------------
alter table public.payouts alter column requested_by drop not null;
alter table public.payouts
  add column if not exists automatic boolean not null default false,
  add column if not exists destination_label text check (destination_label is null or char_length(destination_label) <= 300),
  add column if not exists provider_attempted_at timestamptz,
  add column if not exists needs_reconciliation boolean not null default false,
  add column if not exists reconciliation_note text check (reconciliation_note is null or char_length(reconciliation_note) <= 500);
alter table public.payouts add constraint payouts_requester_or_automatic check (requested_by is not null or automatic);

drop function if exists public.get_payout_balances();
-- Everyone's balance (internal; the public wrapper below filters by caller).
create function private.payout_balances()
returns table (beneficiary_id uuid, full_name text, role text, ready bigint, on_hold bigint, in_payout bigint, paid bigint,
               hold_reason text, destination_status text)
language sql
stable
security definer
set search_path = ''
as $$
  with hold as (
    select make_interval(days => private.setting_int('payout_hold_days', 7)) as d
  ), e as (
    select l.*, i.payout_id, p.status as payout_status
    from public.earnings_ledger l
    left join public.payout_items i on i.ledger_entry_id = l.id and i.released_at is null
    left join public.payouts p on p.id = i.payout_id
  )
  select e.beneficiary_id, pr.full_name, pr.role::text,
    coalesce(sum(e.amount) filter (where e.payout_id is null and (e.amount < 0 or e.created_at <= now() - (select d from hold))), 0)::bigint,
    coalesce(sum(e.amount) filter (where e.payout_id is null and e.amount > 0 and e.created_at > now() - (select d from hold)), 0)::bigint,
    coalesce(sum(e.amount) filter (where e.payout_status in ('pending_review', 'approved', 'queued', 'processing', 'disputed')), 0)::bigint,
    coalesce(sum(e.amount) filter (where e.payout_status = 'paid'), 0)::bigint,
    private.payout_hold_reason(e.beneficiary_id),
    coalesce((select a.status from public.payout_accounts a where a.profile_id = e.beneficiary_id and a.upi_id is not null), 'missing')
  from e join public.profiles pr on pr.id = e.beneficiary_id
  group by e.beneficiary_id, pr.full_name, pr.role
  order by 4 desc;
$$;

create function public.get_payout_balances()
returns table (beneficiary_id uuid, full_name text, role text, ready bigint, on_hold bigint, in_payout bigint, paid bigint,
               hold_reason text, destination_status text)
language sql
stable
security definer
set search_path = ''
as $$
  select * from private.payout_balances() b
  where private.is_manager_or_founder() or b.beneficiary_id = auth.uid();
$$;

-- Shared by manual and automatic payouts: reserve everything ready for one person.
create or replace function private.reserve_payout(p_beneficiary_id uuid, p_requested_by uuid, p_note text, p_automatic boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hold interval := make_interval(days => private.setting_int('payout_hold_days', 7));
  v_reason text := private.payout_hold_reason(p_beneficiary_id);
  v_total bigint;
  v_id uuid;
begin
  if v_reason is not null then
    raise exception 'Payout held: %. The money stays recorded as owed.', v_reason;
  end if;
  perform pg_advisory_xact_lock(hashtext('payout:' || p_beneficiary_id::text));
  if exists (select 1 from public.payouts where beneficiary_id = p_beneficiary_id
             and status in ('pending_review', 'approved', 'queued', 'processing')) then
    raise exception 'This person already has a payout in progress. Finish or cancel it first.';
  end if;
  insert into public.payouts (beneficiary_id, amount, note, requested_by, automatic, status, destination_label)
  values (p_beneficiary_id, 1, left(nullif(trim(coalesce(p_note, '')), ''), 1000), p_requested_by, p_automatic,
          case when p_automatic then 'approved' else 'pending_review' end,
          (select private.mask_upi(upi_id) from public.payout_accounts where profile_id = p_beneficiary_id))
  returning id into v_id;
  insert into public.payout_items (payout_id, ledger_entry_id, amount)
  select v_id, l.id, l.amount from public.earnings_ledger l
  where l.beneficiary_id = p_beneficiary_id
    and (l.amount < 0 or l.created_at <= now() - v_hold)
    and not exists (select 1 from public.payout_items i where i.ledger_entry_id = l.id and i.released_at is null);
  select coalesce(sum(amount), 0) into v_total from public.payout_items where payout_id = v_id;
  if v_total <= 0 then
    raise exception 'Nothing is ready to pay yet (new earnings wait % days for refunds).', extract(day from v_hold);
  end if;
  update public.payouts set amount = v_total where id = v_id;
  return v_id;
end;
$$;

create or replace function public.create_payout(p_beneficiary_id uuid, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.require_role(array['founder', 'manager']::public.app_role[]);
  v_id uuid;
  v_amount bigint;
begin
  if p_beneficiary_id = auth.uid() and v_role <> 'founder' then
    raise exception 'You cannot prepare a payout for yourself. Ask the founder.' using errcode = '42501';
  end if;
  v_id := private.reserve_payout(p_beneficiary_id, auth.uid(), p_note, false);
  select amount into v_amount from public.payouts where id = v_id;
  perform private.audit('payout.requested', 'payout', v_id, jsonb_build_object('beneficiary', p_beneficiary_id, 'amount', v_amount));
  perform private.notify_roles(array['founder']::public.app_role[], 'Payout waiting for approval',
    private.inr(v_amount) || ' prepared for approval.', '/payouts/' || v_id);
  return v_id;
end;
$$;

-- Founder: record a manual transfer — only to the verified destination.
create or replace function public.record_manual_payout(p_payout_id uuid, p_external_reference text, p_paid_on date, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
  v_ref text := upper(regexp_replace(coalesce(p_external_reference, ''), '\s', '', 'g'));
  v_reason text;
begin
  perform private.require_role(array['founder']::public.app_role[]);
  v_payout := private.lock_payout(p_payout_id);
  if v_payout.status <> 'approved' or v_payout.method <> 'manual' then
    raise exception 'Only an approved manual payout can be recorded as paid.';
  end if;
  v_reason := private.payout_hold_reason(v_payout.beneficiary_id);
  if v_reason is not null then
    raise exception 'Payout held: %. Do not send money until the UPI ID is verified.', v_reason;
  end if;
  if v_ref !~ '^[A-Z0-9/_-]{4,100}$' then
    raise exception 'Enter the bank or UPI transaction reference (UTR).';
  end if;
  if p_paid_on is null or p_paid_on > current_date or p_paid_on < current_date - 60 then
    raise exception 'Enter the date the money was sent (within the last 60 days).';
  end if;
  if exists (select 1 from public.payouts where external_reference = v_ref) then
    raise exception 'That transaction reference is already recorded on another payout.';
  end if;
  update public.payouts set status = 'paid', external_reference = v_ref, paid_on = p_paid_on, paid_at = now(),
    note = coalesce(nullif(trim(coalesce(p_note, '')), ''), note)
  where id = p_payout_id;
  perform private.audit('payout.paid', 'payout', p_payout_id,
    jsonb_build_object('amount', v_payout.amount, 'method', 'manual', 'paid_on', p_paid_on));
  perform private.notify(v_payout.beneficiary_id, 'Payout sent', private.inr(v_payout.amount) || ' was sent on ' || p_paid_on || '.', '/earnings');
end;
$$;

-- Service role: reserve automatic payouts for everyone eligible. Returns their ids.
create or replace function public.prepare_automatic_payouts()
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := array[]::uuid[];
  v_min bigint := private.setting_int('payout_min_amount', 10000);
  v_person record;
begin
  if not private.setting_bool('payouts_automatic') or private.setting_bool('payouts_paused') then
    return v_ids;
  end if;
  for v_person in
    select b.beneficiary_id from private.payout_balances() b
    join public.profiles p on p.id = b.beneficiary_id
    join public.payout_accounts a on a.profile_id = b.beneficiary_id
    where b.ready >= v_min and b.in_payout = 0 and b.hold_reason is null
      and a.razorpayx_fund_account_id is not null and p.role::text in ('sales', 'manager', 'developer')
  loop
    begin
      v_ids := v_ids || private.reserve_payout(v_person.beneficiary_id, null, 'Automatic payout', true);
      perform private.audit_as(null, 'payout.auto_created', 'payout', v_ids[array_length(v_ids, 1)],
        jsonb_build_object('beneficiary', v_person.beneficiary_id));
    exception when others then
      -- Someone not ready after all (e.g. a concurrent change): skip them this run.
      null;
    end;
  end loop;
  return v_ids;
end;
$$;

-- Service role: reserve the payout for RazorpayX. Founder button (p_actor) or automatic job (NULL).
drop function if exists public.queue_provider_payout(uuid, uuid);
create function public.queue_provider_payout(p_payout_id uuid, p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
  v_account public.payout_accounts;
  v_reason text;
begin
  v_payout := private.lock_payout(p_payout_id);
  if p_actor is null then
    if not v_payout.automatic then
      raise exception 'Only the founder can send this payout.' using errcode = '42501';
    end if;
  elsif not exists (select 1 from public.profiles where id = p_actor and role = 'founder' and is_active) then
    raise exception 'Only the founder can send payouts.' using errcode = '42501';
  end if;
  if private.setting_bool('payouts_paused') then
    raise exception 'Payouts are paused by the founder.';
  end if;
  if v_payout.status <> 'approved' or v_payout.method <> 'manual' then
    raise exception 'Only an approved payout that has not been sent can be queued.';
  end if;
  v_reason := private.payout_hold_reason(v_payout.beneficiary_id);
  if v_reason is not null then
    raise exception 'Payout held: %.', v_reason;
  end if;
  select * into v_account from public.payout_accounts where profile_id = v_payout.beneficiary_id;
  if v_account.razorpayx_fund_account_id is null then
    raise exception 'Validate this UPI ID with RazorpayX first (no fund account yet).';
  end if;
  update public.payouts set status = 'queued', method = 'razorpayx', provider_attempted_at = now(),
    destination_label = private.mask_upi(v_account.upi_id)
  where id = p_payout_id;
  perform private.audit_as(p_actor, 'payout.queued', 'payout', p_payout_id,
    jsonb_build_object('amount', v_payout.amount, 'automatic', v_payout.automatic));
  return jsonb_build_object('reference', v_payout.reference, 'amount', v_payout.amount, 'currency', v_payout.currency,
                            'fund_account_id', v_account.razorpayx_fund_account_id);
end;
$$;

-- Service role: the outcome of a transfer request is unknown — never resend blindly.
create or replace function public.flag_payout_reconciliation(p_reference text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
begin
  select * into v_payout from public.payouts where reference = p_reference for update;
  if v_payout.id is null or v_payout.status not in ('queued', 'processing') then return; end if;
  update public.payouts set needs_reconciliation = true, reconciliation_note = left(coalesce(p_note, 'Outcome unknown'), 500)
  where id = v_payout.id;
  perform private.audit_as(null, 'payout.needs_reconciliation', 'payout', v_payout.id, jsonb_build_object('note', left(p_note, 200)));
  perform private.notify_roles(array['founder']::public.app_role[], 'Payout needs a status check',
    v_payout.reference || ': ' || left(coalesce(p_note, 'outcome unknown'), 200), '/payouts/' || v_payout.id);
end;
$$;

-- Service role: provider status (API response, verified webhook or reconciliation).
create or replace function public.apply_payout_event(p_reference text, p_provider_payout_id text, p_provider_status text, p_failure text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
  v_next text := case
    when p_provider_status in ('queued', 'pending', 'processing') then 'processing'
    when p_provider_status = 'processed' then 'paid'
    when p_provider_status = 'reversed' then 'reversed'
    when p_provider_status in ('failed', 'rejected', 'cancelled') then 'failed'
  end;
begin
  select * into v_payout from public.payouts where reference = p_reference for update;
  if v_payout.id is null or v_payout.method <> 'razorpayx' then
    return 'ignored';
  end if;
  if v_payout.provider_payout_id is not null and p_provider_payout_id is distinct from v_payout.provider_payout_id then
    perform private.audit_as(null, 'payout.provider_mismatch', 'payout', v_payout.id,
      jsonb_build_object('provider_payout_id', p_provider_payout_id));
    return 'ignored';
  end if;
  if v_next is null then
    -- Unknown provider status: keep the payout as it is and ask for a check.
    update public.payouts set needs_reconciliation = true,
      reconciliation_note = left('Unknown RazorpayX status: ' || coalesce(p_provider_status, 'none'), 500),
      provider_payout_id = coalesce(provider_payout_id, p_provider_payout_id)
    where id = v_payout.id;
    return 'unknown';
  end if;
  if v_next = v_payout.status
     or (v_payout.status = 'paid' and v_next <> 'reversed')
     or v_payout.status in ('failed', 'reversed', 'cancelled')
     or (v_payout.status = 'processing' and v_next = 'processing') then
    update public.payouts set provider_payout_id = coalesce(provider_payout_id, p_provider_payout_id),
      needs_reconciliation = false, reconciliation_note = null
    where id = v_payout.id;
    return 'no_change';
  end if;
  update public.payouts set status = v_next, provider_payout_id = coalesce(provider_payout_id, p_provider_payout_id),
    needs_reconciliation = false, reconciliation_note = null,
    paid_at = case when v_next = 'paid' then now() else paid_at end,
    paid_on = case when v_next = 'paid' then current_date else paid_on end,
    closed_reason = case when v_next in ('failed', 'reversed') then left(coalesce(p_failure, 'Reported by RazorpayX'), 1000) else closed_reason end
  where id = v_payout.id;
  if v_next in ('failed', 'reversed') then
    perform private.release_payout_items(v_payout.id);
    perform private.notify_roles(array['founder']::public.app_role[], 'Payout ' || v_next,
      v_payout.reference || ': ' || coalesce(p_failure, 'reported by RazorpayX') || '.', '/payouts/' || v_payout.id);
    perform private.notify(v_payout.beneficiary_id, 'Payout ' || v_next,
      private.inr(v_payout.amount) || ' did not reach you. It stays on your balance; the founder will check.', '/earnings');
  elsif v_next = 'processing' then
    perform private.notify(v_payout.beneficiary_id, 'Payout on its way', private.inr(v_payout.amount) || ' is being processed.', '/earnings');
  elsif v_next = 'paid' then
    perform private.notify(v_payout.beneficiary_id, 'Payout sent', private.inr(v_payout.amount) || ' was sent.', '/earnings');
  end if;
  perform private.audit_as(null, 'payout.provider_' || v_next, 'payout', v_payout.id,
    jsonb_build_object('provider_status', p_provider_status));
  return v_next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Read models
-- ---------------------------------------------------------------------------
-- Founder: where every rupee of confirmed customer money is allocated.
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
    where p.commission_split is not null and l.kind like 'commission_%'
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
      'manager', coalesce((select unclaimed from role_totals where role = 'manager'), 0)),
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

-- Developer / manager: shares waiting for the project to be completed.
create or replace function public.get_my_pending_shares()
returns table (project_id uuid, reference text, title text, role text, amount bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.reference, p.title, a.role, sum(a.amount)::bigint
  from public.payment_allocations a
  join public.projects p on p.id = a.project_id
  where a.role in ('developer', 'manager')
    and p.status <> 'completed'
    and not exists (select 1 from public.earnings_ledger l where l.project_id = p.id and l.kind = a.role || '_share')
    and ((a.role = 'developer' and auth.uid() in (p.developer_id, p.co_developer_id))
      or (a.role = 'manager' and p.manager_id = auth.uid() and private.current_app_role()::text = 'manager'))
  group by p.id, p.reference, p.title, a.role
  having sum(a.amount) <> 0;
$$;

revoke all on function private.setting_bool(text), private.setting_int(text, int), private.commission_base(uuid, bigint),
  private.distribute_project_shares(uuid), private.payout_hold_reason(uuid), private.reserve_payout(uuid, uuid, text, boolean),
  private.mask_upi(text), private.payout_balances() from public;
revoke all on function public.set_my_payout_upi(text, text, boolean) from public, anon;
revoke all on function public.review_payout_destination(uuid, boolean, text) from public, anon;
revoke all on function public.get_payout_balances() from public, anon;
revoke all on function public.get_commission_summary() from public, anon;
revoke all on function public.get_my_pending_shares() from public, anon;
revoke all on function public.record_upi_validation(uuid, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.prepare_automatic_payouts() from public, anon, authenticated;
revoke all on function public.queue_provider_payout(uuid, uuid) from public, anon, authenticated;
revoke all on function public.flag_payout_reconciliation(text, text) from public, anon, authenticated;
revoke all on function public.apply_payout_event(text, text, text, text) from public, anon, authenticated;
grant execute on function public.set_my_payout_upi(text, text, boolean) to authenticated;
grant execute on function public.review_payout_destination(uuid, boolean, text) to authenticated;
grant execute on function public.get_payout_balances() to authenticated;
grant execute on function public.get_commission_summary() to authenticated;
grant execute on function public.get_my_pending_shares() to authenticated;
grant execute on function public.record_upi_validation(uuid, text, text, text, text, text, text) to service_role;
grant execute on function public.prepare_automatic_payouts() to service_role;
grant execute on function public.queue_provider_payout(uuid, uuid) to service_role;
grant execute on function public.flag_payout_reconciliation(text, text) to service_role;
grant execute on function public.apply_payout_event(text, text, text, text) to service_role;
