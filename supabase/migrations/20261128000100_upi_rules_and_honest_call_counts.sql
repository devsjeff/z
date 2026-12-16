-- UPI rules and honest call counts.
--
-- 1. One UPI ID belongs to one ZEP account. Two accounts sharing a UPI ID is
--    how one person collects several people's shares.
-- 2. "Calls today" counts different customers called, not taps. Tapping
--    "No answer" ten times on one customer is one call. Used by the call ring,
--    the team activity page, the founder's daily check and the morning summary.
-- 3. Everyone (except the founder) without a usable UPI ID gets a daily
--    reminder, and Sales are told they cannot register customers until it is
--    added. A UPI ID that is added and waiting for the founder is NOT nagged.
-- 4. The morning summary says "customers" like the rest of the app.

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
  if exists (select 1 from public.payout_accounts a where a.upi_id = v_upi and a.profile_id <> v_me) then
    raise exception 'This UPI ID is already added on another ZEP account. Each person needs their own UPI ID. Ask the founder if this is a mistake.';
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

revoke all on function public.set_my_payout_upi(text, text, boolean) from public, anon;
grant execute on function public.set_my_payout_upi(text, text, boolean) to authenticated;

create index if not exists lead_activities_call_actor_idx
  on public.lead_activities (actor_id, created_at desc) include (lead_id) where kind = 'call';

-- Different customers the signed-in person called today (India time).
create or replace function public.get_my_calls_today()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(distinct la.lead_id)::int
  from public.lead_activities la
  where la.actor_id = auth.uid() and la.kind = 'call'
    and la.created_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata');
$$;
revoke all on function public.get_my_calls_today() from public, anon;
grant execute on function public.get_my_calls_today() to authenticated;

