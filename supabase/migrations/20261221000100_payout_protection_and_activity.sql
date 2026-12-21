-- Keep failed transfers in founder custody. Money owed stays with its original beneficiary.
-- Existing requests without a destination revision must be cancelled and prepared again.
alter table public.payout_accounts add column destination_version uuid not null default gen_random_uuid();
alter table public.payouts add column destination_version uuid;
create unique index payout_accounts_unique_upi on public.payout_accounts (lower(upi_id)) where upi_id is not null;

alter table public.payout_accounts add constraint payout_account_syntax
  check (upi_id is null or (split_part(upi_id,'@',1) ~ '[a-z0-9]' and upi_id ~ '[a-z0-9]$')) not valid;

-- A changed name or VPA must go through a fresh verification, even A -> B -> A.
create function private.reset_destination_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.upi_id is distinct from old.upi_id or new.account_name is distinct from old.account_name then
    new.status := 'unverified';
    new.status_note := null;
    new.verified_by := null;
    new.verified_at := null;
    new.verification_method := null;
    new.validation_id := null;
    new.validated_name := null;
    new.razorpayx_contact_id := null;
    new.razorpayx_fund_account_id := null;
    new.changed_at := now();
    new.cooling_off_until := now() + make_interval(hours => private.setting_int('payout_upi_cooling_hours', 24));
    new.destination_version := gen_random_uuid();
  end if;
  return new;
end;
$$;
create trigger payout_account_revision before update of upi_id, account_name on public.payout_accounts
  for each row execute function private.reset_destination_version();

-- Ownership alone does not grant access after deactivation or a switch to a client role.
alter policy payout_accounts_select on public.payout_accounts using (
  private.current_app_role() = 'founder' or
  (profile_id = auth.uid() and private.current_app_role() in ('manager','developer','sales'))
);
alter policy payouts_select on public.payouts using (
  private.is_manager_or_founder() or
  (beneficiary_id = auth.uid() and private.current_app_role() in ('developer','sales'))
);
alter policy earnings_ledger_select on public.earnings_ledger using (
  private.is_manager_or_founder() or
  (beneficiary_id = auth.uid() and private.current_app_role() in ('developer','sales'))
);

