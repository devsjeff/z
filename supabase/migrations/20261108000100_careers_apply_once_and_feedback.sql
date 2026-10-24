-- ZEP: apply once, clearer sign-in help, and dashboard feedback.
--
-- * One application per person: a second application with the same email or
--   the same phone number (last 10 digits) is not stored again while the first
--   is still open or approved. The website shows "You have already applied".
--   Someone already on the team is told to sign in instead.
-- * get_login_hint (service role only) lets the sign-in page explain why a
--   sign-in failed: wrong password / account switched off / application still
--   waiting / not applied yet.
-- * app_feedback: staff tell us what is confusing or missing on their dashboard.

-- ---------------------------------------------------------------------------
-- Applications: apply once
-- ---------------------------------------------------------------------------
create index if not exists career_applications_phone_key_idx on public.career_applications (private.phone_key(phone));

drop function if exists public.submit_career_application(text, text, text, text, text, text, integer, text, text, text, boolean, text);

create function public.submit_career_application(
  p_role text, p_full_name text, p_email text, p_phone text, p_city text,
  p_education text, p_age integer, p_gender text, p_experience text,
  p_resume_url text, p_consent boolean, p_ip_hash text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_phone_key text := private.phone_key(p_phone);
  v_existing public.career_applications;
  v_reference text;
begin
  if p_consent is distinct from true then raise exception 'Please agree to the privacy notice.'; end if;
  if p_role not in ('web_developer', 'business_development_associate') then raise exception 'Choose a listed role.'; end if;
  if p_age is not null and p_age not between 18 and 100 then raise exception 'Age must be between 18 and 100.'; end if;

  -- Already on the team: nothing to apply for.
  if exists (select 1 from public.profiles where lower(email) = v_email) then
    return jsonb_build_object('outcome', 'member');
  end if;

  -- Same person again (email or phone): keep the first application only.
  select * into v_existing from public.career_applications
  where status <> 'declined'
    and (lower(email) = v_email or (char_length(v_phone_key) = 10 and private.phone_key(phone) = v_phone_key))
  order by (status = 'approved') desc, created_at
  limit 1;
  if v_existing.id is not null then
    return jsonb_build_object(
      'outcome', case when v_existing.status = 'approved' then 'approved' else 'duplicate' end,
      'reference', v_existing.reference,
      'role', v_existing.role,
      'applied_on', (v_existing.created_at at time zone 'Asia/Kolkata')::date);
  end if;

  if p_ip_hash is not null and (select count(*) from public.career_applications where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many applications from this connection. Please try again later.';
  end if;
  insert into public.career_applications (role, full_name, email, phone, city, education, age, gender, experience, resume_url, consent, ip_hash)
  values (p_role, trim(p_full_name), v_email, trim(p_phone), trim(p_city), trim(p_education), p_age,
    trim(coalesce(p_gender, '')), trim(coalesce(p_experience, '')), trim(coalesce(p_resume_url, '')), true, p_ip_hash)
  returning reference into v_reference;
  perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'New job application',
    trim(p_full_name) || ' applied for ' || case p_role when 'web_developer' then 'Web Developer' else 'Sales Executive' end || '.',
    '/careers/applications');
  return jsonb_build_object('outcome', 'created', 'reference', v_reference);
end;
$$;
revoke all on function public.submit_career_application(text, text, text, text, text, text, integer, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.submit_career_application(text, text, text, text, text, text, integer, text, text, text, boolean, text) to service_role;

-- ---------------------------------------------------------------------------
-- Sign-in help (service role only; the server decides what to show)
-- ---------------------------------------------------------------------------
create or replace function public.get_login_hint(p_email text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.profiles p where lower(p.email) = lower(trim(p_email)) and p.is_active) then 'active_account'
    when exists (select 1 from public.profiles p where lower(p.email) = lower(trim(p_email))) then 'inactive_account'
    when exists (select 1 from public.career_applications a where lower(a.email) = lower(trim(p_email)) and a.status not in ('declined', 'approved')) then 'pending_application'
    when exists (select 1 from public.career_applications a where lower(a.email) = lower(trim(p_email)) and a.status = 'declined') then 'declined_application'
    else 'none' end;
$$;
revoke all on function public.get_login_hint(text) from public, anon, authenticated;
grant execute on function public.get_login_hint(text) to service_role;

-- ---------------------------------------------------------------------------
-- Dashboard feedback from the team
-- ---------------------------------------------------------------------------
create table public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  missing text not null default '' check (char_length(missing) <= 1000),
  easier text not null default '' check (char_length(easier) <= 1000),
  created_at timestamptz not null default now()
);
create index app_feedback_created_idx on public.app_feedback (created_at desc);
revoke all on public.app_feedback from anon, authenticated;
grant select on public.app_feedback to authenticated;
grant all on public.app_feedback to service_role;
alter table public.app_feedback enable row level security;
create policy app_feedback_select on public.app_feedback for select to authenticated
  using (user_id = auth.uid() or private.is_manager_or_founder());

create or replace function public.submit_app_feedback(p_answers jsonb, p_missing text, p_easier text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := private.require_role(array['founder', 'manager', 'sales', 'developer']::public.app_role[])::text;
  v_keys text[] := array['next_action', 'find_details', 'payment_status', 'project_stage', 'labels'];
  v_clean jsonb := '{}'::jsonb;
  v_key text;
  v_id uuid;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Answer the questions first.';
  end if;
  foreach v_key in array v_keys loop
    if p_answers ? v_key then
      if p_answers ->> v_key not in ('yes', 'no', 'unsure') then
        raise exception 'Choose Yes, No or Not sure.';
      end if;
      v_clean := v_clean || jsonb_build_object(v_key, p_answers ->> v_key);
    end if;
  end loop;
  if v_clean = '{}'::jsonb and trim(coalesce(p_missing, '')) = '' and trim(coalesce(p_easier, '')) = '' then
    raise exception 'Answer at least one question.';
  end if;
  if (select count(*) from public.app_feedback where user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Thank you! You can send up to 5 feedback forms a day.';
  end if;
  insert into public.app_feedback (user_id, role, answers, missing, easier)
  values (auth.uid(), v_role, v_clean, left(trim(coalesce(p_missing, '')), 1000), left(trim(coalesce(p_easier, '')), 1000))
  returning id into v_id;
  perform private.notify_roles(array['founder']::public.app_role[], 'New dashboard feedback',
    (select full_name from public.profiles where id = auth.uid()) || ' sent feedback about the dashboard.', '/help/feedback');
  return v_id;
end;
$$;
revoke all on function public.submit_app_feedback(jsonb, text, text) from public, anon;
grant execute on function public.submit_app_feedback(jsonb, text, text) to authenticated;

notify pgrst, 'reload schema';
