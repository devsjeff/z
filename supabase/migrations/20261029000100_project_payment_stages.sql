-- Project payment plan: a founder-approved booking amount starts the build;
-- the final balance is requested only after a manager approves the preview.
-- Existing projects are grandfathered to avoid changing active contracts.

alter table public.projects add column payment_plan_version smallint;
update public.projects set payment_plan_version = 0;
alter table public.projects alter column payment_plan_version set default 1;
alter table public.projects alter column payment_plan_version set not null;
alter table public.projects add constraint projects_payment_plan_version_check
  check (payment_plan_version in (0, 1));

create or replace function private.project_agreed_total(p_project_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select v.total
      from public.quotes q
      join public.quote_versions v on v.quote_id = q.id and v.version = q.accepted_version
      where q.status = 'accepted'
        and (q.project_id = p_project_id or exists (
          select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
        ))
      order by q.accepted_at desc
      limit 1
    ),
    (select p.quote_amount from public.projects p where p.id = p_project_id)
  );
$$;

create or replace function private.booking_amount(p_total bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case when p_total is null or p_total <= 0 then 0 else
    least(p_total, greatest(100000::bigint, (((p_total * 30 / 100 + 50000) / 100000) * 100000)))
  end;
$$;

create or replace function private.project_paid_total(p_project_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(greatest(0, p.amount_paid - p.amount_refunded)), 0)::bigint
  from public.payments p
  where p.project_id = p_project_id;
$$;

-- Audit the amount actually stored in the ledger. Online checkout still passes
-- the full project total to its legacy insert function; the payment trigger
-- converts that row to the booking amount before the audit event is written.
create or replace function private.audit_as(
  p_actor uuid, p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_metadata jsonb := coalesce(p_metadata, '{}'::jsonb);
  v_amount bigint;
  v_currency text;
  v_kind public.payment_kind;
begin
  if p_action = 'payment.requested' and p_entity_type = 'payment' then
    select amount, currency, kind into v_amount, v_currency, v_kind
      from public.payments where id = p_entity_id;
    if found then
      v_metadata := v_metadata || jsonb_build_object(
        'amount', v_amount, 'currency', v_currency, 'kind', v_kind
      );
    end if;
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_actor, p_action, p_entity_type, p_entity_id, v_metadata);
end;
$$;

-- When a client accepts a written quote, turn the project onto the two-stage
-- payment plan. The accepted quote version itself is immutable.
create or replace function private.sync_accepted_quote_to_project()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid := new.project_id;
  v_total bigint;
begin
  if new.status <> 'accepted' or new.accepted_version is null then
    return new;
  end if;
  if v_project_id is null and new.lead_id is not null then
    select l.project_id into v_project_id from public.leads l where l.id = new.lead_id;
  end if;
  if v_project_id is null then
    return new;
  end if;
  select v.total into v_total from public.quote_versions v
    where v.quote_id = new.id and v.version = new.accepted_version;
  if v_total is not null then
    update public.projects set payment_plan_version = 1
      where id = v_project_id;
  end if;
  return new;
end;
$$;

drop trigger if exists quotes_sync_accepted_project on public.quotes;
create trigger quotes_sync_accepted_project
  after insert or update of status, accepted_version, project_id on public.quotes
  for each row execute function private.sync_accepted_quote_to_project();

create or replace function private.payment_start_clearance(p_project_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_total bigint;
  v_advance bigint;
  v_paid bigint;
begin
  select * into v_project from public.projects where id = p_project_id;
  if v_project.id is null then return 'Project not found'; end if;
  if v_project.payment_plan_version = 0 then return null; end if;
  v_total := private.project_agreed_total(p_project_id);
  if v_total is null or v_total <= 0 then
    return 'Add and confirm the written project total before starting the build';
  end if;
  v_advance := private.booking_amount(v_total);
  v_paid := private.project_paid_total(p_project_id);
  if exists (
    select 1 from public.payments p where p.project_id = p_project_id
      and p.status in ('refund_pending', 'disputed')
  ) then
    return 'A payment is under refund or dispute review';
  end if;
  if v_paid < v_advance then
    return 'The booking payment has not been confirmed by the payment provider';
  end if;
  return null;
end;
$$;

create or replace function private.payment_clearance(p_project_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_total bigint;
  v_paid bigint;
begin
  select * into v_project from public.projects where id = p_project_id;
  if v_project.id is null then return 'Project not found'; end if;

  -- Keep the established payment rule for contracts that were already active
  -- when this two-stage plan was introduced.
  if v_project.payment_plan_version = 0 then
    return case
      when exists (select 1 from public.payments p where p.project_id = p_project_id
        and p.status in ('awaiting_approval', 'approved', 'created', 'authorized', 'partially_paid'))
        then 'A payment request for this project is still unpaid'
      when not exists (select 1 from public.payments p where p.project_id = p_project_id
        and p.status in ('paid', 'partially_refunded') and p.amount_paid > 0)
        then 'No payment has been received for this project through the official payment link'
    end;
  end if;

  v_total := private.project_agreed_total(p_project_id);
  if v_total is null or v_total <= 0 then
    return 'The written project total is missing';
  end if;
  if exists (select 1 from public.payments p where p.project_id = p_project_id
      and p.status in ('awaiting_approval', 'approved', 'created', 'authorized', 'partially_paid', 'failed')) then
    return 'The final payment is still waiting to be confirmed';
  end if;
  if exists (select 1 from public.payments p where p.project_id = p_project_id
      and p.status in ('refund_pending', 'disputed')) then
    return 'A payment is under refund or dispute review';
  end if;
  v_paid := private.project_paid_total(p_project_id);
  if v_paid < v_total then
    return 'The full project balance has not been confirmed by the payment provider';
  end if;
  return null;
end;
$$;

-- Convert the existing one-shot online checkout charge into the agreed booking
-- amount. Only the trusted instant-order function can reach this special case.
create or replace function private.enforce_project_payment_stages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_advance bigint;
  v_paid bigint;
  v_existing bigint;
  v_source text;
  v_project public.projects;
begin
  select * into v_project from public.projects where id = new.project_id for update;
  if v_project.id is null or v_project.payment_plan_version = 0 then
    return new;
  end if;
  v_total := private.project_agreed_total(new.project_id);
  if v_total is null or v_total <= 0 then
    raise exception 'Add a written project total before requesting payment.';
  end if;
  if new.currency <> 'INR' then
    raise exception 'Project payment links must use INR.';
  end if;

  if new.kind = 'advance' and new.quote_id is not null then
    select q.source into v_source from public.quotes q where q.id = new.quote_id;
    if v_source = 'instant' and new.amount = v_total then
      new.amount := private.booking_amount(v_total);
    end if;
  end if;

  if new.kind = 'advance' then
    if v_project.status not in ('draft', 'submitted', 'manager_review', 'awaiting_assignment') then
      raise exception 'The booking payment must be settled before developer assignment.';
    end if;
    v_advance := private.booking_amount(v_total);
    if new.amount <> v_advance then
      raise exception 'The booking payment must be the approved amount of INR %.', to_char(v_advance / 100.0, 'FM999999999990.00');
    end if;
    if exists (select 1 from public.payments p where p.project_id = new.project_id and p.kind = 'advance'
      and p.status not in ('rejected', 'cancelled', 'expired')) then
      raise exception 'A booking payment already exists for this project. Use its existing payment link.';
    end if;
  elsif new.kind = 'final' then
    if v_project.status <> 'ready_for_delivery' then
      raise exception 'The final payment is requested only after the preview is approved.';
    end if;
    if private.payment_start_clearance(new.project_id) is not null then
      raise exception 'The booking payment must be confirmed before the final payment is requested.';
    end if;
    if exists (select 1 from public.payments p where p.project_id = new.project_id and p.amount_refunded > 0) then
      raise exception 'A refunded project payment needs founder review before another payment can be requested.';
    end if;
    if exists (select 1 from public.payments p where p.project_id = new.project_id and p.kind = 'final'
      and p.status not in ('rejected', 'cancelled', 'expired')) then
      raise exception 'A final payment request already exists. Use its existing payment link.';
    end if;
    v_paid := private.project_paid_total(new.project_id);
    v_existing := greatest(0, v_total - v_paid);
    if v_existing <= 0 or new.amount <> v_existing then
      raise exception 'The final payment must equal the remaining confirmed balance of INR %.', to_char(greatest(0, v_existing) / 100.0, 'FM999999999990.00');
    end if;
  else
    raise exception 'New projects use one booking payment and one final payment after preview approval.';
  end if;
  return new;
end;
$$;

drop trigger if exists payments_enforce_project_stages on public.payments;
create trigger payments_enforce_project_stages
  before insert on public.payments
  for each row execute function private.enforce_project_payment_stages();

-- Expired links no longer reserve part of the project total; paid or pending
-- requests still count toward the cap, preventing duplicate charges.
create or replace function private.guard_payment_against_project_quote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote bigint;
  v_requested bigint;
begin
  if new.status <> 'awaiting_approval' then return new; end if;
  select private.project_agreed_total(new.project_id) into v_quote;
  if v_quote is null then return new; end if;
  if v_quote <= 0 then raise exception 'Enter a positive written project quote before requesting payment.'; end if;
  if new.currency <> 'INR' then raise exception 'Project quotes and payment links must use INR.'; end if;
  select coalesce(sum(amount), 0) into v_requested
    from public.payments
    where project_id = new.project_id and currency = 'INR'
      and status not in ('rejected', 'cancelled', 'expired');
  if v_requested + new.amount > v_quote then
    raise exception 'This payment request would exceed the written project quote of INR %.', to_char(v_quote / 100.0, 'FM999999999990.00');
  end if;
  return new;
end;
$$;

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
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if v_project.status in ('cancelled', 'completed') then
    raise exception 'Payments cannot be requested for a closed project.';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then
    raise exception 'Enter an amount greater than zero.';
  end if;
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'The description must be 500 characters or fewer.';
  end if;

  if v_project.payment_plan_version = 0 then
    if v_project.status = 'draft' then
      raise exception 'Payments cannot be requested for a draft project.';
    end if;
    if v_currency !~ '^[A-Z]{3}$' then raise exception 'Currency must be a 3-letter code such as INR.'; end if;
  else
    v_total := private.project_agreed_total(p_project_id);
    if v_total is null or v_total <= 0 then
      raise exception 'Add and confirm the written project total before requesting payment.';
    end if;
    if v_currency <> 'INR' then raise exception 'Project payment links must use INR.'; end if;
    if p_kind = 'advance' then
      v_amount := private.booking_amount(v_total);
      if p_amount <> v_amount then
        raise exception 'The booking payment is INR % (about 30%%, rounded to the nearest INR 1,000).', to_char(v_amount / 100.0, 'FM999999999990.00');
      end if;
    elsif p_kind = 'final' then
      if v_project.status <> 'ready_for_delivery' then
        raise exception 'Request the final payment after the manager approves the preview.';
      end if;
      v_amount := greatest(0, v_total - private.project_paid_total(p_project_id));
      if p_amount <> v_amount or v_amount <= 0 then
        raise exception 'The final payment must match the remaining confirmed project balance.';
      end if;
    else
      raise exception 'Choose the booking payment or final payment stage.';
    end if;
  end if;

  select q.id into v_quote_id from public.quotes q
    where q.status = 'accepted' and (q.project_id = p_project_id or exists (
      select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
    ))
    order by q.accepted_at desc limit 1;

  insert into public.payments (project_id, quote_id, kind, description, amount, currency, requested_by, notify_customer)
  values (p_project_id, v_quote_id, p_kind, trim(coalesce(p_description, '')), p_amount, v_currency, auth.uid(), coalesce(p_notify_customer, false))
  returning id into v_id;

  perform private.notify_roles(array['founder']::public.app_role[], 'Payment request needs approval',
    v_project.title || ': ' || p_kind || ' ' || v_currency || ' ' || to_char(p_amount / 100.0, 'FM999999999990.00'),
    '/payments/' || v_id);
  perform private.audit('payment.requested', 'payment', v_id,
    jsonb_build_object('project_id', p_project_id, 'amount', p_amount, 'currency', v_currency, 'kind', p_kind));
  return v_id;
end;
$$;

create or replace function public.request_quote_payment(
  p_quote_id uuid, p_kind public.payment_kind, p_amount bigint default null, p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes;
  v_version public.quote_versions;
  v_project_id uuid;
  v_remaining bigint;
  v_amount bigint;
  v_payment_id uuid;
  v_project public.projects;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if v_quote.id is null then raise exception 'Quote not found.' using errcode = 'P0002'; end if;
  if v_quote.status <> 'accepted' then raise exception 'Payment can be requested only after the customer accepts the quote.'; end if;
  v_project_id := coalesce(v_quote.project_id, (select project_id from public.leads where id = v_quote.lead_id));
  if v_project_id is null then raise exception 'Convert the enquiry to a project before requesting payment.'; end if;
  if v_quote.project_id is null then update public.quotes set project_id = v_project_id where id = p_quote_id; end if;
  select * into v_version from public.quote_versions where quote_id = p_quote_id and version = v_quote.accepted_version;
  select * into v_project from public.projects where id = v_project_id for update;
  if v_project.payment_plan_version = 1 then
    if p_kind = 'advance' then
      v_amount := private.booking_amount(v_version.total);
      if p_amount is not null and p_amount <> v_amount then
        raise exception 'The booking payment is INR % (about 30%%, rounded to the nearest INR 1,000).', to_char(v_amount / 100.0, 'FM999999999990.00');
      end if;
    elsif p_kind = 'final' then
      if v_project.status <> 'ready_for_delivery' then raise exception 'Request the final balance after the manager approves the preview.'; end if;
      v_amount := greatest(0, v_version.total - private.project_paid_total(v_project_id));
      if p_amount is not null and p_amount <> v_amount then raise exception 'The final payment must match the remaining confirmed balance.'; end if;
    else
      raise exception 'Choose the booking payment or final payment stage.';
    end if;
    if v_amount <= 0 then raise exception 'There is no balance to request for this stage.'; end if;
  else
    select coalesce(sum(amount), 0) into v_remaining from public.payments
      where quote_id = p_quote_id and status not in ('rejected', 'cancelled', 'expired');
    v_remaining := v_version.total - v_remaining;
    if v_remaining <= 0 then raise exception 'Payment for the full quote amount has already been requested.'; end if;
    v_amount := coalesce(p_amount, v_remaining);
  end if;
  if v_amount <= 0 then raise exception 'The payment amount must be greater than zero.'; end if;

  v_payment_id := public.request_payment(v_project_id, p_kind, v_amount, v_version.currency,
    coalesce(nullif(trim(coalesce(p_description, '')), ''), 'Quote ' || v_quote.reference || ' (version ' || v_version.version || ')'), false);
  update public.payments set quote_id = p_quote_id where id = v_payment_id;
  return v_payment_id;
end;
$$;

create or replace function public.assign_project_team(p_project_id uuid, p_developer_ids uuid[], p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_lead uuid;
  v_co uuid;
  v_lead_name text;
  v_co_name text;
  v_link text := '/projects/' || p_project_id;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_old uuid[];
  v_new uuid[];
  v_dev uuid;
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if private.payment_start_clearance(p_project_id) is not null then
    raise exception 'Developer assignment is locked until the booking payment is confirmed. %', private.payment_start_clearance(p_project_id);
  end if;
  if p_developer_ids is null or cardinality(p_developer_ids) not between 1 and 2 then raise exception 'Choose one or two developers.'; end if;
  v_lead := p_developer_ids[1];
  v_co := case when cardinality(p_developer_ids) = 2 then p_developer_ids[2] end;
  if v_lead is null or v_lead = v_co then raise exception 'Choose two different developers.'; end if;
  if v_project.status in ('draft', 'completed', 'cancelled') then raise exception 'A % project cannot be assigned.', replace(v_project.status::text, '_', ' '); end if;
  if v_project.status = 'on_hold' then raise exception 'Resume the project before changing developers.'; end if;
  if v_project.developer_id is not distinct from v_lead and v_project.co_developer_id is not distinct from v_co then raise exception 'These developers are already assigned.'; end if;

  for v_dev in select unnest(array_remove(array[v_lead, v_co], null)) order by 1 loop
    if v_dev = v_lead then v_lead_name := private.claim_developer(v_dev, p_project_id);
    else v_co_name := private.claim_developer(v_dev, p_project_id); end if;
  end loop;
  v_old := array_remove(array[v_project.developer_id, v_project.co_developer_id], null);
  v_new := array_remove(array[v_lead, v_co], null);
  update public.projects set developer_id = v_lead, co_developer_id = v_co,
    manager_id = coalesce(manager_id, auth.uid()), last_activity_at = now() where id = p_project_id;

  if v_project.status in ('submitted', 'manager_review', 'awaiting_assignment') then
    perform private.apply_status(p_project_id, v_project.status, 'assigned',
      coalesce(v_note, 'Assigned to ' || v_lead_name || coalesce(' and ' || v_co_name, '')));
  else
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'review_note', 'everyone',
      'Developers changed to ' || v_lead_name || coalesce(' (lead) and ' || v_co_name, '') || coalesce('. ' || v_note, '.'));
  end if;
  foreach v_dev in array v_new loop
    if not v_dev = any (v_old) then perform private.notify(v_dev, 'New project assigned', v_project.title || ' (' || v_project.reference || ')', v_link); end if;
  end loop;
  foreach v_dev in array v_old loop
    if not v_dev = any (v_new) then perform private.notify(v_dev, 'Project reassigned', v_project.title || ' was assigned to another developer.', '/dashboard'); end if;
  end loop;
  perform private.notify(v_project.sales_agent_id, 'Developer assigned',
    v_lead_name || coalesce(' and ' || v_co_name, '') || ' are working on ' || v_project.title || '.', v_link);
  perform private.audit('project.assigned', 'project', p_project_id, jsonb_build_object(
    'from_developer', v_project.developer_id, 'from_co_developer', v_project.co_developer_id,
    'to_developer', v_lead, 'to_co_developer', v_co, 'note', v_note));
end;
$$;

create or replace function public.set_project_progress(p_project_id uuid, p_percent integer, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform private.require_role(array['founder', 'manager', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if private.actor_for(v_project) not in ('developer_assignee', 'manager', 'founder') then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  if v_project.status not in ('assigned', 'in_progress', 'revision_requested', 'internal_review') then
    raise exception 'Progress can only be updated while the project is being built.';
  end if;
  if private.payment_start_clearance(p_project_id) is not null then
    raise exception 'Progress updates are locked until the booking payment is confirmed. %', private.payment_start_clearance(p_project_id);
  end if;
  if p_percent is null or p_percent < 0 or p_percent > 100 then raise exception 'Progress must be between 0 and 100.'; end if;
  if char_length(coalesce(v_note, '')) > 5000 then raise exception 'The note is too long.'; end if;
  update public.projects set progress_percent = p_percent, last_activity_at = now() where id = p_project_id;
  if v_note is not null then
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'progress', 'everyone', v_note || ' (' || p_percent || '% complete)');
  end if;
end;
$$;

create or replace function public.set_project_links(p_project_id uuid, p_preview_url text, p_live_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_actor text;
  v_preview text := nullif(trim(coalesce(p_preview_url, '')), '');
  v_live text := nullif(trim(coalesce(p_live_url, '')), '');
  v_lines text[] := '{}';
begin
  perform private.require_role(array['founder', 'manager', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  v_actor := private.actor_for(v_project);
  if v_actor not in ('developer_assignee', 'manager', 'founder') then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  if v_project.status in ('draft', 'submitted', 'manager_review', 'awaiting_assignment', 'completed', 'cancelled') then
    raise exception 'Website links can be shared after the project is assigned.';
  end if;
  if v_preview is not null and (v_preview !~ '^https://[^\s/?#]+\.[^\s/?#]+' or char_length(v_preview) > 2048) then
    raise exception 'The preview URL must be a full https:// link.';
  end if;
  if v_live is not null and (v_live !~ '^https://[^\s/?#]+\.[^\s/?#]+' or char_length(v_live) > 2048) then
    raise exception 'The live URL must be a full https:// link.';
  end if;
  if v_project.payment_plan_version = 1 then
    if v_preview is distinct from v_project.preview_url and v_preview is not null
       and private.payment_start_clearance(p_project_id) is not null then
      raise exception 'A preview can be shared after the booking payment is confirmed.';
    end if;
    if v_live is distinct from v_project.live_url and v_live is not null then
      if private.current_app_role() = 'developer' then
        raise exception 'Only a manager or founder can add the live website link.' using errcode = '42501';
      end if;
      if v_project.status <> 'ready_for_delivery' then
        raise exception 'The live website link can be added after the preview is approved.';
      end if;
      if private.payment_clearance(p_project_id) is not null then
        raise exception 'The live website can be handed over after the full balance is confirmed.';
      end if;
    end if;
  end if;
  if v_project.preview_url is not distinct from v_preview and v_project.live_url is not distinct from v_live then return; end if;
  if v_project.preview_url is distinct from v_preview then v_lines := v_lines || coalesce('Preview URL: ' || v_preview, 'Preview URL removed'); end if;
  if v_project.live_url is distinct from v_live then v_lines := v_lines || coalesce('Live URL: ' || v_live, 'Live URL removed'); end if;
  update public.projects set preview_url = v_preview, live_url = v_live, last_activity_at = now() where id = p_project_id;
  insert into public.project_updates (project_id, author_id, kind, visibility, body)
  values (p_project_id, auth.uid(), 'delivery', 'everyone', array_to_string(v_lines, E'\n'));
  perform private.notify(v_project.sales_agent_id, 'Website link updated', v_project.title, '/projects/' || p_project_id);
  perform private.notify(v_project.manager_id, 'Website link updated', v_project.title, '/projects/' || p_project_id);
  perform private.audit('project.links_updated', 'project', p_project_id,
    jsonb_build_object('preview_url', v_preview, 'live_url', v_live));
end;
$$;

create or replace function public.transition_project(
  p_project_id uuid, p_to public.project_status, p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_actor text;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_link text := '/projects/' || p_project_id;
  v_payment_block text;
  v_total bigint;
  v_paid bigint;
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  v_actor := private.actor_for(v_project);
  if p_to = 'submitted' and v_project.status <> 'on_hold' then raise exception 'Use "Submit to managers" to submit a project.'; end if;
  if p_to = 'assigned' and v_project.status <> 'on_hold' then raise exception 'Use "Assign developer" to assign this project.'; end if;
  if not private.project_transition_allowed(v_project.status, p_to, v_actor) then
    raise exception 'You cannot move this project from "%" to "%".', replace(v_project.status::text, '_', ' '), replace(p_to::text, '_', ' ')
      using errcode = '42501';
  end if;
  if v_project.status = 'on_hold' and p_to <> 'cancelled' and p_to is distinct from v_project.status_before_hold then
    raise exception 'A project on hold can only resume to its previous stage (%).', replace(coalesce(v_project.status_before_hold::text, 'unknown'), '_', ' ');
  end if;
  if v_note is null and (p_to in ('revision_requested', 'on_hold', 'draft') or (p_to = 'cancelled' and v_project.status <> 'draft')) then
    raise exception 'Please add a short note explaining this change.';
  end if;
  if char_length(coalesce(v_note, '')) > 2000 then raise exception 'The note must be 2000 characters or fewer.'; end if;
  if p_to = 'internal_review' and v_project.preview_url is null and v_project.live_url is null then
    raise exception 'Add a preview URL before sending the work for review.';
  end if;
  if v_project.payment_plan_version = 1 and p_to in ('internal_review', 'ready_for_delivery') and v_project.preview_url is null then
    raise exception 'Add the preview URL before submitting or approving the preview.';
  end if;
  if p_to = 'in_progress' and private.payment_start_clearance(p_project_id) is not null then
    raise exception 'Work can start after the booking payment is confirmed. %', private.payment_start_clearance(p_project_id);
  end if;
  if p_to = 'delivered' and v_project.live_url is null then raise exception 'Add the live website link before handover.'; end if;
  if p_to in ('delivered', 'completed') then
    v_payment_block := private.payment_clearance(p_project_id);
    if v_payment_block is not null then
      if v_project.payment_plan_version = 0 and private.current_app_role() = 'founder' and v_note is not null then
        perform private.audit('project.payment_override', 'project', p_project_id,
          jsonb_build_object('to', p_to, 'reason', v_note, 'blocked_because', v_payment_block));
        perform private.notify_roles(array['founder']::public.app_role[], 'Payment check overridden',
          v_project.title || ' moved to ' || replace(p_to::text, '_', ' ') || ' without full payment: ' || v_note, v_link);
      elsif v_project.payment_plan_version = 0 and private.current_app_role() = 'founder' then
        raise exception '%. To continue anyway, add a note explaining why (it is recorded in the audit log).', v_payment_block;
      elsif v_project.payment_plan_version = 1 then
        raise exception '%. Projects on the two-stage payment plan cannot be handed over until the full balance is confirmed.', v_payment_block;
      else
        raise exception '%. Only the founder can override this.', v_payment_block;
      end if;
    end if;
  end if;

  perform private.apply_status(p_project_id, v_project.status, p_to, v_note);
  if p_to = 'ready_for_delivery' and v_project.payment_plan_version = 1 then
    v_total := private.project_agreed_total(p_project_id);
    v_paid := private.project_paid_total(p_project_id);
    if v_total is null or v_total <= 0 then raise exception 'Add the written project total before approving the preview.'; end if;
    if v_paid < v_total then
      perform public.request_payment(p_project_id, 'final', v_total - v_paid, 'INR', 'Final balance after preview approval', true);
    end if;
  end if;
  if p_to = 'revision_requested' then
    insert into public.project_updates (project_id, author_id, kind, visibility, body) values (p_project_id, auth.uid(), 'revision_request', 'everyone', v_note);
    perform private.notify(v_project.developer_id, 'Revisions requested', v_project.title || ': ' || v_note, v_link);
  elsif p_to = 'internal_review' then
    perform private.notify_roles(array['manager']::public.app_role[], 'Preview ready for review', v_project.title || ' is ready for review.', v_link);
  elsif p_to in ('ready_for_delivery', 'delivered', 'completed') then
    perform private.notify(v_project.sales_agent_id, 'Project ' || replace(p_to::text, '_', ' '), v_project.title || ' is now ' || replace(p_to::text, '_', ' ') || '.', v_link);
  elsif p_to = 'draft' then
    perform private.notify(v_project.sales_agent_id, 'More information needed', v_project.title || ' was returned: ' || v_note, v_link);
  elsif p_to in ('on_hold', 'cancelled') then
    perform private.notify(v_project.sales_agent_id, 'Project ' || replace(p_to::text, '_', ' '), v_project.title || coalesce(': ' || v_note, ''), v_link);
    perform private.notify(v_project.developer_id, 'Project ' || replace(p_to::text, '_', ' '), v_project.title || coalesce(': ' || v_note, ''), v_link);
  end if;
  perform private.audit('project.status_changed', 'project', p_project_id, jsonb_build_object('from', v_project.status, 'to', p_to, 'note', v_note));
end;
$$;

-- Client views use plain payment stages. The preview appears only after a
-- manager approves it; the live URL appears only after full payment and handover.
create or replace function private.client_project_json(p_project_id uuid, p_detail boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'reference', p.reference,
    'title', p.title,
    'business_name', c.business_name,
    'status', p.status,
    'progress_percent', p.progress_percent,
    'deadline', p.deadline,
    'preview_url', case when p.status in ('ready_for_delivery', 'delivered', 'completed') then p.preview_url end,
    'live_url', case when p.status in ('delivered', 'completed') and private.payment_clearance(p.id) is null then p.live_url end,
    'updated_at', p.last_activity_at,
    'package_name', p.package_name,
    'quote_amount', coalesce(private.project_agreed_total(p.id), p.quote_amount),
    'payment_summary', jsonb_build_object(
      'total', coalesce(private.project_agreed_total(p.id), p.quote_amount),
      'paid', private.project_paid_total(p.id),
      'balance', greatest(0, coalesce(private.project_agreed_total(p.id), p.quote_amount, 0) - private.project_paid_total(p.id)),
      'next_payment', (select jsonb_build_object(
        'kind', pay.kind, 'amount', pay.amount, 'status', pay.status,
        'pay_url', case when pay.status in ('created', 'failed', 'authorized', 'partially_paid') then pay.payment_link_url end)
        from public.payments pay where pay.project_id = p.id
          and pay.status not in ('paid', 'cancelled', 'expired')
        order by pay.created_at desc limit 1)
    ),
    'design', case when p.design_mode = 'template'
      then jsonb_build_object('name', p.template_snapshot ->> 'name', 'slug', p.template_snapshot ->> 'slug')
      when p.design_mode = 'custom' then jsonb_build_object('name', 'Custom design') end,
    'open_tickets', (select count(*) from public.support_tickets t where t.project_id = p.id and t.status not in ('resolved', 'closed'))
  ) || case when p_detail then jsonb_build_object(
    'pages', coalesce((select jsonb_agg(pp.name order by pp.sort_order) from public.project_pages pp where pp.project_id = p.id), '[]'::jsonb),
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at)
                          from public.project_status_history h where h.project_id = p.id), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
                            'reference', pay.reference, 'kind', pay.kind, 'amount', pay.amount,
                            'amount_paid', pay.amount_paid, 'amount_refunded', pay.amount_refunded,
                            'currency', pay.currency, 'status', pay.status, 'mode', pay.mode,
                            'pay_url', case when pay.status in ('created', 'failed', 'authorized', 'partially_paid') then pay.payment_link_url end)
                          order by pay.created_at)
                          from public.payments pay where pay.project_id = p.id
                            and pay.status <> 'cancelled'), '[]'::jsonb)
  ) else '{}'::jsonb end
  from public.projects p
  join public.clients c on c.id = p.client_id
  where p.id = p_project_id;
$$;

create or replace function public.get_public_quote(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes := private.quote_by_token(p_token, false);
  v_version public.quote_versions;
  v_payment public.payments;
  v_status text;
begin
  select * into v_version from public.quote_versions
    where quote_id = v_quote.id and version = coalesce(v_quote.accepted_version, v_quote.current_version);
  select * into v_payment from public.payments
    where quote_id = v_quote.id
    order by created_at desc limit 1;
  v_status := case when v_quote.status = 'sent' and v_version.valid_until < current_date then 'expired' else v_quote.status end;

  return jsonb_build_object(
    'reference', v_quote.reference,
    'status', v_status,
    'source', v_quote.source,
    'version', v_version.version,
    'customer_name', v_quote.customer_name,
    'customer_business', v_quote.customer_business,
    'package', v_version.package_snapshot - 'id' - 'price_version' - 'mode',
    'lines', v_version.lines,
    'currency', v_version.currency,
    'subtotal', v_version.subtotal,
    'adjustment', v_version.adjustment,
    'gst_mode', v_version.gst_mode,
    'gst_rate_bp', v_version.gst_rate_bp,
    'taxable_amount', v_version.taxable_amount,
    'tax_amount', v_version.tax_amount,
    'total', v_version.total,
    'terms', v_version.terms,
    'valid_until', v_version.valid_until,
    'accepted_at', v_quote.accepted_at,
    'accepted_by_name', v_quote.accepted_by_name,
    'declined_at', v_quote.declined_at,
    'payment', case when v_payment.id is null then null else jsonb_build_object(
      'reference', v_payment.reference,
      'kind', v_payment.kind,
      'status', v_payment.status,
      'amount', v_payment.amount,
      'currency', v_payment.currency,
      'mode', v_payment.mode,
      'pay_url', case when v_payment.status in ('created', 'failed', 'authorized', 'partially_paid') then v_payment.payment_link_url end,
      'paid', v_payment.status = 'paid'
    ) end
  );
end;
$$;

-- Internal payment helpers are called by SECURITY DEFINER functions and
-- triggers only. Do not make new private routines directly callable by users.
revoke all on function private.project_agreed_total(uuid), private.booking_amount(bigint),
  private.project_paid_total(uuid), private.sync_accepted_quote_to_project(),
  private.payment_start_clearance(uuid), private.enforce_project_payment_stages()
  from public, anon, authenticated;
grant execute on function private.project_agreed_total(uuid), private.booking_amount(bigint),
  private.project_paid_total(uuid), private.sync_accepted_quote_to_project(),
  private.payment_start_clearance(uuid), private.enforce_project_payment_stages()
  to service_role;
