-- ZEP: Enquiries CRM — pipeline, current owner, follow-ups, activity history
-- and duplicate detection.
--
-- Pipeline: new → contacted → qualified → quote_sent → won | lost
--   (rules in private.lead_transition_allowed, mirrored in
--   src/lib/domain/leads.ts; tests/db/leads-crm.test.ts fails if they diverge).
-- Attribution — how an enquiry arrived (source), who referred it
-- (referred_by) and who typed it in (created_by) — is written once and can
-- never change. Reassignment only moves the current owner (assigned_to).
-- Every change writes a lead_activities row in the same transaction.

-- ---------------------------------------------------------------------------
-- Status: add quote_sent / won ('converted' becomes 'won')
-- ---------------------------------------------------------------------------
alter table public.leads drop constraint if exists leads_status_check;
update public.leads set status = 'won' where status = 'converted';
alter table public.leads add constraint leads_status_check
  check (status in ('new', 'contacted', 'qualified', 'quote_sent', 'won', 'lost'));

-- Staff can now add enquiries that arrived by phone or walk-in.
alter table public.leads drop constraint if exists leads_source_check;
alter table public.leads add constraint leads_source_check
  check (source in ('direct', 'agent_link', 'staff_entry'));

-- ---------------------------------------------------------------------------
-- CRM columns
-- ---------------------------------------------------------------------------
alter table public.leads
  add column created_by uuid references public.profiles (id),
  add column follow_up_on date,
  add column follow_up_reminded_on date,
  add column last_activity_at timestamptz not null default now(),
  add column status_changed_at timestamptz not null default now(),
  add column lost_reason text not null default '' check (char_length(lost_reason) <= 500),
  -- Last 10 digits: "+91 98765 43210", "098765 43210" and "9876543210" match.
  add column phone_key text generated always as (right(regexp_replace(phone, '[^0-9]', '', 'g'), 10)) stored;

update public.leads set last_activity_at = updated_at, status_changed_at = updated_at;

create index leads_phone_key_idx on public.leads (phone_key);
create index leads_owner_idx on public.leads (assigned_to, status);
create index leads_created_by_idx on public.leads (created_by) where created_by is not null;
create index leads_follow_up_idx on public.leads (follow_up_on)
  where follow_up_on is not null and status in ('new', 'contacted', 'qualified', 'quote_sent');

-- Attribution is permanent, even for the service role.
create or replace function private.protect_lead_attribution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.source is distinct from old.source
     or new.referred_by is distinct from old.referred_by
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or new.reference is distinct from old.reference then
    raise exception 'How an enquiry arrived and who referred it cannot be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger leads_attribution_immutable before update on public.leads
  for each row execute function private.protect_lead_attribution();

-- Sales see enquiries they referred, typed in, or currently own.
drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads for select to authenticated
  using (
    private.is_manager_or_founder()
    or (private.current_app_role()::text = 'sales' and auth.uid() in (referred_by, assigned_to, created_by))
  );

-- ---------------------------------------------------------------------------
-- Activity history (append-only)
-- ---------------------------------------------------------------------------
create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  kind text not null check (kind in (
    'created', 'note', 'call', 'whatsapp', 'email', 'meeting', 'status_change', 'assignment', 'follow_up', 'converted'
  )),
  body text not null default '' check (char_length(body) <= 2000),
  from_status text,
  to_status text,
  from_owner uuid references public.profiles (id),
  to_owner uuid references public.profiles (id),
  follow_up_on date,
  created_at timestamptz not null default now()
);
create index lead_activities_lead_idx on public.lead_activities (lead_id, created_at desc);

-- History cannot be edited or removed (except together with its enquiry).
create or replace function private.prevent_lead_activity_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' or pg_trigger_depth() < 2 then
    raise exception 'Enquiry history is append-only.' using errcode = '42501';
  end if;
  return old;
end;
$$;
create trigger lead_activities_immutable before update or delete on public.lead_activities
  for each row execute function private.prevent_lead_activity_mutation();

revoke all on public.lead_activities from anon, authenticated;
grant select on public.lead_activities to authenticated;
grant select, insert on public.lead_activities to service_role;
alter table public.lead_activities enable row level security;
-- Visible exactly when the enquiry itself is visible (leads RLS applies inside).
create policy lead_activities_select on public.lead_activities for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));

