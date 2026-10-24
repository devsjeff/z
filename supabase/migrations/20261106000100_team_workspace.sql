-- ZEP: team workspace — personal notes and to-dos (with limits), tasks from
-- the founder / managers, announcements, call outcomes for sales, activity
-- tracking (who has gone quiet) and the counts shown on the menu.
--
-- Rules:
-- * Notes are private to their owner. Limits stop junk: 300 characters, 50
--   open items, 40 new items a day, no duplicates, must contain letters/digits.
-- * Tasks: the founder can give a task to anyone or to a group; a manager to
--   anyone except a founder. Each person ticks their own copy.
-- * Announcements: the founder can announce to everyone (including other
--   founders and clients); a manager to everyone except founders.
-- * Call outcomes (sales): one tap records the call, moves the enquiry along
--   the pipeline, and schedules the call-back. History stays append-only.
-- * Activity: last time each person used the app, and their last recorded
--   action, so the founder / managers can see who has gone quiet.

-- ---------------------------------------------------------------------------
-- Presence
-- ---------------------------------------------------------------------------
create table public.staff_presence (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
revoke all on public.staff_presence from anon, authenticated;
grant select on public.staff_presence to authenticated;
grant all on public.staff_presence to service_role;
alter table public.staff_presence enable row level security;
create policy staff_presence_select on public.staff_presence for select to authenticated
  using (user_id = auth.uid() or private.is_manager_or_founder());

-- Called by the app at most every few minutes per person.
create or replace function public.touch_last_seen()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.staff_presence (user_id, last_seen_at)
  select auth.uid(), now()
  where private.current_app_role() is not null
  on conflict (user_id) do update set last_seen_at = now()
  where public.staff_presence.last_seen_at < now() - interval '2 minutes';
$$;

-- ---------------------------------------------------------------------------
-- Personal notes and to-dos
-- ---------------------------------------------------------------------------
create table public.staff_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'todo' check (kind in ('note', 'todo')),
  body text not null check (char_length(trim(body)) between 1 and 300),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index staff_notes_owner_idx on public.staff_notes (owner_id, created_at desc);
revoke all on public.staff_notes from anon, authenticated;
grant select on public.staff_notes to authenticated;
grant all on public.staff_notes to service_role;
alter table public.staff_notes enable row level security;
create policy staff_notes_select on public.staff_notes for select to authenticated using (owner_id = auth.uid());

create or replace function public.add_my_note(p_body text, p_kind text default 'todo')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_body text := regexp_replace(trim(coalesce(p_body, '')), '\s+', ' ', 'g');
  v_id uuid;
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  if p_kind not in ('note', 'todo') then
    raise exception 'Choose note or to-do.';
  end if;
  if char_length(v_body) < 2 or char_length(v_body) > 300 then
    raise exception 'Write between 2 and 300 characters.';
  end if;
  if v_body !~ '[[:alnum:]]' or v_body ~ '(.)\1{9,}' then
    raise exception 'Write a real note (letters or numbers, no long repeated characters).';
  end if;
  perform pg_advisory_xact_lock(hashtext('notes:' || v_me::text));
  if (select count(*) from public.staff_notes where owner_id = v_me and done_at is null) >= 50 then
    raise exception 'You already have 50 open notes. Tick off or delete some first.';
  end if;
  if (select count(*) from public.staff_notes where owner_id = v_me and created_at > now() - interval '1 day') >= 40 then
    raise exception 'You can add up to 40 notes a day.';
  end if;
  if exists (select 1 from public.staff_notes where owner_id = v_me and done_at is null and lower(body) = lower(v_body)) then
    raise exception 'You already have this note.';
  end if;
  insert into public.staff_notes (owner_id, kind, body) values (v_me, p_kind, v_body) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.set_my_note_done(p_note_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  update public.staff_notes set done_at = case when p_done then coalesce(done_at, now()) end
  where id = p_note_id and owner_id = auth.uid();
  if not found then
    raise exception 'Note not found.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.delete_my_note(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[]);
  delete from public.staff_notes where id = p_note_id and owner_id = auth.uid();
  if not found then
    raise exception 'Note not found.' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tasks from the founder / managers
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('TSK'),
  title text not null check (char_length(trim(title)) between 3 and 140),
  details text not null default '' check (char_length(details) <= 1000),
  audience text not null check (audience in ('person', 'all_staff', 'managers', 'sales', 'developers')),
  assignee_id uuid references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  due_on date,
  priority text not null default 'normal' check (priority in ('normal', 'high')),
  status text not null default 'open' check (status in ('open', 'cancelled')),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check ((audience = 'person') = (assignee_id is not null))
);
create index tasks_open_idx on public.tasks (created_at desc) where status = 'open';
create index tasks_assignee_idx on public.tasks (assignee_id) where assignee_id is not null;

create table public.task_completions (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  done_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

-- Is this task meant for this person? (Group tasks never include founders.)
create or replace function private.task_targets(p_audience text, p_assignee uuid, p_user uuid, p_role text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_audience
    when 'person' then p_assignee = p_user
    when 'all_staff' then p_role in ('manager', 'sales', 'developer')
    when 'managers' then p_role = 'manager'
    when 'sales' then p_role = 'sales'
    when 'developers' then p_role = 'developer'
    else false end;
$$;

revoke all on public.tasks, public.task_completions from anon, authenticated;
grant select on public.tasks, public.task_completions to authenticated;
grant all on public.tasks, public.task_completions to service_role;
alter table public.tasks enable row level security;
alter table public.task_completions enable row level security;
create policy tasks_select on public.tasks for select to authenticated using (
  private.is_manager_or_founder() or created_by = auth.uid()
  or private.task_targets(audience, assignee_id, auth.uid(), private.current_app_role()::text)
);
create policy task_completions_select on public.task_completions for select to authenticated using (
  user_id = auth.uid() or private.is_manager_or_founder()
);

create or replace function public.create_task(
  p_title text, p_details text, p_audience text, p_assignee_id uuid, p_due_on date, p_priority text, p_project_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.require_role(array['founder', 'manager']::public.app_role[]);
  v_title text := trim(coalesce(p_title, ''));
  v_details text := trim(coalesce(p_details, ''));
  v_target_role text;
  v_id uuid;
begin
  if char_length(v_title) not between 3 and 140 then
    raise exception 'Give the task a short title (3 to 140 characters).';
  end if;
  if char_length(v_details) > 1000 then
    raise exception 'Keep the details under 1000 characters.';
  end if;
  if p_audience not in ('person', 'all_staff', 'managers', 'sales', 'developers') then
    raise exception 'Choose who should do this task.';
  end if;
  if p_audience = 'person' then
    select role::text into v_target_role from public.profiles where id = p_assignee_id and is_active;
    if v_target_role is null or v_target_role = 'client' then
      raise exception 'Choose an active team member.';
    end if;
    if v_target_role = 'founder' and v_role <> 'founder' then
      raise exception 'Managers cannot give tasks to the founder.' using errcode = '42501';
    end if;
  end if;
  if p_due_on is not null and (p_due_on < current_date or p_due_on > current_date + 365) then
    raise exception 'Choose a due date from today up to one year ahead.';
  end if;
  if coalesce(p_priority, 'normal') not in ('normal', 'high') then
    raise exception 'Choose normal or high priority.';
  end if;
  if p_project_id is not null and not exists (select 1 from public.projects where id = p_project_id) then
    raise exception 'Project not found.';
  end if;
  if (select count(*) from public.tasks where created_by = auth.uid() and created_at > now() - interval '1 day') >= 40 then
    raise exception 'You can create up to 40 tasks a day.';
  end if;

  insert into public.tasks (title, details, audience, assignee_id, project_id, due_on, priority, created_by)
  values (v_title, v_details, p_audience, case when p_audience = 'person' then p_assignee_id end, p_project_id, p_due_on,
          coalesce(p_priority, 'normal'), auth.uid())
  returning id into v_id;

  insert into public.notifications (user_id, title, body, link)
  select p.id, case when coalesce(p_priority, 'normal') = 'high' then 'Urgent task: ' else 'New task: ' end || left(v_title, 150),
         left(coalesce(nullif(v_details, ''), 'Open your dashboard to see it.'), 300), '/tasks'
  from public.profiles p
  where p.is_active and p.id <> auth.uid()
    and private.task_targets(p_audience, p_assignee_id, p.id, p.role::text);
  perform private.audit('task.created', 'task', v_id, jsonb_build_object('audience', p_audience, 'assignee', p_assignee_id));
  return v_id;
end;
$$;

create or replace function public.set_task_done(p_task_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[])::text;
  v_task public.tasks;
begin
  select * into v_task from public.tasks where id = p_task_id;
  if v_task.id is null or not private.task_targets(v_task.audience, v_task.assignee_id, auth.uid(), v_role) then
    raise exception 'Task not found.' using errcode = 'P0002';
  end if;
  if v_task.status <> 'open' then
    raise exception 'This task was cancelled.';
  end if;
  if p_done then
    insert into public.task_completions (task_id, user_id) values (p_task_id, auth.uid()) on conflict do nothing;
    if found then
      perform private.notify(v_task.created_by, 'Task done',
        (select full_name from public.profiles where id = auth.uid()) || ' finished: ' || left(v_task.title, 150), '/tasks');
    end if;
  else
    delete from public.task_completions where task_id = p_task_id and user_id = auth.uid();
  end if;
  perform private.audit(case when p_done then 'task.done' else 'task.reopened' end, 'task', p_task_id, '{}'::jsonb);
end;
$$;

create or replace function public.cancel_task(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.require_role(array['founder', 'manager']::public.app_role[]);
  v_task public.tasks;
begin
  select * into v_task from public.tasks where id = p_task_id for update;
  if v_task.id is null then
    raise exception 'Task not found.' using errcode = 'P0002';
  end if;
  if v_task.created_by <> auth.uid() and v_role <> 'founder' then
    raise exception 'Only the person who created the task (or the founder) can cancel it.' using errcode = '42501';
  end if;
  update public.tasks set status = 'cancelled', cancelled_at = now() where id = p_task_id and status = 'open';
  perform private.audit('task.cancelled', 'task', p_task_id, '{}'::jsonb);
end;
$$;

-- My open tasks (and ones I finished in the last 3 days).
create or replace function public.get_my_tasks()
returns table (id uuid, reference text, title text, details text, due_on date, priority text, project_id uuid,
               created_by_name text, created_at timestamptz, done boolean, group_task boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.reference, t.title, t.details, t.due_on, t.priority, t.project_id, p.full_name, t.created_at,
         c.done_at is not null, t.audience <> 'person'
  from public.tasks t
  join public.profiles p on p.id = t.created_by
  left join public.task_completions c on c.task_id = t.id and c.user_id = auth.uid()
  where t.status = 'open'
    and private.task_targets(t.audience, t.assignee_id, auth.uid(), private.current_app_role()::text)
    and (c.done_at is null or c.done_at > now() - interval '3 days')
  order by c.done_at is not null, t.priority = 'high' desc, t.due_on nulls last, t.created_at desc
  limit 100;
$$;

-- Founder / manager: tasks they can see, with how many people finished.
create or replace function public.get_team_tasks()
returns table (id uuid, reference text, title text, audience text, assignee_name text, due_on date, priority text,
               created_by_name text, created_at timestamptz, targets integer, done integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.reference, t.title, t.audience, a.full_name, t.due_on, t.priority, cb.full_name, t.created_at,
    (select count(*)::int from public.profiles p where p.is_active and private.task_targets(t.audience, t.assignee_id, p.id, p.role::text)),
    (select count(*)::int from public.task_completions c where c.task_id = t.id)
  from public.tasks t
  join public.profiles cb on cb.id = t.created_by
  left join public.profiles a on a.id = t.assignee_id
  where t.status = 'open' and private.is_manager_or_founder()
  order by t.created_at desc
  limit 100;
$$;

-- ---------------------------------------------------------------------------
-- Announcements
-- ---------------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 3 and 120),
  body text not null default '' check (char_length(body) <= 1500),
  audience text not null check (audience in ('everyone', 'managers', 'sales', 'developers', 'clients', 'person')),
  person_id uuid references public.profiles (id) on delete cascade,
  important boolean not null default false,
  show_until date not null,
  created_by uuid not null references public.profiles (id),
  created_by_role text not null check (created_by_role in ('founder', 'manager')),
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  check ((audience = 'person') = (person_id is not null))
);
create index announcements_live_idx on public.announcements (show_until desc) where withdrawn_at is null;

create table public.announcement_reads (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

-- Who receives an announcement. A manager's "everyone" never includes founders.
create or replace function private.announcement_targets(p_audience text, p_person uuid, p_creator_role text, p_user uuid, p_role text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_audience
    when 'person' then p_person = p_user
    when 'everyone' then p_role in ('manager', 'sales', 'developer') or (p_role = 'founder' and p_creator_role = 'founder')
    when 'managers' then p_role = 'manager'
    when 'sales' then p_role = 'sales'
    when 'developers' then p_role = 'developer'
    when 'clients' then p_role = 'client'
    else false end;
$$;

revoke all on public.announcements, public.announcement_reads from anon, authenticated;
grant select on public.announcements, public.announcement_reads to authenticated;
grant all on public.announcements, public.announcement_reads to service_role;
alter table public.announcements enable row level security;
alter table public.announcement_reads enable row level security;
create policy announcements_select on public.announcements for select to authenticated using (
  private.current_app_role()::text = 'founder' or created_by = auth.uid()
  or (private.current_app_role()::text = 'manager' and created_by_role = 'manager')
  or (withdrawn_at is null and show_until >= current_date
      and private.announcement_targets(audience, person_id, created_by_role, auth.uid(), private.current_app_role()::text))
);
create policy announcement_reads_select on public.announcement_reads for select to authenticated using (user_id = auth.uid());

create or replace function public.create_announcement(
  p_title text, p_body text, p_audience text, p_person_id uuid, p_important boolean, p_show_days integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_role(array['founder', 'manager']::public.app_role[])::text;
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_person_role text;
  v_id uuid;
begin
  if char_length(v_title) not between 3 and 120 then
    raise exception 'Write a short headline (3 to 120 characters).';
  end if;
  if char_length(v_body) > 1500 then
    raise exception 'Keep the message under 1500 characters.';
  end if;
  if p_audience not in ('everyone', 'managers', 'sales', 'developers', 'clients', 'person') then
    raise exception 'Choose who should see this announcement.';
  end if;
  if p_audience = 'person' then
    select role::text into v_person_role from public.profiles where id = p_person_id and is_active;
    if v_person_role is null then
      raise exception 'Choose an active person.';
    end if;
    if v_person_role = 'founder' and v_role <> 'founder' then
      raise exception 'Managers cannot send announcements to the founder.' using errcode = '42501';
    end if;
  end if;
  if coalesce(p_show_days, 7) not between 1 and 60 then
    raise exception 'Show it for 1 to 60 days.';
  end if;
  if (select count(*) from public.announcements where created_by = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You can post up to 10 announcements a day.';
  end if;

  insert into public.announcements (title, body, audience, person_id, important, show_until, created_by, created_by_role)
  values (v_title, v_body, p_audience, case when p_audience = 'person' then p_person_id end, coalesce(p_important, false),
          current_date + coalesce(p_show_days, 7), auth.uid(), v_role)
  returning id into v_id;

  insert into public.notifications (user_id, title, body, link)
  select p.id, case when coalesce(p_important, false) then 'Important: ' else 'Announcement: ' end || left(v_title, 150),
         left(v_body, 300), case when p.role = 'client' then '/portal' else '/dashboard' end
  from public.profiles p
  where p.is_active and p.id <> auth.uid()
    and private.announcement_targets(p_audience, p_person_id, v_role, p.id, p.role::text);
  perform private.audit('announcement.created', 'announcement', v_id, jsonb_build_object('audience', p_audience, 'important', coalesce(p_important, false)));
  return v_id;
end;
$$;

create or replace function public.withdraw_announcement(p_announcement_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_role(array['founder', 'manager']::public.app_role[])::text;
  v_a public.announcements;
begin
  select * into v_a from public.announcements where id = p_announcement_id for update;
  if v_a.id is null then
    raise exception 'Announcement not found.' using errcode = 'P0002';
  end if;
  if v_a.created_by <> auth.uid() and v_role <> 'founder' then
    raise exception 'Only the person who posted it (or the founder) can take it down.' using errcode = '42501';
  end if;
  update public.announcements set withdrawn_at = now() where id = p_announcement_id and withdrawn_at is null;
  perform private.audit('announcement.withdrawn', 'announcement', p_announcement_id, '{}'::jsonb);
end;
$$;

create or replace function public.mark_announcement_read(p_announcement_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.announcements a
    where a.id = p_announcement_id and a.withdrawn_at is null
      and private.announcement_targets(a.audience, a.person_id, a.created_by_role, auth.uid(), private.current_app_role()::text)
  ) then
    raise exception 'Announcement not found.' using errcode = 'P0002';
  end if;
  insert into public.announcement_reads (announcement_id, user_id) values (p_announcement_id, auth.uid()) on conflict do nothing;
end;
$$;

create or replace function public.get_my_announcements()
returns table (id uuid, title text, body text, important boolean, created_at timestamptz, created_by_name text, read boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.title, a.body, a.important, a.created_at, p.full_name, r.read_at is not null
  from public.announcements a
  join public.profiles p on p.id = a.created_by
  left join public.announcement_reads r on r.announcement_id = a.id and r.user_id = auth.uid()
  where a.withdrawn_at is null and a.show_until >= current_date
    and private.announcement_targets(a.audience, a.person_id, a.created_by_role, auth.uid(), private.current_app_role()::text)
  order by r.read_at is not null, a.important desc, a.created_at desc
  limit 20;
$$;

-- ---------------------------------------------------------------------------
-- Call outcomes for enquiries (sales call list)
-- ---------------------------------------------------------------------------
alter table public.leads
  add column if not exists callback_at timestamptz,
  add column if not exists last_outcome text check (last_outcome is null or last_outcome in (
    'interested', 'call_back', 'no_answer', 'busy', 'not_interested', 'wrong_number')),
  add column if not exists last_called_at timestamptz,
  add column if not exists call_attempts integer not null default 0 check (call_attempts >= 0);
alter table public.lead_activities
  add column if not exists outcome text check (outcome is null or outcome in (
    'interested', 'call_back', 'no_answer', 'busy', 'not_interested', 'wrong_number'));

create or replace function public.record_lead_call(p_lead_id uuid, p_outcome text, p_note text default null, p_callback_at timestamptz default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads := private.lock_lead_for_work(p_lead_id);
  v_note text := left(trim(coalesce(p_note, '')), 500);
  v_to text := v_lead.status;
  v_follow date := v_lead.follow_up_on;
  v_callback timestamptz := null;
  v_label text;
begin
  if p_outcome not in ('interested', 'call_back', 'no_answer', 'busy', 'not_interested', 'wrong_number') then
    raise exception 'Choose what happened on the call.';
  end if;
  if v_lead.status = 'won' then
    raise exception 'This client already said yes — open their project instead.';
  end if;
  v_label := case p_outcome
    when 'interested' then 'Interested' when 'call_back' then 'Asked to call back' when 'no_answer' then 'No answer'
    when 'busy' then 'Busy' when 'not_interested' then 'Not interested' else 'Wrong number' end;

  if p_outcome = 'call_back' then
    if p_callback_at is null or p_callback_at < now() + interval '5 minutes' or p_callback_at > now() + interval '90 days' then
      raise exception 'Choose a call-back time later today or in the next 90 days.';
    end if;
    v_callback := p_callback_at;
    v_follow := (p_callback_at at time zone 'Asia/Kolkata')::date;
  elsif p_outcome = 'interested' then
    if p_callback_at is not null and p_callback_at > now() and p_callback_at < now() + interval '90 days' then
      v_callback := p_callback_at;
      v_follow := (p_callback_at at time zone 'Asia/Kolkata')::date;
    else
      v_follow := null;
    end if;
  elsif p_outcome in ('no_answer', 'busy') then
    -- Try again tomorrow unless a later call-back is already planned.
    v_callback := case when v_lead.callback_at > now() then v_lead.callback_at end;
    v_follow := coalesce((v_callback at time zone 'Asia/Kolkata')::date, current_date + 1);
  else
    v_follow := null;
  end if;

  -- Pipeline: any real conversation moves a new enquiry on; a "no" closes it.
  if p_outcome in ('not_interested', 'wrong_number') then
    v_to := 'lost';
  elsif p_outcome = 'interested' and v_lead.status in ('new', 'contacted', 'lost') then
    v_to := 'qualified';
  elsif v_lead.status in ('new', 'lost') then
    v_to := 'contacted';
  end if;
  if v_to <> v_lead.status and not private.lead_transition_allowed(v_lead.status, v_to) then
    v_to := v_lead.status;
  end if;

  insert into public.lead_activities (lead_id, actor_id, kind, body, outcome, follow_up_on)
  values (p_lead_id, auth.uid(), 'call', trim(v_label || case when v_note <> '' then ': ' || v_note else '' end), p_outcome, v_follow);
  if v_to <> v_lead.status then
    insert into public.lead_activities (lead_id, actor_id, kind, body, from_status, to_status)
    values (p_lead_id, auth.uid(), 'status_change', 'After call: ' || v_label, v_lead.status, v_to);
  end if;

  update public.leads set
    status = v_to,
    status_changed_at = case when v_to <> v_lead.status then now() else status_changed_at end,
    lost_reason = case when v_to = 'lost' then left(coalesce(nullif(v_note, ''), v_label), 500) else lost_reason end,
    follow_up_on = case when v_to in ('lost', 'won') then null else v_follow end,
    follow_up_reminded_on = null,
    callback_at = case when v_to = 'lost' then null else v_callback end,
    last_outcome = p_outcome,
    last_called_at = now(),
    call_attempts = call_attempts + 1,
    last_activity_at = now()
  where id = p_lead_id;
  perform private.audit('lead.call_recorded', 'lead', p_lead_id, jsonb_build_object('outcome', p_outcome, 'status', v_to));
  return v_to;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who has gone quiet (founder / managers)
-- ---------------------------------------------------------------------------
create index if not exists lead_activities_actor_idx on public.lead_activities (actor_id, created_at desc);
create index if not exists project_updates_author_idx on public.project_updates (author_id, created_at desc);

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
    (select count(*)::int from public.lead_activities la
      where la.actor_id = pe.id and la.kind = 'call' and la.created_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')),
    (select count(*)::int from public.tasks t
      where t.status = 'open' and private.task_targets(t.audience, t.assignee_id, pe.id, pe.role::text)
        and not exists (select 1 from public.task_completions c where c.task_id = t.id and c.user_id = pe.id))
  from people pe join acts a on a.id = pe.id
  order by 7 desc, pe.full_name;
$$;

-- ---------------------------------------------------------------------------
-- Counts for the menu and dashboard (one round trip)
-- ---------------------------------------------------------------------------
create or replace function public.get_my_badges()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_role text := private.current_app_role()::text;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v jsonb := '{}'::jsonb;
begin
  if v_role is null then return v; end if;
  v := v || jsonb_build_object(
    'announcements', (select count(*) from public.announcements a
      where a.withdrawn_at is null and a.show_until >= current_date
        and private.announcement_targets(a.audience, a.person_id, a.created_by_role, v_me, v_role)
        and not exists (select 1 from public.announcement_reads r where r.announcement_id = a.id and r.user_id = v_me)),
    'notifications', (select count(*) from public.notifications n where n.user_id = v_me and n.read_at is null));
  if v_role = 'client' then return v; end if;
  v := v || jsonb_build_object(
    'tasks', (select count(*) from public.tasks t
      where t.status = 'open' and private.task_targets(t.audience, t.assignee_id, v_me, v_role)
        and not exists (select 1 from public.task_completions c where c.task_id = t.id and c.user_id = v_me)));
  if v_role = 'sales' then
    v := v || jsonb_build_object(
      'calls_due', (select count(*) from public.leads l
        where l.status in ('new', 'contacted', 'qualified', 'quote_sent')
          and (l.assigned_to = v_me or (l.assigned_to is null and v_me in (l.referred_by, l.created_by)))
          and (l.follow_up_on <= v_today or (l.status = 'new' and l.follow_up_on is null))),
      'leads_new', (select count(*) from public.leads l where l.status = 'new' and l.assigned_to = v_me),
      'drafts', (select count(*) from public.projects p where p.status = 'draft' and p.sales_agent_id = v_me));
  elsif v_role = 'developer' then
    v := v || jsonb_build_object(
      'changes', (select count(*) from public.projects p where p.status = 'revision_requested' and v_me in (p.developer_id, p.co_developer_id)),
      'active', (select count(*) from public.projects p where p.status in ('assigned', 'in_progress', 'revision_requested', 'internal_review')
                   and v_me in (p.developer_id, p.co_developer_id)));
  else
    v := v || jsonb_build_object(
      'leads_new', (select count(*) from public.leads l where l.status = 'new'),
      'reviews', (select count(*) from public.projects p where p.status in ('submitted', 'manager_review', 'internal_review')),
      'to_assign', (select count(*) from public.projects p where p.status = 'awaiting_assignment'),
      'support', (select count(*) from public.support_tickets s where s.status in ('open', 'in_progress')),
      'quiet_staff', (select count(*) from public.get_team_activity() a where a.idle_days >= 2 and a.id <> v_me));
    if v_role = 'founder' then
      v := v || jsonb_build_object(
        'payments_approve', (select count(*) from public.payments where status = 'awaiting_approval'),
        'refunds', (select count(*) from public.refund_requests where status = 'requested'),
        'payouts', (select count(*) from public.payouts where status = 'pending_review'),
        'upi_verify', (select count(*) from public.payout_accounts where upi_id is not null and status in ('unverified', 'pending_approval')));
    end if;
  end if;
  return v;
end;
$$;

revoke all on function private.task_targets(text, uuid, uuid, text), private.announcement_targets(text, uuid, text, uuid, text) from public;
grant execute on function private.task_targets(text, uuid, uuid, text), private.announcement_targets(text, uuid, text, uuid, text) to authenticated;
revoke all on function public.touch_last_seen(), public.add_my_note(text, text), public.set_my_note_done(uuid, boolean),
  public.delete_my_note(uuid), public.create_task(text, text, text, uuid, date, text, uuid), public.set_task_done(uuid, boolean),
  public.cancel_task(uuid), public.get_my_tasks(), public.get_team_tasks(),
  public.create_announcement(text, text, text, uuid, boolean, integer), public.withdraw_announcement(uuid),
  public.mark_announcement_read(uuid), public.get_my_announcements(), public.record_lead_call(uuid, text, text, timestamptz),
  public.get_team_activity(), public.get_my_badges() from public, anon;
grant execute on function public.touch_last_seen(), public.add_my_note(text, text), public.set_my_note_done(uuid, boolean),
  public.delete_my_note(uuid), public.create_task(text, text, text, uuid, date, text, uuid), public.set_task_done(uuid, boolean),
  public.cancel_task(uuid), public.get_my_tasks(), public.get_team_tasks(),
  public.create_announcement(text, text, text, uuid, boolean, integer), public.withdraw_announcement(uuid),
  public.mark_announcement_read(uuid), public.get_my_announcements(), public.record_lead_call(uuid, text, text, timestamptz),
  public.get_team_activity(), public.get_my_badges() to authenticated;
