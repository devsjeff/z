-- ZEP: earnings ledger (sales commission, developer compensation) and
-- founder-controlled payouts.
--
-- Policy (documented in docs/PAYMENTS.md):
-- * Commission is EARNED only when the provider confirms a collection: the
--   trigger below reacts to payments.status / amount_paid / amount_refunded,
--   which only apply_payment_event (verified webhook, provider reconciliation
--   or labelled simulation) can change. Unpaid, partial or failed payments
--   earn nothing.
-- * The rate is the project's frozen commission_percent (30% by default when
--   the project was created). The earning entry stores the base amount and
--   rate; later reversals use the same rate.
-- * Exactly once: one 'commission_earned' row per (payment, beneficiary),
--   enforced by a unique index. Refunds and disputes write
--   'commission_reversed' rows for the difference; a won dispute writes
--   'commission_reinstated'. Replaying the same provider event changes nothing.
-- * Developer compensation is OFF until the founder configures it
--   (app_settings.developer_compensation). The rule is snapshotted on the
--   project when the lead developer is first assigned and paid out on
--   completion (split equally with a co-developer).
-- * The ledger is append-only. Corrections are founder adjustments with a
--   reason, never edits.
-- * Payouts: pending_review -> approved -> (queued -> processing ->) paid,
--   plus cancelled / failed / reversed / disputed. Only the founder approves,
--   records or cancels a payout. Manual payouts (bank transfer recorded with
--   its UTR) are the default; RazorpayX is a server feature flag
--   (PAYOUTS_MODE=razorpayx) and its results arrive only from the provider.
-- * Staff see only their own ledger rows and payouts; founder and managers see
--   everything; clients see nothing.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
alter table public.app_settings drop constraint if exists app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check check (key in (
  'agency_name', 'default_deadline_days', 'default_currency', 'default_priority',
  'agent_commission_percent', 'direct_discount_percent', 'developer_capacity',
  'payout_hold_days', 'developer_compensation'
));
insert into public.app_settings (key, value) values
  ('payout_hold_days', '7'::jsonb),
  ('developer_compensation', '{"mode": "off"}'::jsonb)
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
  else
    raise exception 'Unknown setting.';
  end if;
  insert into public.app_settings (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform private.audit('settings.updated', 'app_setting', null, jsonb_build_object('key', p_key, 'value', p_value));
end;
$$;

create or replace function private.inr(p_paise bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'INR ' || to_char(p_paise / 100.0, 'FM999999999990.00');
$$;

-- ---------------------------------------------------------------------------
-- Ledger
-- ---------------------------------------------------------------------------
create table public.earnings_ledger (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('ERN'),
  beneficiary_id uuid not null references public.profiles (id) on delete restrict,
  beneficiary_role text not null check (beneficiary_role in ('sales', 'manager', 'founder', 'developer')),
  kind text not null check (kind in (
    'commission_earned', 'commission_reversed', 'commission_reinstated', 'developer_earned', 'adjustment'
  )),
  project_id uuid not null references public.projects (id) on delete restrict,
  payment_id uuid references public.payments (id) on delete restrict,
  stage text check (stage is null or stage in ('advance', 'milestone', 'final', 'other', 'completion')),
  base_amount bigint not null default 0 check (base_amount >= 0),
  rate_percent numeric(5, 2) check (rate_percent is null or rate_percent between 0 and 100),
  amount bigint not null check (amount <> 0),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  payment_mode public.payment_mode,
  note text check (note is null or char_length(note) <= 1000),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check ((kind like 'commission_%') = (payment_id is not null)),
  check (kind <> 'commission_earned' or amount > 0),
  check (kind <> 'commission_reversed' or amount < 0),
  check (kind <> 'adjustment' or note is not null)
);
create unique index earnings_ledger_commission_once
  on public.earnings_ledger (payment_id, beneficiary_id) where kind = 'commission_earned';
create unique index earnings_ledger_developer_once
  on public.earnings_ledger (project_id, beneficiary_id) where kind = 'developer_earned';
create index earnings_ledger_beneficiary_idx on public.earnings_ledger (beneficiary_id, created_at desc);
create index earnings_ledger_project_idx on public.earnings_ledger (project_id);

create or replace function private.prevent_ledger_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The earnings ledger is append-only. Record an adjustment instead.' using errcode = '42501';
end;
$$;
create trigger earnings_ledger_immutable before update or delete on public.earnings_ledger
  for each row execute function private.prevent_ledger_mutation();
create trigger earnings_ledger_no_truncate before truncate on public.earnings_ledger
  for each statement execute function private.prevent_ledger_mutation();

-- Keep a payment's commission equal to its rate x the money we actually kept.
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
  v_target bigint;
  v_current bigint;
  v_delta bigint;
begin
  select * into v_payment from public.payments where id = p_payment_id;
  if v_payment.id is null then return; end if;
  -- Money we keep from this request. A dispute holds the commission (0) until it is won.
  v_net := case when v_payment.status in ('paid', 'refund_pending', 'partially_refunded', 'refunded')
                then greatest(0, v_payment.amount_paid - v_payment.amount_refunded) else 0 end;

  select * into v_earned from public.earnings_ledger
  where payment_id = p_payment_id and kind = 'commission_earned'
  order by created_at limit 1;

  if v_earned.id is null then
    -- First provider-confirmed full collection for this request.
    if v_payment.status <> 'paid' or v_payment.amount_paid < v_payment.amount then return; end if;
    select * into v_project from public.projects where id = v_payment.project_id;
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

create or replace function private.payments_sync_earnings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_payment_commission(new.id);
  return null;
end;
$$;
create trigger payments_sync_earnings
  after update of status, amount_paid, amount_refunded on public.payments
  for each row
  when (old.status is distinct from new.status or old.amount_paid is distinct from new.amount_paid
        or old.amount_refunded is distinct from new.amount_refunded)
  execute function private.payments_sync_earnings();

-- ---------------------------------------------------------------------------
-- Developer compensation (off until the founder configures it)
-- ---------------------------------------------------------------------------
alter table public.projects add column if not exists developer_compensation jsonb;

create or replace function private.snapshot_developer_compensation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.developer_id is not null and old.developer_id is null and new.developer_compensation is null then
    new.developer_compensation := coalesce(
      (select value from public.app_settings where key = 'developer_compensation'), '{"mode": "off"}'::jsonb);
  end if;
  return new;
end;
$$;
create trigger projects_snapshot_developer_compensation before update of developer_id on public.projects
  for each row execute function private.snapshot_developer_compensation();

create or replace function private.earn_developer_compensation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rule jsonb := new.developer_compensation;
  v_base bigint := private.project_paid_total(new.id);
  v_total bigint;
  v_devs uuid[];
  v_share bigint;
  v_rest bigint;
  v_i int;
begin
  if v_rule is null or v_rule ->> 'mode' not in ('fixed', 'percent') or new.developer_id is null then
    return null;
  end if;
  v_total := case v_rule ->> 'mode'
    when 'fixed' then (v_rule ->> 'amount')::bigint
    else round(v_base * (v_rule ->> 'percent')::numeric / 100.0)::bigint end;
  if v_total <= 0 then return null; end if;
  v_devs := array_remove(array[new.developer_id, new.co_developer_id], null);
  v_share := v_total / array_length(v_devs, 1);
  v_rest := v_total - v_share * array_length(v_devs, 1);
  for v_i in 1 .. array_length(v_devs, 1) loop
    insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, stage, base_amount,
                                        rate_percent, amount, note)
    values (v_devs[v_i], 'developer', 'developer_earned', new.id, 'completion', v_base,
            case when v_rule ->> 'mode' = 'percent' then (v_rule ->> 'percent')::numeric end,
            v_share + case when v_i = 1 then v_rest else 0 end,
            'Delivery of ' || new.title || case when array_length(v_devs, 1) > 1 then ' (shared)' else '' end)
    on conflict do nothing;
    perform private.notify(v_devs[v_i], 'Delivery payment earned',
      private.inr(v_share + case when v_i = 1 then v_rest else 0 end) || ' for ' || new.title || '.', '/earnings');
  end loop;
  perform private.audit_as(null, 'earnings.developer_earned', 'project', new.id,
    jsonb_build_object('developers', to_jsonb(v_devs), 'amount', v_total, 'rule', v_rule));
  return null;
end;
$$;
create trigger projects_earn_developer_compensation after update of status on public.projects
  for each row when (new.status = 'completed' and old.status is distinct from 'completed')
  execute function private.earn_developer_compensation();

-- Founder: correct the ledger with a reason (e.g. after an attribution change).
create or replace function public.add_earnings_adjustment(p_beneficiary_id uuid, p_project_id uuid, p_amount bigint, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_role text;
  v_id uuid;
begin
  perform private.require_role(array['founder']::public.app_role[]);
  select role::text into v_role from public.profiles where id = p_beneficiary_id;
  if v_role is null or v_role not in ('sales', 'manager', 'developer') then
    raise exception 'Choose a team member.';
  end if;
  if not exists (select 1 from public.projects where id = p_project_id) then
    raise exception 'Project not found.';
  end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 10000000 then
    raise exception 'Enter an adjustment between INR 0.01 and INR 1,00,000 (positive or negative).';
  end if;
  if v_reason is null or char_length(v_reason) < 10 or char_length(v_reason) > 1000 then
    raise exception 'Explain the adjustment (at least 10 characters).';
  end if;
  insert into public.earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, amount, note, created_by)
  values (p_beneficiary_id, v_role, 'adjustment', p_project_id, p_amount, v_reason, auth.uid())
  returning id into v_id;
  perform private.audit('earnings.adjusted', 'earnings_ledger', v_id,
    jsonb_build_object('beneficiary', p_beneficiary_id, 'project', p_project_id, 'amount', p_amount, 'reason', v_reason));
  perform private.notify(p_beneficiary_id, 'Earnings adjusted', private.inr(p_amount) || ': ' || v_reason, '/earnings');
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payouts
-- ---------------------------------------------------------------------------
create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('PO'),
  beneficiary_id uuid not null references public.profiles (id) on delete restrict,
  amount bigint not null check (amount > 0),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending_review' check (status in (
    'pending_review', 'approved', 'queued', 'processing', 'paid', 'failed', 'cancelled', 'reversed', 'disputed'
  )),
  method text not null default 'manual' check (method in ('manual', 'razorpayx')),
  note text check (note is null or char_length(note) <= 1000),
  requested_by uuid not null references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  external_reference text unique check (external_reference is null or char_length(external_reference) between 4 and 100),
  provider_payout_id text unique check (provider_payout_id is null or char_length(provider_payout_id) <= 100),
  paid_on date,
  paid_at timestamptz,
  closed_reason text check (closed_reason is null or char_length(closed_reason) <= 1000),
  closed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payouts_beneficiary_idx on public.payouts (beneficiary_id, created_at desc);