-- Existing history: one "created" entry per enquiry plus any saved internal note.
insert into public.lead_activities (lead_id, actor_id, kind, body, created_at)
select id, null, 'created',
  case source when 'agent_link' then 'Enquiry received through a referral link' else 'Enquiry received from the website' end,
  created_at
from public.leads;
insert into public.lead_activities (lead_id, actor_id, kind, body, created_at)
select id, null, 'note', internal_note, updated_at from public.leads where internal_note <> '';

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.lead_transition_allowed(p_from text, p_to text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_from
    when 'new' then p_to in ('contacted', 'qualified', 'quote_sent', 'won', 'lost')
    when 'contacted' then p_to in ('qualified', 'quote_sent', 'won', 'lost')
    when 'qualified' then p_to in ('contacted', 'quote_sent', 'won', 'lost')
    when 'quote_sent' then p_to in ('qualified', 'won', 'lost')
    when 'lost' then p_to in ('contacted', 'qualified', 'quote_sent')
    else false
  end;
$$;

create or replace function private.phone_key(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10);
$$;

create or replace function private.add_lead_activity(
  p_lead_id uuid, p_kind text, p_body text,
  p_from_status text default null, p_to_status text default null,
  p_from_owner uuid default null, p_to_owner uuid default null, p_follow_up_on date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.lead_activities (lead_id, actor_id, kind, body, from_status, to_status, from_owner, to_owner, follow_up_on)
  values (p_lead_id, auth.uid(), p_kind, left(trim(coalesce(p_body, '')), 2000), p_from_status, p_to_status, p_from_owner, p_to_owner, p_follow_up_on);
  update public.leads set last_activity_at = now() where id = p_lead_id;
end;
$$;

-- Locks an enquiry the caller may work on: managers/founder always; a sales
-- agent when they own it (or, if nobody owns it, when they referred/added it).
create or replace function private.lock_lead_for_work(p_lead_id uuid)
returns public.leads
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_role(array['founder', 'manager', 'sales']::public.app_role[])::text;
  v_lead public.leads;
begin
  select * into v_lead from public.leads where id = p_lead_id for update;
  if v_lead.id is null
     or not (v_role in ('founder', 'manager') or coalesce(auth.uid() in (v_lead.referred_by, v_lead.assigned_to, v_lead.created_by), false)) then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if not (v_role in ('founder', 'manager') or coalesce(v_lead.assigned_to = auth.uid(), false)
          or (v_lead.assigned_to is null and coalesce(auth.uid() in (v_lead.referred_by, v_lead.created_by), false))) then
    raise exception 'Another team member owns this enquiry now. Ask a manager to reassign it to you.';
  end if;
  return v_lead;
end;
$$;

create or replace function private.check_follow_up_date(p_date date)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_date is not null and p_date < current_date then
    raise exception 'Choose today or a later date for the follow-up.';
  end if;
  if p_date is not null and p_date > current_date + 366 then
    raise exception 'Plan follow-ups within the next year.';
  end if;
end;
$$;

-- Every new enquiry (website, referral link, staff entry) starts its history.
create or replace function private.log_lead_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dup text;
begin
  select reference into v_dup from public.leads
  where phone_key = new.phone_key and id <> new.id order by created_at limit 1;
  insert into public.lead_activities (lead_id, actor_id, kind, body, to_status, to_owner, follow_up_on)
  values (
    new.id, new.created_by, 'created',
    case new.source
      when 'agent_link' then 'Enquiry received through a referral link'
      when 'direct' then 'Enquiry received from the website'
      else 'Enquiry added by staff'
    end || coalesce('. Same phone number as ' || v_dup || ' — possible duplicate.', ''),
    new.status, new.assigned_to, new.follow_up_on
  );
  return null;
end;
$$;
create trigger leads_log_created after insert on public.leads
  for each row execute function private.log_lead_created();

-- ---------------------------------------------------------------------------
-- Lead functions
-- ---------------------------------------------------------------------------
drop function if exists public.update_lead(uuid, text, uuid, text);

-- Staff entry for enquiries that arrived by phone, WhatsApp or walk-in.
-- A sales agent who adds an enquiry is credited for it (like a request they file).
create or replace function public.create_lead(p_lead jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_role(array['founder', 'manager', 'sales']::public.app_role[])::text;
  v_owner uuid := auth.uid();
  v_follow_up date := nullif(p_lead ->> 'follow_up_on', '')::date;
  v_id uuid;
begin
  if v_role in ('founder', 'manager') and nullif(p_lead ->> 'owner_id', '') is not null then
    v_owner := (p_lead ->> 'owner_id')::uuid;
    if not exists (select 1 from public.profiles where id = v_owner and is_active and role::text in ('sales', 'manager', 'founder')) then
      raise exception 'Enquiries can be owned only by active sales agents, managers or founders.';
    end if;
  end if;
  perform private.check_follow_up_date(v_follow_up);
  if coalesce(p_lead ->> 'service', '') not in ('website', 'ecommerce', 'custom_software', 'redesign', 'maintenance', 'other') then
    raise exception 'Choose the service the customer needs.';
  end if;

  insert into public.leads (name, phone, email, business_name, category, city, service, message, source,
                            referred_by, created_by, assigned_to, follow_up_on)
  values (
    trim(coalesce(p_lead ->> 'name', '')), trim(coalesce(p_lead ->> 'phone', '')),
    lower(trim(coalesce(p_lead ->> 'email', ''))), trim(coalesce(p_lead ->> 'business_name', '')),
    nullif(p_lead ->> 'category', '')::public.business_category, trim(coalesce(p_lead ->> 'city', '')),
    p_lead ->> 'service', trim(coalesce(p_lead ->> 'message', '')), 'staff_entry',
    case when v_role = 'sales' then auth.uid() end, auth.uid(), v_owner, v_follow_up
  )
  returning id into v_id;

  perform private.notify(v_owner, 'Enquiry assigned to you', trim(p_lead ->> 'name'), '/leads/' || v_id);
  perform private.audit('lead.created', 'lead', v_id, jsonb_build_object('source', 'staff_entry', 'owner', v_owner));
  return v_id;
end;
$$;

create or replace function public.set_lead_status(p_lead_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads := private.lock_lead_for_work(p_lead_id);
  v_note text := left(trim(coalesce(p_note, '')), 2000);
begin
  if p_status = v_lead.status then
    return;
  end if;
  if not private.lead_transition_allowed(v_lead.status, p_status) then
    raise exception 'This enquiry cannot move from % to %.', replace(v_lead.status, '_', ' '), replace(coalesce(p_status, '?'), '_', ' ');
  end if;
  if p_status = 'lost' and v_note = '' then
    raise exception 'Please add a short reason why the enquiry was lost.';
  end if;

  update public.leads set
    status = p_status,
    status_changed_at = now(),
    lost_reason = case when p_status = 'lost' then left(v_note, 500) else '' end,
    follow_up_on = case when p_status in ('won', 'lost') then null else follow_up_on end
  where id = p_lead_id;
  perform private.add_lead_activity(p_lead_id, 'status_change', v_note, v_lead.status, p_status);
  perform private.audit('lead.status_changed', 'lead', p_lead_id, jsonb_build_object('from', v_lead.status, 'to', p_status));
end;
$$;

-- Managers/founder move the current owner. Attribution stays untouched.
create or replace function public.assign_lead(p_lead_id uuid, p_owner uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  select * into v_lead from public.leads where id = p_lead_id for update;
  if v_lead.id is null then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if p_owner is not null and not exists (
    select 1 from public.profiles where id = p_owner and is_active and role::text in ('sales', 'manager', 'founder')
  ) then
    raise exception 'Enquiries can be owned only by active sales agents, managers or founders.';
  end if;
  if p_owner is not distinct from v_lead.assigned_to then
    return;
  end if;

  update public.leads set assigned_to = p_owner where id = p_lead_id;
  perform private.add_lead_activity(p_lead_id, 'assignment', p_note, null, null, v_lead.assigned_to, p_owner);
  if p_owner is not null then
    perform private.notify(p_owner, 'Enquiry assigned to you',
      v_lead.name || coalesce(' · ' || nullif(v_lead.business_name, ''), ''), '/leads/' || p_lead_id);
  end if;
  perform private.audit('lead.assigned', 'lead', p_lead_id, jsonb_build_object('from', v_lead.assigned_to, 'to', p_owner));
end;
$$;

create or replace function public.set_lead_follow_up(p_lead_id uuid, p_follow_up_on date, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads := private.lock_lead_for_work(p_lead_id);
begin
  if p_follow_up_on is not null and v_lead.status in ('won', 'lost') then
    raise exception 'Reopen the enquiry before planning a follow-up.';
  end if;
  perform private.check_follow_up_date(p_follow_up_on);
  if p_follow_up_on is not distinct from v_lead.follow_up_on and coalesce(trim(p_note), '') = '' then
    return;
  end if;
  update public.leads set follow_up_on = p_follow_up_on, follow_up_reminded_on = null where id = p_lead_id;
  perform private.add_lead_activity(p_lead_id, 'follow_up', p_note, null, null, null, null, p_follow_up_on);
end;
$$;

-- Notes and contact attempts. Contacting a "new" enquiry marks it contacted;
-- a contact clears a follow-up that was due unless a new date is given.
create or replace function public.log_lead_activity(p_lead_id uuid, p_kind text, p_body text, p_follow_up_on date default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads := private.lock_lead_for_work(p_lead_id);
  v_body text := left(trim(coalesce(p_body, '')), 2000);
  v_contact boolean := p_kind in ('call', 'whatsapp', 'email', 'meeting');
begin
  if not (v_contact or p_kind = 'note') then
    raise exception 'Choose note, call, WhatsApp, email or meeting.';
  end if;
  if p_kind = 'note' and v_body = '' then
    raise exception 'Please write the note.';
  end if;
  if p_follow_up_on is not null and v_lead.status in ('won', 'lost') then
    raise exception 'Reopen the enquiry before planning a follow-up.';
  end if;
  perform private.check_follow_up_date(p_follow_up_on);

  perform private.add_lead_activity(p_lead_id, p_kind, v_body, null, null, null, null, p_follow_up_on);
  if v_contact and v_lead.status = 'new' then
    update public.leads set status = 'contacted', status_changed_at = now() where id = p_lead_id;
    perform private.add_lead_activity(p_lead_id, 'status_change', 'Marked contacted automatically', 'new', 'contacted');
  end if;
  if p_follow_up_on is not null then
    update public.leads set follow_up_on = p_follow_up_on, follow_up_reminded_on = null where id = p_lead_id;
  elsif v_contact and v_lead.follow_up_on <= current_date then
    update public.leads set follow_up_on = null where id = p_lead_id;
  end if;
  perform private.audit('lead.activity_logged', 'lead', p_lead_id, jsonb_build_object('kind', p_kind));
end;
$$;

-- Other enquiries with the same phone number. Sales agents only see the
-- details of enquiries they could open anyway; others are reported without
-- details so they can ask a manager.
create or replace function public.find_lead_duplicates(p_phone text, p_exclude uuid default null)
returns table (id uuid, reference text, name text, status text, owner_name text, created_at timestamptz, visible boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_role(array['founder', 'manager', 'sales']::public.app_role[])::text;
  v_key text := private.phone_key(p_phone);
begin
  if char_length(v_key) < 7 then
    return;
  end if;
  return query
  select
    case when v.ok then l.id end, case when v.ok then l.reference end, case when v.ok then l.name end,
    case when v.ok then l.status end, case when v.ok then o.full_name end, l.created_at, v.ok
  from public.leads l
  left join public.profiles o on o.id = l.assigned_to
  cross join lateral (select v_role in ('founder', 'manager') or coalesce(auth.uid() in (l.referred_by, l.assigned_to, l.created_by), false) as ok) v
  where l.phone_key = v_key and l.id is distinct from p_exclude
  order by l.created_at desc
  limit 20;
end;
$$;

-- Creates a draft project from an enquiry, keeping the attribution, and marks it won.
create or replace function public.convert_lead_to_project(p_lead_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_client_id uuid;
  v_project_id uuid;
  v_owner uuid;
begin
  v_lead := private.lock_lead_for_work(p_lead_id);
  if v_lead.project_id is not null then
    return v_lead.project_id;
  end if;

  v_client_id := private.write_client(null, jsonb_build_object(
    'contact_name', v_lead.name, 'phone', v_lead.phone, 'email', v_lead.email,
    'business_name', coalesce(nullif(v_lead.business_name, ''), v_lead.name),
    'category', coalesce(v_lead.category::text, 'other'), 'city', v_lead.city
  ), auth.uid());

  -- The referring agent owns the request (and earns commission); otherwise the person converting it.
  v_owner := coalesce(v_lead.referred_by, auth.uid());
  insert into public.projects (client_id, title, requirements, sales_agent_id, acquisition, referral_agent_id,
                               commission_percent, discount_percent, lead_id)
  values (
    v_client_id,
    left(coalesce(nullif(v_lead.business_name, ''), v_lead.name) || ' website', 200),
    left(trim(
      'Website enquiry ' || v_lead.reference || ' (' || replace(v_lead.service, '_', ' ') || ').' ||
      case when v_lead.template_id is not null then E'\nDesign the customer liked: ' || v_lead.template_id else '' end ||
      case when v_lead.message <> '' then E'\n\n' || v_lead.message else '' end), 5000),
    v_owner,
    case when v_lead.referred_by is null then 'direct' when v_lead.source = 'staff_entry' then 'agent' else 'agent_referral' end,
    v_lead.referred_by,
    case when v_lead.referred_by is null then null else private.setting_percent('agent_commission_percent') end,
    case when v_lead.referred_by is null then private.setting_percent('direct_discount_percent') else null end,
    v_lead.id
  )
  returning id into v_project_id;

  insert into public.project_status_history (project_id, from_status, to_status, changed_by, note)
  values (v_project_id, null, 'draft', auth.uid(), 'Created from website enquiry ' || v_lead.reference);
  update public.leads set
    status = 'won', project_id = v_project_id, follow_up_on = null, lost_reason = '',
    status_changed_at = case when status = 'won' then status_changed_at else now() end
  where id = p_lead_id;
  perform private.add_lead_activity(p_lead_id, 'converted', 'Converted to a project request', v_lead.status, 'won');
  perform private.audit('lead.converted', 'lead', p_lead_id, jsonb_build_object('project_id', v_project_id));
  return v_project_id;
end;
$$;

-- Daily reminder (service role, from /api/cron/lead-reminders): one
-- notification per enquiry per day for follow-ups due today or overdue.
create or replace function public.send_lead_follow_up_reminders(p_today date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with due as (
    update public.leads l set follow_up_reminded_on = p_today
    where l.follow_up_on <= p_today
      and l.status in ('new', 'contacted', 'qualified', 'quote_sent')
      and (l.follow_up_reminded_on is null or l.follow_up_reminded_on < p_today)
    returning l.id, l.name, l.reference, l.follow_up_on, coalesce(l.assigned_to, l.referred_by, l.created_by) as owner
  )
  insert into public.notifications (user_id, title, body, link)
  select due.owner,
         case when due.follow_up_on < p_today then 'Overdue follow-up' else 'Follow-up due today' end,
         due.name || ' · ' || due.reference, '/leads/' || due.id
  from due join public.profiles p on p.id = due.owner and p.is_active;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.protect_lead_attribution(), private.prevent_lead_activity_mutation(), private.lead_transition_allowed(text, text),
  private.phone_key(text), private.add_lead_activity(uuid, text, text, text, text, uuid, uuid, date),
  private.lock_lead_for_work(uuid), private.check_follow_up_date(date), private.log_lead_created(),
  public.create_lead(jsonb), public.set_lead_status(uuid, text, text), public.assign_lead(uuid, uuid, text),
  public.set_lead_follow_up(uuid, date, text), public.log_lead_activity(uuid, text, text, date),
  public.find_lead_duplicates(text, uuid), public.convert_lead_to_project(uuid), public.send_lead_follow_up_reminders(date)
from public, anon, authenticated;

grant execute on function
  public.create_lead(jsonb), public.set_lead_status(uuid, text, text), public.assign_lead(uuid, uuid, text),
  public.set_lead_follow_up(uuid, date, text), public.log_lead_activity(uuid, text, text, date),
  public.find_lead_duplicates(text, uuid), public.convert_lead_to_project(uuid)
to authenticated;

grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
