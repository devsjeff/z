-- Organic projects allocate the unused Sales share to the founder. Staff
-- payouts require an explicit manager/founder review; founder holds are
-- founder-only and block both manual and RazorpayX transfers.

-- Freeze the direct/referral split on new projects. Existing project terms and
-- past payment allocations remain unchanged.
create or replace function private.default_commission_split()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.commission_split is null then
    if new.referral_agent_id is null then
      new.commission_split := '{"version": 2, "sales": 0, "developer": 25, "manager": 15, "founder": 60}'::jsonb;
    else
      new.commission_split := '{"version": 2, "sales": 30, "developer": 25, "manager": 15, "founder": 30}'::jsonb;
    end if;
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

alter table public.payouts
  add column if not exists founder_hold boolean not null default false,
  add column if not exists founder_hold_reason text,
  add column if not exists founder_hold_by uuid references public.profiles(id),
  add column if not exists founder_hold_at timestamptz;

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
          'pending_review',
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

create or replace function public.review_payout(p_payout_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
  v_role public.app_role := private.require_role(array['founder', 'manager']::public.app_role[]);
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  v_payout := private.lock_payout(p_payout_id);
  if v_payout.status <> 'pending_review' then
    raise exception 'Only a payout waiting for review can be approved or rejected.';
  end if;
  if v_payout.founder_hold then
    raise exception 'This payout is on hold by the founder. Only the founder can release the hold.' using errcode = '42501';
  end if;
  if v_payout.beneficiary_id = auth.uid() and v_role <> 'founder' then
    raise exception 'You cannot approve your own payout. Ask the founder.' using errcode = '42501';
  end if;
  if p_approve then
    update public.payouts set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_payout_id;
    perform private.audit('payout.approved', 'payout', p_payout_id, jsonb_build_object('amount', v_payout.amount));
    perform private.notify(v_payout.beneficiary_id, 'Payout approved', private.inr(v_payout.amount) || ' is approved and will be sent when processing is available.', '/earnings');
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
  perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'Payout waiting for review',
    private.inr(v_amount) || ' is ready for manager or founder review.', '/payouts/' || v_id);
  return v_id;
end;
$$;

create or replace function public.set_payout_founder_hold(p_payout_id uuid, p_hold boolean, p_reason text default null)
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
  if v_payout.status not in ('pending_review', 'approved') then
    raise exception 'A founder hold can only be changed before a transfer starts.';
  end if;
  if p_hold then
    if v_reason is null or char_length(v_reason) < 5 then
      raise exception 'Explain why this payout is being held (at least 5 characters).';
    end if;
    update public.payouts set founder_hold = true, founder_hold_reason = left(v_reason, 1000),
      founder_hold_by = auth.uid(), founder_hold_at = now() where id = p_payout_id;
    perform private.audit('payout.founder_hold', 'payout', p_payout_id,
      jsonb_build_object('amount', v_payout.amount, 'reason', left(v_reason, 1000)));
  else
    if not v_payout.founder_hold then raise exception 'This payout is not on founder hold.'; end if;
    update public.payouts set founder_hold = false, founder_hold_reason = null,
      founder_hold_by = null, founder_hold_at = null where id = p_payout_id;
    perform private.audit('payout.founder_hold_released', 'payout', p_payout_id,
      jsonb_build_object('amount', v_payout.amount, 'reason', left(coalesce(v_payout.founder_hold_reason, ''), 1000)));
  end if;
end;
$$;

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
  if v_payout.founder_hold then raise exception 'Payout held by the founder. Release the hold before sending.'; end if;
  if v_payout.status <> 'approved' or v_payout.method <> 'manual' then
    raise exception 'Only an approved manual payout can be recorded as paid.';
  end if;
  v_reason := private.payout_hold_reason(v_payout.beneficiary_id);
  if v_reason is not null then raise exception 'Payout held: %. Do not send money until the UPI ID is verified.', v_reason; end if;
  if v_ref !~ '^[A-Z0-9/_-]{4,100}$' then raise exception 'Enter the bank or UPI transaction reference (UTR).'; end if;
  if p_paid_on is null or p_paid_on > current_date or p_paid_on < current_date - 60 then
    raise exception 'Enter the date the money was sent (within the last 60 days).';
  end if;
  if exists (select 1 from public.payouts where external_reference = v_ref) then
    raise exception 'That transaction reference is already recorded on another payout.';
  end if;
  update public.payouts set status = 'paid', external_reference = v_ref, paid_on = p_paid_on, paid_at = now(),
    note = coalesce(nullif(trim(coalesce(p_note, '')), ''), note) where id = p_payout_id;
  perform private.audit('payout.paid', 'payout', p_payout_id, jsonb_build_object('amount', v_payout.amount, 'method', 'manual', 'paid_on', p_paid_on));
  perform private.notify(v_payout.beneficiary_id, 'Payout sent', private.inr(v_payout.amount) || ' was sent on ' || p_paid_on || '.', '/earnings');
end;
$$;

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
  v_id uuid;
begin
  if not private.setting_bool('payouts_automatic') or private.setting_bool('payouts_paused') then return v_ids; end if;
  for v_person in
    select b.beneficiary_id from private.payout_balances() b
    join public.profiles p on p.id = b.beneficiary_id
    join public.payout_accounts a on a.profile_id = b.beneficiary_id
    where b.ready >= v_min and b.in_payout = 0 and b.hold_reason is null
      and a.razorpayx_fund_account_id is not null and p.role::text in ('sales', 'manager', 'developer')
  loop
    begin
      v_id := private.reserve_payout(v_person.beneficiary_id, null, 'Automatic payout — awaiting manager or founder approval', true);
      v_ids := v_ids || v_id;
      perform private.audit_as(null, 'payout.auto_created', 'payout', v_id, jsonb_build_object('beneficiary', v_person.beneficiary_id));
      perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'Payout waiting for review',
        'An automatic payout request is ready for review.', '/payouts/' || v_id);
    exception when others then
      null;
    end;
  end loop;
  return v_ids;
end;
$$;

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
  select * into v_account from public.payout_accounts where profile_id = v_payout.beneficiary_id;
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

revoke all on function public.set_payout_founder_hold(uuid, boolean, text) from public, anon;
grant execute on function public.set_payout_founder_hold(uuid, boolean, text) to authenticated;