create or replace function public.get_team_activity()
returns table (id uuid, full_name text, role text, phone text, last_seen_at timestamptz, last_action_at timestamptz,
               idle_days integer, calls_today integer, open_tasks integer)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select p.* from public.profiles p
    where p.is_active and p.role::text in ('founder', 'manager', 'sales', 'developer')
      and private.is_manager_or_founder()
      and (private.current_app_role()::text = 'founder' or p.role::text <> 'founder')
  ), acts as (
    select pe.id,
      (select last_seen_at from public.staff_presence s where s.user_id = pe.id) as seen,
      greatest(
        (select max(created_at) from public.audit_logs a where a.actor_id = pe.id),
        (select max(created_at) from public.lead_activities la where la.actor_id = pe.id),
        (select max(created_at) from public.project_updates pu where pu.author_id = pe.id)
      ) as acted
    from people pe
  )
  select pe.id, pe.full_name, pe.role::text, pe.phone, a.seen, a.acted,
    floor(extract(epoch from now() - coalesce(greatest(a.seen, a.acted), pe.created_at)) / 86400)::int,
    (select count(distinct la.lead_id)::int from public.lead_activities la
      where la.actor_id = pe.id and la.kind = 'call' and la.created_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')),
    (select count(*)::int from public.tasks t
      where t.status = 'open' and private.task_targets(t.audience, t.assignee_id, pe.id, pe.role::text)
        and not exists (select 1 from public.task_completions c where c.task_id = t.id and c.user_id = pe.id))
  from people pe join acts a on a.id = pe.id
  order by 7 desc, pe.full_name;
$$;
revoke all on function public.get_team_activity() from public, anon;
grant execute on function public.get_team_activity() to authenticated;

create or replace function public.get_team_activity_with_email()
returns table (
  id uuid, full_name text, email text, role text, phone text, city text, district text,
  last_seen_at timestamptz, last_action_at timestamptz,
  idle_days integer, calls_today integer, open_tasks integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  return query
  with people as (
    select p.* from public.profiles p
    where p.is_active and p.role::text in ('founder', 'manager', 'sales', 'developer')
      and (private.current_app_role()::text = 'founder' or p.role::text <> 'founder')
  ), acts as (
    select pe.id,
      (select s.last_seen_at from public.staff_presence s where s.user_id = pe.id) as seen,
      greatest(
        (select max(a.created_at) from public.audit_logs a where a.actor_id = pe.id),
        (select max(la.created_at) from public.lead_activities la where la.actor_id = pe.id),
        (select max(pu.created_at) from public.project_updates pu where pu.author_id = pe.id)
      ) as acted
    from people pe
  )
  select pe.id, pe.full_name, pe.email, pe.role::text, pe.phone, pe.city, pe.district, a.seen, a.acted,
    floor(extract(epoch from now() - coalesce(greatest(a.seen, a.acted), pe.created_at)) / 86400)::int,
    (select count(distinct la.lead_id)::int from public.lead_activities la
      where la.actor_id = pe.id and la.kind = 'call'
        and la.created_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')),
    (select count(*)::int from public.tasks t
      where t.status = 'open' and private.task_targets(t.audience, t.assignee_id, pe.id, pe.role::text)
        and not exists (select 1 from public.task_completions c where c.task_id = t.id and c.user_id = pe.id))
  from people pe join acts a on a.id = pe.id
  order by 10 desc, pe.full_name;
end;
$$;
revoke all on function public.get_team_activity_with_email() from public, anon;
grant execute on function public.get_team_activity_with_email() to authenticated;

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
    -- One row per person and customer: repeated taps on one customer are one call.
    select distinct on (la.actor_id, la.lead_id) la.actor_id, la.lead_id, la.outcome
    from public.lead_activities la, b
    where la.kind = 'call' and la.created_at >= b.day_start and la.created_at < b.day_end
    order by la.actor_id, la.lead_id, (la.outcome = 'interested') desc, la.created_at desc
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
  v_level text;
begin
  for v_person in
    select p.id, p.role::text as role from public.profiles p
    where p.is_active and p.role::text in ('founder', 'manager', 'sales', 'developer')
  loop
    insert into private.daily_digests (user_id, digest_on) values (v_person.id, p_today)
      on conflict do nothing;
    if not found then
      continue;
    end if;

    -- Anyone without a usable UPI ID: remind them every morning. Sales cannot
    -- register customers until they add one. A UPI ID that is added and
    -- waiting for the founder is fine and is not nagged.
    if v_person.role <> 'founder'
       and not exists (select 1 from public.payout_accounts a where a.profile_id = v_person.id
                       and a.upi_id is not null and a.status <> 'rejected') then
      insert into public.notifications (user_id, title, body, link)
      values (v_person.id,
        case when v_person.role = 'sales' then 'Add your UPI ID to register customers' else 'Add your UPI ID to get paid' end,
        case when v_person.role = 'sales'
          then 'You cannot register new customers until your UPI ID is added, so your earnings can reach you. It takes one minute in Settings → Payout details. · UPI ID जोड़े बिना नया ग्राहक रजिस्टर नहीं हो सकता।'
          else 'Add your UPI ID in Settings → Payout details so ZEP can send your payout. · पेआउट पाने के लिए अपनी UPI ID जोड़ें।' end,
        '/settings#payout-details');
      v_count := v_count + 1;
    end if;
    continue when v_person.role = 'developer';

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
      v_yours := coalesce(v_yours, 0);
      -- Same levels as the app: under 30 too few, 30–59 average, 60–79 good, 80+ best.
      v_level := case when v_yours >= 80 then 'best — keep it up!'
                      when v_yours >= 60 then 'good. Push for 80 today.'
                      when v_yours >= 30 then 'average. Aim for 80 today.'
                      else 'too few. Aim for 80 calls today — only 2–3 in 100 say yes.' end;
      insert into public.notifications (user_id, title, body, link)
      values (
        v_person.id,
        case when v_due > 0 then 'Good morning — ' || v_due || ' call(s) to make today' else 'Good morning — find new customers today' end,
        left(
          case when v_new > 0 then v_new || ' new customer(s) not called yet. ' else '' end
          || 'Yesterday: ' || v_yours || ' call(s) — ' || v_level || ' '
          || 'Need numbers? Open Find customer → Google Maps.',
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
