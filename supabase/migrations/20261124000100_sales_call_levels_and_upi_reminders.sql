-- Sales call levels and payout reminders in the morning summary.
-- * Sales: yesterday's calls with the same levels the app shows (under 30
--   too few, 30–59 average, 60–79 good, 80+ best; goal 80).
-- * Anyone (not the founder) with earnings but no UPI ID gets a reminder,
--   developers included. Still at most one summary per person per day.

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

    -- Anyone with money waiting but no UPI ID: remind them every morning.
    if v_person.role <> 'founder'
       and coalesce((select sum(e.amount) from public.earnings_ledger e where e.beneficiary_id = v_person.id), 0) > 0
       and not exists (select 1 from public.payout_accounts a where a.profile_id = v_person.id
                       and a.upi_id is not null and a.status in ('pending_approval', 'verified')) then
      insert into public.notifications (user_id, title, body, link)
      values (v_person.id, 'Add your UPI ID to get paid',
        'You have earnings waiting. Add your UPI ID in My earnings so ZEP can send your payout. · कमाई पाने के लिए My earnings में अपनी UPI ID जोड़ें।',
        '/earnings');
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
        case when v_due > 0 then 'Good morning — ' || v_due || ' call(s) to make today' else 'Good morning — find new clients today' end,
        left(
          case when v_new > 0 then v_new || ' new client(s) not called yet. ' else '' end
          || 'Yesterday: ' || v_yours || ' call(s) — ' || v_level || ' '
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

