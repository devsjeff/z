-- ZEP: payment integrity and transparency.
--
-- Rules (enforced in the database, not just in the UI):
-- 1. A project can only be DELIVERED or COMPLETED when money has been received
--    through the official payment link (recorded only by apply_payment_event
--    from verified provider events) and no payment request is still open.
--    Staff still can never mark a payment as paid themselves.
-- 2. Only the founder can override rule 1, and only with a written reason,
--    which is audit-logged and notified to all founders.
-- 3. Anyone signed in (especially clients) can report a payment concern, for
--    example being asked to pay a personal UPI or bank account. Reports go to
--    the founder ONLY: managers, sales agents and developers cannot read them.

-- ---------------------------------------------------------------------------
-- Payment clearance
-- ---------------------------------------------------------------------------
create or replace function private.payment_clearance(p_project_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.payments
      where project_id = p_project_id
        and status in ('awaiting_approval', 'approved', 'created', 'authorized', 'partially_paid')
    ) then 'A payment request for this project is still unpaid'
    when not exists (
      select 1 from public.payments
      where project_id = p_project_id and status in ('paid', 'partially_refunded') and amount_paid > 0
    ) then 'No payment has been received for this project through the official payment link'
  end;
$$;

-- Read helper for the project page (same access as the project itself).
create or replace function public.project_payment_clearance(p_project_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.can_access_project(p_project_id) then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  return private.payment_clearance(p_project_id);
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
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  v_actor := private.actor_for(v_project);

  if p_to = 'submitted' and v_project.status <> 'on_hold' then
    raise exception 'Use "Submit to managers" to submit a project.';
  end if;
  if p_to = 'assigned' and v_project.status <> 'on_hold' then
    raise exception 'Use "Assign developer" to assign this project.';
  end if;
  if not private.project_transition_allowed(v_project.status, p_to, v_actor) then
    raise exception 'You cannot move this project from "%" to "%".',
      replace(v_project.status::text, '_', ' '), replace(p_to::text, '_', ' ')
      using errcode = '42501';
  end if;
  if v_project.status = 'on_hold' and p_to <> 'cancelled' and p_to is distinct from v_project.status_before_hold then
    raise exception 'A project on hold can only resume to its previous stage (%).',
      replace(coalesce(v_project.status_before_hold::text, 'unknown'), '_', ' ');
  end if;
  if v_note is null and (
    p_to in ('revision_requested', 'on_hold', 'draft')
    or (p_to = 'cancelled' and v_project.status <> 'draft')
  ) then
    raise exception 'Please add a short note explaining this change.';
  end if;
  if char_length(coalesce(v_note, '')) > 2000 then
    raise exception 'The note must be 2000 characters or fewer.';
  end if;
  if p_to = 'internal_review' and v_project.preview_url is null and v_project.live_url is null then
    raise exception 'Add a preview or live URL before sending the work for review.';
  end if;
  if p_to = 'delivered' and v_project.live_url is null then
    raise exception 'Add the live URL before marking the project delivered.';
  end if;

  -- Payment integrity: work is handed over only after money reached the
  -- company through the official payment link. Only the founder can override,
  -- with a written reason that is recorded in the audit log.
  if p_to in ('delivered', 'completed') then
    v_payment_block := private.payment_clearance(p_project_id);
    if v_payment_block is not null then
      if private.current_app_role() = 'founder' and v_note is not null then
        perform private.audit('project.payment_override', 'project', p_project_id,
          jsonb_build_object('to', p_to, 'reason', v_note, 'blocked_because', v_payment_block));
        perform private.notify_roles(array['founder']::public.app_role[], 'Payment check overridden',
          v_project.title || ' moved to ' || replace(p_to::text, '_', ' ') || ' without full payment: ' || v_note, v_link);
      elsif private.current_app_role() = 'founder' then
        raise exception '%. To continue anyway, add a note explaining why (it is recorded in the audit log).', v_payment_block;
      else
        raise exception '%. Only the founder can override this.', v_payment_block;
      end if;
    end if;
  end if;

  perform private.apply_status(p_project_id, v_project.status, p_to, v_note);

  if p_to = 'revision_requested' then
    insert into public.project_updates (project_id, author_id, kind, visibility, body)
    values (p_project_id, auth.uid(), 'revision_request', 'everyone', v_note);
    perform private.notify(v_project.developer_id, 'Revisions requested', v_project.title || ': ' || v_note, v_link);
  elsif p_to = 'internal_review' then
    perform private.notify_roles(array['manager']::public.app_role[], 'Ready for internal review',
      v_project.title || ' is ready for review.', v_link);
  elsif p_to in ('ready_for_delivery', 'delivered', 'completed') then
    perform private.notify(v_project.sales_agent_id, 'Project ' || replace(p_to::text, '_', ' '),
      v_project.title || ' is now ' || replace(p_to::text, '_', ' ') || '.', v_link);
  elsif p_to = 'draft' then
    perform private.notify(v_project.sales_agent_id, 'More information needed',
      v_project.title || ' was returned: ' || v_note, v_link);
  elsif p_to in ('on_hold', 'cancelled') then
    perform private.notify(v_project.sales_agent_id, 'Project ' || replace(p_to::text, '_', ' '), v_project.title || coalesce(': ' || v_note, ''), v_link);
    perform private.notify(v_project.developer_id, 'Project ' || replace(p_to::text, '_', ' '), v_project.title || coalesce(': ' || v_note, ''), v_link);
  end if;

  perform private.audit('project.status_changed', 'project', p_project_id,
    jsonb_build_object('from', v_project.status, 'to', p_to, 'note', v_note));
end;
$$;

-- ---------------------------------------------------------------------------
-- Payment concerns (founder-only)
-- ---------------------------------------------------------------------------
create table if not exists public.payment_concerns (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('PC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  reported_by uuid not null references public.profiles (id),
  project_id uuid references public.projects (id) on delete set null,
  message text not null check (char_length(message) between 10 and 2000),
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved')),
  founder_note text check (founder_note is null or char_length(founder_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_concerns_status_idx on public.payment_concerns (status, created_at desc);

revoke all on public.payment_concerns from anon, authenticated;
grant select on public.payment_concerns to authenticated;
grant all on public.payment_concerns to service_role;
alter table public.payment_concerns enable row level security;
drop policy if exists payment_concerns_select on public.payment_concerns;
-- Founders see every report; the reporter sees their own. Nobody else.
create policy payment_concerns_select on public.payment_concerns for select to authenticated
  using (private.is_founder() or reported_by = auth.uid());

create or replace function public.report_payment_concern(p_message text, p_project_id uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message text := trim(coalesce(p_message, ''));
  v_ref text;
  v_recent integer;
begin
  if private.current_app_role() is null then
    raise exception 'Please sign in.' using errcode = '42501';
  end if;
  if char_length(v_message) not between 10 and 2000 then
    raise exception 'Please describe what happened (10 to 2000 characters).';
  end if;
  if p_project_id is not null and not (
    private.can_access_project(p_project_id) or private.client_can_access_project(p_project_id)
  ) then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  select count(*) into v_recent from public.payment_concerns
    where reported_by = auth.uid() and created_at > now() - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'You have sent several reports recently. The founder will contact you.';
  end if;

  insert into public.payment_concerns (reported_by, project_id, message)
  values (auth.uid(), p_project_id, v_message)
  returning reference into v_ref;

  perform private.notify_roles(array['founder']::public.app_role[], 'Payment concern reported',
    v_ref || ': ' || left(v_message, 140), '/payments/concerns');
  -- Minimal audit metadata (the message itself stays in payment_concerns).
  perform private.audit('payment_concern.reported', 'payment_concern', null,
    jsonb_build_object('reference', v_ref, 'project_id', p_project_id));
  return v_ref;
end;
$$;

create or replace function public.update_payment_concern(p_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['founder']::public.app_role[]);
  if p_status not in ('open', 'investigating', 'resolved') then
    raise exception 'Choose a valid status.';
  end if;
  update public.payment_concerns
    set status = p_status, founder_note = nullif(trim(coalesce(p_note, '')), ''), updated_at = now()
    where id = p_id;
  if not found then
    raise exception 'Report not found.' using errcode = 'P0002';
  end if;
  perform private.audit('payment_concern.updated', 'payment_concern', p_id, jsonb_build_object('status', p_status));
end;
$$;

revoke all on function public.report_payment_concern(text, uuid) from public, anon;
revoke all on function public.update_payment_concern(uuid, text, text) from public, anon;
revoke all on function public.project_payment_clearance(uuid) from public, anon;
grant execute on function public.report_payment_concern(text, uuid) to authenticated;
grant execute on function public.update_payment_concern(uuid, text, text) to authenticated;
grant execute on function public.project_payment_clearance(uuid) to authenticated;