create index payouts_status_idx on public.payouts (status, created_at desc);
create unique index payouts_one_open_per_beneficiary on public.payouts (beneficiary_id)
  where status in ('pending_review', 'approved', 'queued', 'processing');
create trigger payouts_touch before update on public.payouts
  for each row execute function private.touch_updated_at();

create table public.payout_items (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null references public.payouts (id) on delete restrict,
  ledger_entry_id uuid not null references public.earnings_ledger (id) on delete restrict,
  amount bigint not null,
  released_at timestamptz,
  created_at timestamptz not null default now()
);
-- A ledger entry can be in only one live payout: no double payouts.
create unique index payout_items_entry_once on public.payout_items (ledger_entry_id) where released_at is null;
create index payout_items_payout_idx on public.payout_items (payout_id);

-- Minimal provider data: a RazorpayX fund account id (a token), never bank or UPI details.
create table public.payout_accounts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  razorpayx_fund_account_id text not null check (razorpayx_fund_account_id ~ '^fa_[A-Za-z0-9]{6,40}$'),
  label text not null default '' check (char_length(label) <= 60),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

revoke all on public.earnings_ledger, public.payouts, public.payout_items, public.payout_accounts from anon, authenticated;
grant select on public.earnings_ledger, public.payouts, public.payout_items, public.payout_accounts to authenticated;
grant all on public.earnings_ledger, public.payouts, public.payout_items, public.payout_accounts to service_role;
alter table public.earnings_ledger enable row level security;
alter table public.payouts enable row level security;
alter table public.payout_items enable row level security;
alter table public.payout_accounts enable row level security;

