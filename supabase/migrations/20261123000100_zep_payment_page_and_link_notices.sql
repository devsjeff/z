-- ZEP's own payment page and automatic "link ready" notices.
--
-- 1. public.get_public_payment(id): what the public /pay/link/<id> page needs
--    and nothing more — business name, stage, amount and the Razorpay link
--    while it can be paid. The id is a random UUID, shared by ZEP staff.
--    No commission, staff, provider ids or internal notes.
-- 2. When a payment link is attached, the sales person who brought the client
--    and any client account on the project are notified automatically, with
--    the rule "pay only on ZEP's page".

create or replace function public.get_public_payment(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_business text;
  v_state text;
  v_open boolean;
begin
  select * into v_payment from public.payments where id = p_id;
  if v_payment.id is null then
    return null;
  end if;
  select c.business_name into v_business
  from public.projects pr join public.clients c on c.id = pr.client_id
  where pr.id = v_payment.project_id;

  v_open := v_payment.payment_link_url is not null
    and v_payment.status in ('created', 'failed', 'partially_paid')
    and (v_payment.link_expires_at is null or v_payment.link_expires_at > now());
  v_state := case
    when v_payment.status in ('paid', 'partially_refunded', 'refunded', 'refund_pending', 'disputed') then 'paid'
    when v_payment.status = 'authorized' then 'processing'
    when v_open then 'pay'
    when v_payment.status in ('awaiting_approval', 'approved', 'created') then 'preparing'
    else 'closed'
  end;
  return jsonb_build_object(
    'reference', v_payment.reference,
    'business', v_business,
    'kind', v_payment.kind,
    'amount', v_payment.amount,
    'amount_paid', v_payment.amount_paid,
    'currency', v_payment.currency,
    'state', v_state,
    'pay_url', case when v_state = 'pay' then v_payment.payment_link_url end,
    'paid_at', v_payment.paid_at
  );
end;
$$;

revoke all on function public.get_public_payment(uuid) from public;
grant execute on function public.get_public_payment(uuid) to anon, authenticated;

create or replace function private.notify_payment_link_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_what text := case when new.kind = 'final' then 'Final payment' else 'Booking payment' end;
begin
  select * into v_project from public.projects where id = new.project_id;
  if v_project.sales_agent_id is not null then
    perform private.notify(v_project.sales_agent_id, v_what || ' link ready',
      v_project.title || ': share the ZEP payment page with the client from their client card.',
      '/projects/' || v_project.id);
  end if;
  insert into public.notifications (user_id, title, body, link)
  select a.user_id, 'Your ' || lower(v_what) || ' link is ready',
         'Pay only on ZEP''s secure payment page. ZEP staff never ask for payment to a personal UPI ID or QR code.',
         '/pay/link/' || new.id
  from public.client_project_access a
  join public.profiles p on p.id = a.user_id and p.is_active
  where a.project_id = new.project_id;
  return null;
end;
$$;

revoke all on function private.notify_payment_link_ready() from public, anon, authenticated;

drop trigger if exists payments_link_ready on public.payments;
create trigger payments_link_ready after update of payment_link_url on public.payments
  for each row when (old.payment_link_url is null and new.payment_link_url is not null)
  execute function private.notify_payment_link_ready();
