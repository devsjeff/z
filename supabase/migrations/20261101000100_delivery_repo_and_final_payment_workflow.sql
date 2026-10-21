-- Keep client source code in a private company repository. This URL is an
-- internal delivery reference and is intentionally absent from client JSON.
alter table public.projects
  add column repo_url text,
  add constraint projects_repo_url_check check (
    repo_url is null or (
      char_length(repo_url) <= 2048
      and repo_url ~ '^https://github\.com/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})/[A-Za-z0-9_.-]+(\.git)?/?$'
    )
  );

-- Staged projects must have the permanent company repo before entering review.
-- Keep the original 3-argument helper for the existing plan-0 transition matrix.
create or replace function private.project_transition_allowed(
  p_from public.project_status,
  p_to public.project_status,
  p_actor text,
  p_payment_plan_version smallint,
  p_repo_url text
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select private.project_transition_allowed(p_from, p_to, p_actor)
    and not (
      p_payment_plan_version = 1
      and p_to = 'internal_review'
      and nullif(trim(p_repo_url), '') is null
    );
$$;
revoke all on function private.project_transition_allowed(public.project_status, public.project_status, text, smallint, text)
  from public, anon, authenticated;
grant execute on function private.project_transition_allowed(public.project_status, public.project_status, text, smallint, text)
  to service_role;

-- Preserve the previous three-argument RPC for older clients; repository links
-- are append/update-only so an older client cannot accidentally erase one.
drop function public.set_project_links(uuid, text, text);
create function public.set_project_links(
  p_project_id uuid,
  p_preview_url text,
  p_live_url text,
  p_repo_url text default null
)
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
  v_repo text := nullif(trim(coalesce(p_repo_url, '')), '');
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
  if v_repo is not null and (
    char_length(v_repo) > 2048
    or v_repo !~ '^https://github\.com/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})/[A-Za-z0-9_.-]+(\.git)?/?$'
  ) then
    raise exception 'Enter a private company GitHub repository link.';
  end if;
  -- Blank repository input preserves the permanent repo link. A project may
  -- move repositories only by setting another valid company GitHub URL.
  v_repo := coalesce(v_repo, v_project.repo_url);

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

  if v_project.preview_url is not distinct from v_preview
     and v_project.live_url is not distinct from v_live
     and v_project.repo_url is not distinct from v_repo then
    return;
  end if;
  if v_project.preview_url is distinct from v_preview then
    v_lines := v_lines || coalesce('Preview URL: ' || v_preview, 'Preview URL removed');
  end if;
  if v_project.live_url is distinct from v_live then
    v_lines := v_lines || coalesce('Live URL: ' || v_live, 'Live URL removed');
  end if;

  update public.projects set preview_url = v_preview, live_url = v_live,
    repo_url = v_repo, last_activity_at = now()
  where id = p_project_id;

  if cardinality(v_lines) > 0 then
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'delivery', 'everyone', array_to_string(v_lines, E'\n'));
  end if;
  if v_project.repo_url is distinct from v_repo then
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'review_note', 'internal', 'Company repository link updated.');
    perform private.notify(v_project.developer_id, 'Company repository link updated', v_project.title, '/projects/' || p_project_id);
    perform private.notify(v_project.co_developer_id, 'Company repository link updated', v_project.title, '/projects/' || p_project_id);
    perform private.notify(v_project.manager_id, 'Company repository link updated', v_project.title, '/projects/' || p_project_id);
  end if;
  if cardinality(v_lines) > 0 then
    perform private.notify(v_project.sales_agent_id, 'Website link updated', v_project.title, '/projects/' || p_project_id);
    perform private.notify(v_project.manager_id, 'Website link updated', v_project.title, '/projects/' || p_project_id);
  end if;
  perform private.audit('project.links_updated', 'project', p_project_id,
    jsonb_build_object('preview_url', v_preview, 'live_url', v_live, 'repo_url', v_repo));
end;
$$;
revoke all on function public.set_project_links(uuid, text, text, text) from public, anon;
grant execute on function public.set_project_links(uuid, text, text, text) to authenticated, service_role;