create or replace function private.payout_hold_reason(p_profile_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.id is null then 'Unknown person'
    when not p.is_active or p.role = 'client' then 'Inactive or ineligible staff account'
    when a.profile_id is null or a.upi_id is null then 'No UPI ID added'
    when split_part(a.upi_id,'@',1) !~ '[a-z0-9]' or a.upi_id !~ '[a-z0-9]$' then 'Invalid UPI ID'
    when a.status = 'rejected' then 'UPI ID was rejected — add a correct one'
    when a.status <> 'verified' then 'UPI ID not verified yet'
    when a.cooling_off_until is not null and a.cooling_off_until > now() then
      'UPI ID changed recently — waiting until ' || to_char(a.cooling_off_until at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') || ' IST'
    else null end
  from (select p_profile_id as id) x
  left join public.profiles p on p.id = x.id
  left join public.payout_accounts a on a.profile_id = x.id;
$$;

-- Lock the exact revision displayed during review. A provider check in progress
-- cannot be bypassed by pressing the manual approval button.
drop function public.review_payout_destination(uuid, boolean, text);
create or replace function public.review_payout_destination(p_profile_id uuid, p_approve boolean, p_note text, p_version uuid)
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
  if v_acc.destination_version is distinct from p_version then
    raise exception 'Payout details changed. Refresh and check the new UPI ID.';
  end if;
  if p_approve is null then raise exception 'Choose approve or reject.'; end if;
  if p_approve and v_acc.validation_id is not null and
    (v_acc.status <> 'pending_approval' or nullif(trim(v_acc.validated_name),'') is null or v_acc.razorpayx_fund_account_id is null) then
    raise exception 'Wait for a successful RazorpayX validation and check the registered name.';
  end if;
  if v_acc.status not in ('unverified', 'pending_approval') then
    raise exception 'Only an unverified UPI ID can be reviewed.';
  end if;
  if v_note is null or char_length(v_note) < 10 or char_length(v_note) > 1000 then
    raise exception 'Write how you checked it (at least 10 characters), e.g. "RazorpayX name matches" or "INR 1 test received".';
  end if;
  if p_approve then
    update public.payout_accounts set status = 'verified', status_note = v_note, verified_by = auth.uid(), verified_at = now(),
      verification_method = case when v_acc.status = 'pending_approval' and v_acc.validation_id is not null then 'razorpayx_validation' else 'founder_manual' end
    where profile_id = p_profile_id;
  else
    update public.payout_accounts set status = 'rejected', status_note = v_note, razorpayx_fund_account_id = null
    where profile_id = p_profile_id;
  end if;
  perform private.audit(case when p_approve then 'payout_destination.verified' else 'payout_destination.rejected' end,
    'profile', p_profile_id, jsonb_build_object('upi', private.mask_upi(v_acc.upi_id)));
  perform private.notify(p_profile_id, case when p_approve then 'UPI ID verified' else 'UPI ID rejected' end,
    case when p_approve then 'Payouts can now be sent to ' || private.mask_upi(v_acc.upi_id) || '.'
         else 'Please check and add your UPI ID again: ' || v_note end, '/settings');
end;
$$;

revoke all on function public.review_payout_destination(uuid, boolean, text, uuid) from public, anon;
grant execute on function public.review_payout_destination(uuid, boolean, text, uuid) to authenticated;

drop function public.record_upi_validation(uuid, text, text, text, text, text, text);
create or replace function public.record_upi_validation(
  p_profile_id uuid, p_upi_id text, p_contact_id text, p_fund_account_id text,
  p_validation_id text, p_account_status text, p_registered_name text, p_version uuid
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
  if v_acc.profile_id is null or v_acc.upi_id is distinct from lower(trim(p_upi_id)) or v_acc.status <> 'unverified'
     or v_acc.destination_version is distinct from p_version
     or (v_acc.validation_id is not null and v_acc.validation_id is distinct from p_validation_id) then
    return 'ignored';
  end if;
  if nullif(trim(p_validation_id), '') is null or p_account_status not in ('active','invalid') then
    raise exception 'Invalid verification result.';
  end if;
  if p_account_status = 'active' and (nullif(trim(p_registered_name),'') is null or
    coalesce(p_fund_account_id, v_acc.razorpayx_fund_account_id) is null) then
    raise exception 'RazorpayX did not confirm an account name and destination.';
  end if;
  update public.payout_accounts set
    razorpayx_contact_id = coalesce(p_contact_id, razorpayx_contact_id),
    razorpayx_fund_account_id = case when p_account_status = 'invalid' then null else coalesce(p_fund_account_id, razorpayx_fund_account_id) end,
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

revoke all on function public.record_upi_validation(uuid,text,text,text,text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.record_upi_validation(uuid,text,text,text,text,text,text,uuid) to service_role;

-- Project-level shares have no payment_mode. Exclude projects with non-live
-- receipts from those shares, while preserving the append-only ledger.
create function private.payable_entry(l public.earnings_ledger) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when l.payment_mode is not null then l.payment_mode = 'live'
    when l.kind = 'adjustment' then true
    else not exists (select from public.payments p where p.project_id = l.project_id
      and p.amount_paid > 0 and p.mode is distinct from 'live') end;
$$;
revoke all on function private.payable_entry(public.earnings_ledger) from public, anon, authenticated;

create or replace function private.payout_balances()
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
    where private.payable_entry(l) or i.payout_id is not null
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

create or replace function public.get_payout_balances()
returns table (beneficiary_id uuid, full_name text, role text, ready bigint, on_hold bigint, in_payout bigint, paid bigint,
               hold_reason text, destination_status text)
language sql
stable
security definer
set search_path = ''
as $$
  select * from private.payout_balances() b
  where private.is_manager_or_founder() or (private.current_app_role() in ('developer','sales') and b.beneficiary_id = auth.uid());
$$;

create or replace function private.reserve_payout(p_beneficiary_id uuid, p_requested_by uuid, p_note text, p_automatic boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hold interval := make_interval(days => private.setting_int('payout_hold_days', 7));
  v_reason text;
  v_account public.payout_accounts;
  v_total bigint;
  v_id uuid;
begin
  select * into v_account from public.payout_accounts where profile_id = p_beneficiary_id for update;
  v_reason := private.payout_hold_reason(p_beneficiary_id);
  if v_reason is not null then
    raise exception 'Payout held: %. The money stays recorded as owed.', v_reason;
  end if;
  perform pg_advisory_xact_lock(hashtext('payout:' || p_beneficiary_id::text));
  if exists (select 1 from public.payouts where beneficiary_id = p_beneficiary_id
             and status in ('pending_review', 'approved', 'queued', 'processing')) then
    raise exception 'This person already has a payout in progress. Finish or cancel it first.';
  end if;
  insert into public.payouts (beneficiary_id, amount, note, requested_by, automatic, status, destination_label, destination_version)
  values (p_beneficiary_id, 1, left(nullif(trim(coalesce(p_note, '')), ''), 1000), p_requested_by, p_automatic,
          'pending_review',
          private.mask_upi(v_account.upi_id), v_account.destination_version)
  returning id into v_id;
  insert into public.payout_items (payout_id, ledger_entry_id, amount)
  select v_id, l.id, l.amount from public.earnings_ledger l
  where l.beneficiary_id = p_beneficiary_id
    and private.payable_entry(l)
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

-- Store the provider token separately from manager-readable payout rows.
create table private.payout_transfers (
  payout_id uuid primary key references public.payouts(id),
  fund_account_id text not null
);
alter table private.payout_transfers enable row level security;
revoke all on private.payout_transfers from public, anon, authenticated;

-- Recheck just before approval and both transfer paths. A late refund must be
-- included in a freshly prepared payout instead of being paid out as earnings.
create function private.guard_payout_transfer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a public.payout_accounts;
  reason text;
begin
  if (old.status = 'pending_review' and new.status = 'approved')
     or (old.status = 'approved' and new.status in ('queued','paid')) then
    perform 1 from public.profiles where id = new.beneficiary_id for share;
    select * into a from public.payout_accounts where profile_id = new.beneficiary_id for update;
    reason := private.payout_hold_reason(new.beneficiary_id);
    if reason is not null then raise exception 'Payout held: %.', reason; end if;
    if old.founder_hold or old.destination_version is distinct from a.destination_version
       or old.destination_version is null then
      raise exception 'Payout held. Cancel and prepare again after checking the destination.';
    end if;
    if exists (
      select from public.payout_items i join public.earnings_ledger l on l.id = i.ledger_entry_id
      where i.payout_id = new.id and (i.released_at is not null or not private.payable_entry(l))
    ) or exists (
      select from public.earnings_ledger l where l.beneficiary_id = new.beneficiary_id
      and l.amount < 0 and private.payable_entry(l)
      and not exists (select from public.payout_items i where i.ledger_entry_id = l.id and i.released_at is null)
    ) then
      raise exception 'Earnings changed. Cancel this payout and prepare it again.';
    end if;
    if new.status = 'queued' then
      if a.verification_method is distinct from 'razorpayx_validation' or a.razorpayx_fund_account_id is null
         or a.validation_id is null or nullif(trim(a.validated_name),'') is null then
        raise exception 'Validate the UPI ID with RazorpayX before sending.';
      end if;
      insert into private.payout_transfers values (new.id, a.razorpayx_fund_account_id);
    end if;
  elsif new.status in ('failed','reversed') and new.status <> old.status then
    -- Never invalidate a replacement destination after an old transfer reverses.
    update public.payout_accounts set status = 'unverified', destination_version = gen_random_uuid(),
      verified_by = null, verified_at = null, verification_method = null, validation_id = null,
      razorpayx_fund_account_id = null, razorpayx_contact_id = null, validated_name = null,
      status_note = 'Transfer failed or was returned. The founder must verify the destination again.',
      updated_at = now()
      where profile_id = new.beneficiary_id and destination_version = old.destination_version;
    if found then
      perform private.audit_as(null, 'payout_destination.recheck', 'payout', new.id,
        jsonb_build_object('beneficiary', new.beneficiary_id, 'status', new.status));
    end if;
  end if;
  return new;
end;
$$;
create trigger payout_transfer_guard before update of status on public.payouts
  for each row execute function private.guard_payout_transfer();

-- Never dispatch previously approved automatic work after automation is turned off.
create or replace function public.queue_provider_payout(p_payout_id uuid, p_actor uuid)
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
    if not private.setting_bool('payouts_automatic') then raise exception 'Automatic payouts are disabled.'; end if;
    if not v_payout.automatic then raise exception 'Only an automatic payout can be sent by the scheduled job.' using errcode = '42501'; end if;
  elsif not exists (select 1 from public.profiles where id = p_actor and role = 'founder' and is_active) then
    raise exception 'Only the founder can send payouts.' using errcode = '42501';
  end if;
  if private.setting_bool('payouts_paused') then raise exception 'Payouts are paused by the founder.'; end if;
  if v_payout.founder_hold then raise exception 'Payout held by the founder. Only the founder can release the hold.'; end if;
  if v_payout.status <> 'approved' or v_payout.method <> 'manual' then
    raise exception 'Only an approved payout that has not been sent can be queued.';
  end if;
  v_reason := private.payout_hold_reason(v_payout.beneficiary_id);
  if v_reason is not null then raise exception 'Payout held: %.', v_reason; end if;
  select * into v_account from public.payout_accounts where profile_id = v_payout.beneficiary_id for update;
  if v_account.razorpayx_fund_account_id is null or v_account.status <> 'verified' then
    raise exception 'Validate this UPI ID with RazorpayX first (no verified fund account yet).';
  end if;
  update public.payouts set status = 'queued', method = 'razorpayx', provider_attempted_at = now(),
    destination_label = private.mask_upi(v_account.upi_id) where id = p_payout_id;
  perform private.audit_as(p_actor, 'payout.queued', 'payout', p_payout_id, jsonb_build_object('amount', v_payout.amount, 'automatic', v_payout.automatic));
  return jsonb_build_object('reference', v_payout.reference, 'amount', v_payout.amount, 'currency', v_payout.currency,
                            'fund_account_id', v_account.razorpayx_fund_account_id);
end;
$$;

alter table public.payouts add column provider_utr text;
drop function public.apply_payout_event(text,text,text,text);
create or replace function public.apply_payout_event(p_reference text, p_provider_payout_id text, p_provider_status text, p_amount bigint, p_currency text,
    p_fund_account_id text, p_failure text default null, p_utr text default null)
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
  -- Legacy transfers can only be matched by an already-bound provider id.
  if p_amount is distinct from v_payout.amount or p_currency is distinct from v_payout.currency
     or (v_payout.destination_version is not null and not exists (
       select from private.payout_transfers t where t.payout_id = v_payout.id and t.fund_account_id = p_fund_account_id))
     or (v_payout.destination_version is null and v_payout.provider_payout_id is null)
     or (p_provider_payout_id is null and not (p_provider_status = 'rejected' and v_payout.status = 'queued'))
     or (p_provider_payout_id is not null and p_provider_payout_id !~ '^pout_[A-Za-z0-9]{6,40}$') then
    perform public.flag_payout_reconciliation(p_reference, 'Provider details do not match the original transfer. Check RazorpayX.');
    return 'mismatch';
  end if;
  if v_payout.provider_payout_id is not null and p_provider_payout_id is distinct from v_payout.provider_payout_id then
    perform public.flag_payout_reconciliation(p_reference, 'Different RazorpayX payout ID. Check the original transfer.');
    perform private.audit_as(null, 'payout.provider_mismatch', 'payout', v_payout.id,
      jsonb_build_object('provider_payout_id', p_provider_payout_id));
    return 'ignored';
  end if;
  if v_payout.status in ('failed','reversed','cancelled') or
     (v_payout.status = 'paid' and v_next is distinct from 'reversed') then return 'no_change'; end if;
  if v_next is null then
    -- Unknown provider status: keep the payout as it is and ask for a check.
    update public.payouts set needs_reconciliation = true,
      reconciliation_note = left('Unknown RazorpayX status: ' || coalesce(p_provider_status, 'none'), 500),
      provider_payout_id = coalesce(provider_payout_id, p_provider_payout_id)
    where id = v_payout.id;
    return 'unknown';
  end if;
  if v_next = v_payout.status then
    if not v_payout.needs_reconciliation and v_payout.provider_payout_id is not null then return 'no_change'; end if;
    update public.payouts set provider_payout_id = coalesce(provider_payout_id, p_provider_payout_id),
      needs_reconciliation = false, reconciliation_note = null
    where id = v_payout.id;
    return 'no_change';
  end if;
  update public.payouts set status = v_next, provider_payout_id = coalesce(provider_payout_id, p_provider_payout_id),
    needs_reconciliation = false, reconciliation_note = null,
    provider_utr = case when p_utr ~ '^[A-Za-z0-9/_-]{4,100}$' then p_utr else provider_utr end,
    paid_at = case when v_next = 'paid' then now() else paid_at end,
    paid_on = case when v_next = 'paid' then (now() at time zone 'Asia/Kolkata')::date else paid_on end,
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
revoke all on function public.apply_payout_event(text,text,text,bigint,text,text,text,text) from public, anon, authenticated;
grant execute on function public.apply_payout_event(text,text,text,bigint,text,text,text,text) to service_role;

-- Calendar days in India, including today. One row per payout in transfers,
-- one per ledger entry in earnings. Do not merge or add the two totals.
create index payouts_activity_idx on public.payouts (updated_at desc, id);
create index earnings_activity_idx on public.earnings_ledger (created_at desc, id);

create function public.get_staff_pay_log(p_earnings boolean default false, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  first_day date := (now() at time zone 'Asia/Kolkata')::date - 29;
  since_ts timestamptz := first_day::timestamp at time zone 'Asia/Kolkata';
  result jsonb;
begin
  perform private.require_role(array['founder','manager']::public.app_role[]);
  if p_earnings then
    select jsonb_agg(r order by r.occurred_at desc, r.id) into result from (
      select l.id, l.created_at occurred_at, l.reference, l.amount, l.kind, pr.full_name,
        l.beneficiary_role staff_role, p.id payout_id, p.status, p.method, p.destination_label,
        p.paid_on, p.needs_reconciliation, p.founder_hold, coalesce(p.external_reference,p.provider_utr,p.provider_payout_id) transfer_ref,
        case when p.id is null then private.payout_hold_reason(l.beneficiary_id) end hold_reason
      from public.earnings_ledger l join public.profiles pr on pr.id = l.beneficiary_id
      left join public.payout_items i on i.ledger_entry_id = l.id and i.released_at is null
      left join public.payouts p on p.id = i.payout_id
      where l.created_at between since_ts and now() and private.payable_entry(l)
      order by l.created_at desc, l.id limit 26 offset greatest(p_offset,0)
    ) r;
  else
    select jsonb_agg(r order by r.occurred_at desc, r.id) into result from (
      select p.id, p.id payout_id, case when p.status = 'paid' then p.paid_at else p.updated_at end occurred_at,
        p.reference, p.amount, pr.full_name, pr.role staff_role, p.status, p.method, p.destination_label,
        p.paid_on, p.needs_reconciliation, p.founder_hold, coalesce(p.external_reference,p.provider_utr,p.provider_payout_id) transfer_ref,
        array(select distinct l.kind from public.payout_items i join public.earnings_ledger l on l.id = i.ledger_entry_id
              where i.payout_id = p.id order by l.kind) kinds,
        exists(select from public.payout_items i join public.earnings_ledger l on l.id = i.ledger_entry_id
              where i.payout_id = p.id and not private.payable_entry(l)) non_live
      from public.payouts p join public.profiles pr on pr.id = p.beneficiary_id
      where p.updated_at >= since_ts and case when p.status = 'paid'
        then p.paid_on between first_day and first_day + 29 else p.updated_at <= now() end
      order by occurred_at desc, p.id limit 26 offset greatest(p_offset,0)
    ) r;
  end if;
  return coalesce(result, '[]'::jsonb);
end;
$$;
revoke all on function public.get_staff_pay_log(boolean,integer) from public, anon;
grant execute on function public.get_staff_pay_log(boolean,integer) to authenticated;

-- Align manual transfer dates with the IST log and provider credits.
alter function public.record_manual_payout(uuid,text,date,text) set timezone to 'Asia/Kolkata';

-- Keep test payments out of confirmed collections, allocation and earnings totals.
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
  with earnings as (
    select l.* from public.earnings_ledger l where private.payable_entry(l)
  ), alloc as (
    select a.role, a.project_id, sum(a.amount) as amount
    from public.payment_allocations a where a.payment_mode = 'live' group by a.role, a.project_id
  ), dist as (
    select project_id, kind, sum(amount) as amount from earnings
    where kind in ('developer_share', 'manager_share') group by project_id, kind
  ), sales_credited as (
    select coalesce(sum(l.amount), 0) as amount from earnings l
    join public.projects p on p.id = l.project_id
    where p.commission_split is not null
      and l.kind in ('commission_earned', 'commission_reversed', 'commission_reinstated')
  ), founder_credited as (
    select coalesce(sum(l.amount), 0) as amount from earnings l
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
                  where status in ('paid', 'refund_pending', 'partially_refunded', 'refunded') and mode = 'live'),
    'collected_non_live', (select coalesce(sum(greatest(0, amount_paid - amount_refunded)), 0) from public.payments
                  where status in ('paid', 'refund_pending', 'partially_refunded', 'refunded') and mode in ('test', 'simulated')),
    'allocated', coalesce((select jsonb_object_agg(role, allocated) from role_totals), '{}'::jsonb),
    'pending_completion', coalesce((select jsonb_object_agg(role, coalesce(pending_completion, 0)) from role_totals where role in ('developer', 'manager')), '{}'::jsonb),
    'unclaimed', jsonb_build_object(
      'sales', greatest(coalesce((select allocated from role_totals where role = 'sales'), 0) - (select amount from sales_credited), 0),
      'developer', coalesce((select unclaimed from role_totals where role = 'developer'), 0),
      'manager', coalesce((select unclaimed from role_totals where role = 'manager'), 0),
      'founder', greatest(coalesce((select allocated from role_totals where role = 'founder'), 0) - (select amount from founder_credited), 0)),
    'staff_earned', (select coalesce(sum(amount), 0) from earnings),
    'staff_paid', (select coalesce(sum(amount), 0) from public.payouts where status = 'paid'),
    'staff_in_payout', (select coalesce(sum(amount), 0) from public.payouts where status in ('pending_review', 'approved', 'queued', 'processing', 'disputed')),
    'payouts', (select jsonb_build_object(
        'pending', count(*) filter (where status in ('pending_review', 'approved', 'queued', 'processing')),
        'paid', count(*) filter (where status = 'paid'),
        'failed', count(*) filter (where status in ('failed', 'reversed')),
        'disputed', count(*) filter (where status = 'disputed'),
        'needs_reconciliation', count(*) filter (where needs_reconciliation)) from public.payouts),
    'reversals', (select coalesce(sum(amount), 0) from earnings where amount < 0),
    'automatic', private.setting_bool('payouts_automatic'),
    'paused', private.setting_bool('payouts_paused')
  ) into v;
  return v;
end;
$$;