create policy earnings_ledger_select on public.earnings_ledger for select to authenticated
  using (private.is_manager_or_founder() or beneficiary_id = auth.uid());
create policy payouts_select on public.payouts for select to authenticated
  using (private.is_manager_or_founder() or beneficiary_id = auth.uid());
create policy payout_items_select on public.payout_items for select to authenticated
  using (exists (select 1 from public.payouts p where p.id = payout_id
                 and (private.is_manager_or_founder() or p.beneficiary_id = auth.uid())));
create policy payout_accounts_select on public.payout_accounts for select to authenticated
  using (private.current_app_role()::text = 'founder');

create or replace function private.release_payout_items(p_payout_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payout_items set released_at = now() where payout_id = p_payout_id and released_at is null;
$$;

-- Unpaid balance per person: entries not in a live payout. Entries younger
-- than the hold (refund window) wait; negative entries always count.
create or replace function public.get_payout_balances()
returns table (beneficiary_id uuid, full_name text, role text, ready bigint, on_hold bigint, in_payout bigint, paid bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with hold as (
    select make_interval(days => coalesce((select (value #>> '{}')::int from public.app_settings where key = 'payout_hold_days'), 7)) as d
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
    coalesce(sum(e.amount) filter (where e.payout_status = 'paid'), 0)::bigint
  from e join public.profiles pr on pr.id = e.beneficiary_id
  where private.is_manager_or_founder() or e.beneficiary_id = auth.uid()
  group by e.beneficiary_id, pr.full_name, pr.role
  order by 4 desc;
$$;

-- Founder or manager: prepare a payout of everything ready for one person.
create or replace function public.create_payout(p_beneficiary_id uuid, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.require_role(array['founder', 'manager']::public.app_role[]);
  v_hold interval := make_interval(days => coalesce(
    (select (value #>> '{}')::int from public.app_settings where key = 'payout_hold_days'), 7));
  v_total bigint;
  v_id uuid;
begin
  if p_beneficiary_id = auth.uid() and v_role <> 'founder' then
    raise exception 'You cannot prepare a payout for yourself. Ask the founder.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('payout:' || p_beneficiary_id::text));
  if exists (select 1 from public.payouts where beneficiary_id = p_beneficiary_id
             and status in ('pending_review', 'approved', 'queued', 'processing')) then
    raise exception 'This person already has a payout in progress. Finish or cancel it first.';
  end if;

  -- Claim the entries first, then set the amount from exactly what was claimed.
  insert into public.payouts (beneficiary_id, amount, note, requested_by)
  values (p_beneficiary_id, 1, left(nullif(trim(coalesce(p_note, '')), ''), 1000), auth.uid())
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

  perform private.audit('payout.requested', 'payout', v_id, jsonb_build_object('beneficiary', p_beneficiary_id, 'amount', v_total));
  perform private.notify_roles(array['founder']::public.app_role[], 'Payout waiting for approval',
    private.inr(v_total) || ' prepared for approval.', '/payouts/' || v_id);
  return v_id;
end;
$$;

create or replace function private.lock_payout(p_payout_id uuid)
returns public.payouts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
begin
  select * into v_payout from public.payouts where id = p_payout_id for update;
  if v_payout.id is null then
    raise exception 'Payout not found.';
  end if;
  return v_payout;
end;
$$;

-- Founder: approve or reject (with a reason).
create or replace function public.review_payout(p_payout_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  perform private.require_role(array['founder']::public.app_role[]);
  v_payout := private.lock_payout(p_payout_id);
  if v_payout.status <> 'pending_review' then
    raise exception 'Only a payout waiting for review can be approved or rejected.';
  end if;
  if p_approve then
    update public.payouts set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_payout_id;
    perform private.audit('payout.approved', 'payout', p_payout_id, jsonb_build_object('amount', v_payout.amount));
    perform private.notify(v_payout.beneficiary_id, 'Payout approved', private.inr(v_payout.amount) || ' will be sent soon.', '/earnings');
  else
    if v_reason is null or char_length(v_reason) < 5 then
      raise exception 'Give a reason for rejecting this payout.';
    end if;
    update public.payouts set status = 'cancelled', closed_reason = left(v_reason, 1000), closed_by = auth.uid() where id = p_payout_id;
    perform private.release_payout_items(p_payout_id);
    perform private.audit('payout.rejected', 'payout', p_payout_id, jsonb_build_object('amount', v_payout.amount, 'reason', v_reason));
  end if;
end;
$$;

-- Founder: record a manual bank/UPI transfer with its transaction reference.
create or replace function public.record_manual_payout(p_payout_id uuid, p_external_reference text, p_paid_on date, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
  v_ref text := upper(regexp_replace(coalesce(p_external_reference, ''), '\s', '', 'g'));
begin
  perform private.require_role(array['founder']::public.app_role[]);
  v_payout := private.lock_payout(p_payout_id);
  if v_payout.status <> 'approved' or v_payout.method <> 'manual' then
    raise exception 'Only an approved manual payout can be recorded as paid.';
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

-- Founder: cancel before money moves, or record a problem after a manual payout.
create or replace function public.close_payout(p_payout_id uuid, p_status text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  perform private.require_role(array['founder']::public.app_role[]);
  v_payout := private.lock_payout(p_payout_id);
  if v_reason is null or char_length(v_reason) < 5 then
    raise exception 'Give a reason.';
  end if;
  if p_status = 'cancelled' and v_payout.status in ('pending_review', 'approved') then
    null;
  elsif p_status = 'disputed' and v_payout.status = 'paid' and v_payout.method = 'manual' then
    null;
  elsif p_status = 'paid' and v_payout.status = 'disputed' then
    null;
  elsif p_status = 'reversed' and v_payout.status in ('paid', 'disputed') and v_payout.method = 'manual' then
    null;
  else
    raise exception 'A % payout cannot be marked %.', v_payout.status, p_status;
  end if;
  update public.payouts set status = p_status, closed_reason = left(v_reason, 1000), closed_by = auth.uid() where id = p_payout_id;
  if p_status in ('cancelled', 'reversed') then
    -- The money did not reach the person: the earnings become payable again.
    perform private.release_payout_items(p_payout_id);
  end if;
  perform private.audit('payout.' || p_status, 'payout', p_payout_id,
    jsonb_build_object('from', v_payout.status, 'amount', v_payout.amount, 'reason', v_reason));
  perform private.notify(v_payout.beneficiary_id, 'Payout update', v_payout.reference || ' is now ' || p_status || '.', '/earnings');
end;
$$;

-- Founder: store a RazorpayX fund account token for automatic payouts.
create or replace function public.set_payout_account(p_profile_id uuid, p_fund_account_id text, p_label text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['founder']::public.app_role[]);
  if not exists (select 1 from public.profiles where id = p_profile_id and role::text in ('sales', 'manager', 'developer')) then
    raise exception 'Choose a team member.';
  end if;
  if p_fund_account_id is null or trim(p_fund_account_id) = '' then
    delete from public.payout_accounts where profile_id = p_profile_id;
    perform private.audit('payout_account.removed', 'profile', p_profile_id, '{}'::jsonb);
    return;
  end if;
  if trim(p_fund_account_id) !~ '^fa_[A-Za-z0-9]{6,40}$' then
    raise exception 'Enter the RazorpayX fund account id (starts with fa_).';
  end if;
  insert into public.payout_accounts (profile_id, razorpayx_fund_account_id, label, updated_by, updated_at)
  values (p_profile_id, trim(p_fund_account_id), left(trim(coalesce(p_label, '')), 60), auth.uid(), now())
  on conflict (profile_id) do update set razorpayx_fund_account_id = excluded.razorpayx_fund_account_id,
    label = excluded.label, updated_by = excluded.updated_by, updated_at = now();
  perform private.audit('payout_account.set', 'profile', p_profile_id, jsonb_build_object('label', left(trim(coalesce(p_label, '')), 60)));
end;
$$;

-- Service role (after the founder pressed "Send via RazorpayX"): reserve the
-- payout for the provider. Returns what the server needs for the API call.
create or replace function public.queue_provider_payout(p_payout_id uuid, p_actor uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
  v_account public.payout_accounts;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role = 'founder' and is_active) then
    raise exception 'Only the founder can send payouts.' using errcode = '42501';
  end if;
  v_payout := private.lock_payout(p_payout_id);
  if v_payout.status <> 'approved' or v_payout.method <> 'manual' then
    raise exception 'Only an approved payout that has not been sent can be queued.';
  end if;
  select * into v_account from public.payout_accounts where profile_id = v_payout.beneficiary_id;
  if v_account.profile_id is null then
    raise exception 'Add a RazorpayX fund account for this person first.';
  end if;
  update public.payouts set status = 'queued', method = 'razorpayx' where id = p_payout_id;
  perform private.audit_as(p_actor, 'payout.queued', 'payout', p_payout_id, jsonb_build_object('amount', v_payout.amount));
  return jsonb_build_object('reference', v_payout.reference, 'amount', v_payout.amount, 'currency', v_payout.currency,
                            'fund_account_id', v_account.razorpayx_fund_account_id);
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
  if v_next is null then return 'ignored'; end if;
  if v_next = v_payout.status
     or (v_payout.status in ('paid') and v_next <> 'reversed')
     or v_payout.status in ('failed', 'reversed', 'cancelled')
     or (v_payout.status = 'processing' and v_next = 'processing') then
    update public.payouts set provider_payout_id = coalesce(provider_payout_id, p_provider_payout_id) where id = v_payout.id;
    return 'no_change';
  end if;
  update public.payouts set status = v_next, provider_payout_id = coalesce(provider_payout_id, p_provider_payout_id),
    paid_at = case when v_next = 'paid' then now() else paid_at end,
    paid_on = case when v_next = 'paid' then current_date else paid_on end,
    closed_reason = case when v_next in ('failed', 'reversed') then left(coalesce(p_failure, 'Reported by RazorpayX'), 1000) else closed_reason end
  where id = v_payout.id;
  if v_next in ('failed', 'reversed') then
    perform private.release_payout_items(v_payout.id);
    perform private.notify_roles(array['founder']::public.app_role[], 'Payout ' || v_next,
      v_payout.reference || ': ' || coalesce(p_failure, 'reported by RazorpayX') || '.', '/payouts/' || v_payout.id);
  end if;
  if v_next = 'paid' then
    perform private.notify(v_payout.beneficiary_id, 'Payout sent', private.inr(v_payout.amount) || ' was sent.', '/earnings');
  end if;
  perform private.audit_as(null, 'payout.provider_' || v_next, 'payout', v_payout.id,
    jsonb_build_object('provider_status', p_provider_status));
  return v_next;
end;
$$;

revoke all on function private.inr(bigint) from public;
revoke all on function public.get_payout_balances() from public, anon;
revoke all on function public.create_payout(uuid, text) from public, anon;
revoke all on function public.review_payout(uuid, boolean, text) from public, anon;
revoke all on function public.record_manual_payout(uuid, text, date, text) from public, anon;
revoke all on function public.close_payout(uuid, text, text) from public, anon;
revoke all on function public.set_payout_account(uuid, text, text) from public, anon;
revoke all on function public.add_earnings_adjustment(uuid, uuid, bigint, text) from public, anon;
revoke all on function public.queue_provider_payout(uuid, uuid) from public, anon, authenticated;
revoke all on function public.apply_payout_event(text, text, text, text) from public, anon, authenticated;
grant execute on function public.get_payout_balances() to authenticated;
grant execute on function public.create_payout(uuid, text) to authenticated;
grant execute on function public.review_payout(uuid, boolean, text) to authenticated;
grant execute on function public.record_manual_payout(uuid, text, date, text) to authenticated;
grant execute on function public.close_payout(uuid, text, text) to authenticated;
grant execute on function public.set_payout_account(uuid, text, text) to authenticated;
grant execute on function public.add_earnings_adjustment(uuid, uuid, bigint, text) to authenticated;
grant execute on function public.queue_provider_payout(uuid, uuid) to service_role;
grant execute on function public.apply_payout_event(text, text, text, text) to service_role;