-- A provider-confirmed refund makes any later balance a founder decision.
-- Keep the exact remaining-balance check, but allow the request to be created
-- for founder review after a completed (not pending or disputed) refund.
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
  v_has_refund boolean := false;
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
    select exists (select 1 from public.payments p where p.project_id = new.project_id and p.amount_refunded > 0)
      into v_has_refund;
    if exists (select 1 from public.payments p where p.project_id = new.project_id and p.status in ('refund_pending', 'disputed')) then
      raise exception 'A payment refund or dispute must be resolved before requesting the final balance.';
    end if;
    if private.payment_start_clearance(new.project_id) is not null and not v_has_refund then
      raise exception 'The booking payment must be confirmed before the final payment is requested.';
    end if;
    if v_has_refund and not exists (
      select 1 from public.payments p where p.project_id = new.project_id and p.kind = 'advance'
        and p.amount_paid > 0 and p.amount_refunded > 0 and p.status in ('partially_refunded', 'refunded')
    ) then
      raise exception 'A provider-confirmed booking refund requires founder review before another payment can be requested.';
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

-- Count paid amounts net of provider-confirmed refunds when enforcing the
-- total quote cap. Unpaid requests still reserve their full requested amount.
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
  select coalesce(sum(case
    when p.status in ('paid', 'partially_refunded', 'refunded') then greatest(p.amount_paid - p.amount_refunded, 0)
    else p.amount
  end), 0) into v_requested
    from public.payments p
    where p.project_id = new.project_id and p.currency = 'INR'
      and p.status not in ('rejected', 'cancelled', 'expired');
  if v_requested + new.amount > v_quote then
    raise exception 'This payment request would exceed the written project quote of INR %.', to_char(v_quote / 100.0, 'FM999999999990.00');
  end if;
  return new;
end;
$$;

-- Final payment requests for staged projects are system-approved after the
-- manager approves the preview. Every other request retains its existing gate.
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
  v_auto_approved boolean := false;
  v_has_refund boolean := false;
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if v_project.status = 'draft' then raise exception 'Payments cannot be requested for a draft project.'; end if;
  if v_project.status in ('cancelled', 'completed') then raise exception 'Payments cannot be requested for a closed project.'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then
    raise exception 'Enter an amount greater than zero.';
  end if;
  if char_length(coalesce(p_description, '')) > 500 then
    raise exception 'The description must be 500 characters or fewer.';
  end if;

  if v_project.payment_plan_version = 0 then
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
      select exists (select 1 from public.payments p where p.project_id = p_project_id and p.amount_refunded > 0)
        into v_has_refund;
      if exists (select 1 from public.payments p where p.project_id = p_project_id and p.status in ('refund_pending', 'disputed')) then
        raise exception 'A payment refund or dispute must be resolved before requesting the final balance.';
      end if;
      if private.payment_start_clearance(p_project_id) is not null and not v_has_refund then
        raise exception 'The booking payment must be confirmed before the final payment is requested.';
      end if;
      if v_has_refund and not exists (
        select 1 from public.payments p where p.project_id = p_project_id and p.kind = 'advance'
          and p.amount_paid > 0 and p.amount_refunded > 0 and p.status in ('partially_refunded', 'refunded')
      ) then
        raise exception 'A provider-confirmed booking refund requires founder review before another payment can be requested.';
      end if;
      if exists (select 1 from public.payments p where p.project_id = p_project_id and p.kind = 'final'
        and p.status not in ('rejected', 'cancelled', 'expired')) then
        raise exception 'A final payment request already exists. Use its existing payment link.';
      end if;
      v_amount := greatest(0, v_total - private.project_paid_total(p_project_id));
      if p_amount <> v_amount or v_amount <= 0 then
        raise exception 'The final payment must match the remaining confirmed project balance.';
      end if;
      v_auto_approved := not v_has_refund;
    else
      raise exception 'Choose the booking payment or final payment stage.';
    end if;
  end if;

  select q.id into v_quote_id from public.quotes q
    where q.status = 'accepted' and (q.project_id = p_project_id or exists (
      select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
    ))
    order by q.accepted_at desc limit 1;

  insert into public.payments (
    project_id, quote_id, kind, description, amount, currency,
    requested_by, notify_customer, status, approved_by, approved_at
  )
  values (
    p_project_id, v_quote_id, p_kind, trim(coalesce(p_description, '')), p_amount, v_currency,
    auth.uid(), coalesce(p_notify_customer, false),
    case when v_auto_approved then 'approved'::public.payment_status else 'awaiting_approval'::public.payment_status end,
    null, case when v_auto_approved then now() else null end
  )
  returning id into v_id;

  if v_auto_approved then
    perform private.audit('payment.final_auto_approved', 'payment', v_id,
      jsonb_build_object('project_id', p_project_id, 'amount', p_amount, 'currency', v_currency, 'approved_by', 'system_after_manager_preview_approval'));
  else
    perform private.notify_roles(array['founder']::public.app_role[], 'Payment request needs approval',
      v_project.title || ': ' || p_kind || ' ' || v_currency || ' ' || to_char(p_amount / 100.0, 'FM999999999990.00'),
      '/payments/' || v_id);
    perform private.audit('payment.requested', 'payment', v_id,
      jsonb_build_object('project_id', p_project_id, 'amount', p_amount, 'currency', v_currency, 'kind', p_kind));
  end if;
  return v_id;
