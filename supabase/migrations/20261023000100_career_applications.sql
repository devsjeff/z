-- Private career applications submitted through the public Careers page.
create table public.career_applications (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('CAREER'),
  role text not null check (role in ('web_developer', 'business_development_associate')),
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null check (phone ~ '^\+?[0-9][0-9 ()-]{6,19}$'),
  city text not null check (char_length(trim(city)) between 1 and 120),
  education text not null check (char_length(trim(education)) between 2 and 240),
  age smallint check (age is null or age between 18 and 100),
  gender text not null default '' check (char_length(gender) <= 40),
  experience text not null default '' check (char_length(experience) <= 1600),
  resume_url text not null default '' check (char_length(resume_url) <= 500),
  consent boolean not null check (consent),
  status text not null default 'new' check (status in ('new', 'reviewing', 'shortlisted', 'contacted', 'declined')),
  is_important boolean not null default false,
  internal_note text not null default '' check (char_length(internal_note) <= 2000),
  ip_hash text check (ip_hash is null or char_length(ip_hash) = 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index career_applications_inbox_idx on public.career_applications (is_important desc, created_at desc);
create index career_applications_email_recent_idx on public.career_applications (lower(email), created_at desc);
create trigger career_applications_touch before update on public.career_applications
  for each row execute function private.touch_updated_at();

revoke all on public.career_applications from anon, authenticated;
grant select on public.career_applications to authenticated;
grant all on public.career_applications to service_role;
alter table public.career_applications enable row level security;
create policy career_applications_staff_select on public.career_applications for select to authenticated
  using (private.is_manager_or_founder());

-- Narrow anonymous intake: only our server can write via the service role.
create or replace function public.submit_career_application(
  p_role text, p_full_name text, p_email text, p_phone text, p_city text,
  p_education text, p_age smallint, p_gender text, p_experience text,
  p_resume_url text, p_consent boolean, p_ip_hash text
) returns text
language plpgsql security definer set search_path = '' as $$
declare v_reference text;
begin
  -- EXECUTE is granted only to service_role (revoked from PUBLIC, anon and
  -- authenticated below); the function therefore cannot be called publicly.
  if p_consent is distinct from true then raise exception 'Please agree to the privacy notice.'; end if;
  if p_role not in ('web_developer', 'business_development_associate') then raise exception 'Choose a listed role.'; end if;
  if exists (select 1 from public.career_applications where lower(email) = lower(trim(p_email)) and created_at > now() - interval '15 minutes') then
    raise exception 'An application from this email was just received. Please wait before submitting again.';
  end if;
  if p_ip_hash is not null and (select count(*) from public.career_applications where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many applications from this connection. Please try again later.';
  end if;
  insert into public.career_applications (role, full_name, email, phone, city, education, age, gender, experience, resume_url, consent, ip_hash)
  values (p_role, trim(p_full_name), lower(trim(p_email)), trim(p_phone), trim(p_city), trim(p_education), p_age,
    trim(coalesce(p_gender, '')), trim(coalesce(p_experience, '')), trim(coalesce(p_resume_url, '')), true, p_ip_hash)
  returning reference into v_reference;
  return v_reference;
end;
$$;
revoke all on function public.submit_career_application(text,text,text,text,text,text,smallint,text,text,text,boolean,text) from public, anon, authenticated;
grant execute on function public.submit_career_application(text,text,text,text,text,text,smallint,text,text,text,boolean,text) to service_role;

create or replace function public.manage_career_application(
  p_id uuid, p_status text, p_is_important boolean, p_internal_note text, p_delete boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  if p_delete then
    delete from public.career_applications where id = p_id;
    if not found then raise exception 'Application not found.' using errcode = 'P0002'; end if;
    perform private.audit('career_application.deleted', 'career_application', p_id, '{}'::jsonb);
    return;
  end if;
  if p_status not in ('new', 'reviewing', 'shortlisted', 'contacted', 'declined') then raise exception 'Choose a valid application status.'; end if;
  update public.career_applications set status = p_status, is_important = coalesce(p_is_important, false),
    internal_note = left(coalesce(p_internal_note, ''), 2000) where id = p_id;
  if not found then raise exception 'Application not found.' using errcode = 'P0002'; end if;
  perform private.audit('career_application.updated', 'career_application', p_id,
    jsonb_build_object('status', p_status, 'is_important', p_is_important));
end;
$$;
revoke all on function public.manage_career_application(uuid,text,boolean,text,boolean) from public, anon;
grant execute on function public.manage_career_application(uuid,text,boolean,text,boolean) to authenticated;