end;
$$;
revoke all on function public.request_payment(uuid, public.payment_kind, bigint, text, text, boolean) from public, anon;
grant execute on function public.request_payment(uuid, public.payment_kind, bigint, text, text, boolean) to authenticated, service_role;

-- Notify the founder only after the manager has created the approved final link.
create or replace function public.attach_payment_link(
  p_payment_id uuid, p_mode public.payment_mode, p_link_id text, p_link_url text,
  p_expires_at timestamptz, p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_project public.projects;
  v_auto_final boolean := false;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_payment.status <> 'approved' or v_payment.razorpay_payment_link_id is not null then
    raise exception 'A payment link can only be created once, after approval.';
  end if;
  select * into v_project from public.projects where id = v_payment.project_id;
  v_auto_final := v_project.payment_plan_version = 1 and v_payment.kind = 'final' and v_payment.approved_by is null;
  update public.payments set
    status = 'created', mode = p_mode, razorpay_payment_link_id = p_link_id,
    payment_link_url = p_link_url, link_expires_at = p_expires_at, last_error = null
  where id = p_payment_id;
  perform private.audit_as(p_actor, 'payment.link_created', 'payment', p_payment_id,
    jsonb_build_object('mode', p_mode, 'link_id', p_link_id));
  if v_auto_final then
    perform private.notify_roles(array['founder']::public.app_role[], 'Final payment link sent',
      v_project.title || ': the client can now pay the final project balance.', '/payments/' || p_payment_id);
  end if;
end;
$$;
revoke all on function public.attach_payment_link(uuid, public.payment_mode, text, text, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.attach_payment_link(uuid, public.payment_mode, text, text, timestamptz, uuid) to service_role;

-- The manager may approve a staged preview only after both repository and
-- preview links exist. This retains all existing payment and handover checks.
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
  if v_project.payment_plan_version = 1 and p_to = 'internal_review'
     and nullif(trim(v_project.repo_url), '') is null then
    raise exception 'Add the company GitHub repo link first.';
  end if;
  if not private.project_transition_allowed(v_project.status, p_to, v_actor, v_project.payment_plan_version, v_project.repo_url) then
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
  if v_project.payment_plan_version = 1 and p_to = 'ready_for_delivery' and v_project.preview_url is null then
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
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'revision_request', 'everyone', v_note);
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
  perform private.audit('project.status_changed', 'project', p_project_id,
    jsonb_build_object('from', v_project.status, 'to', p_to, 'note', v_note));
end;
$$;
revoke all on function public.transition_project(uuid, public.project_status, text) from public, anon;
grant execute on function public.transition_project(uuid, public.project_status, text) to authenticated, service_role;
