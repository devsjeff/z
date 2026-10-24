-- Email ownership must be verified before the site reveals whether an address
-- belongs to a staff account or a career application.

create table private.account_status_verifications (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 3 and 254),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  ip_hash text check (ip_hash is null or ip_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes')
);
create index account_status_verifications_email_created_idx
  on private.account_status_verifications (email, created_at desc);
create index account_status_verifications_ip_created_idx
  on private.account_status_verifications (ip_hash, created_at desc)
  where ip_hash is not null;
alter table private.account_status_verifications enable row level security;
revoke all on private.account_status_verifications from public, anon, authenticated;
grant all on private.account_status_verifications to service_role;

create or replace function public.issue_account_status_verification(
  p_email text, p_token_hash text, p_ip_hash text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if char_length(v_email) not between 3 and 254
     or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Invalid request.' using errcode = '22023';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid request.' using errcode = '22023';
  end if;
  if p_ip_hash is not null and p_ip_hash !~ '^[a-f0-9]{64}$' then
    p_ip_hash := null;
  end if;

  -- Serialize limits per normalized email and source IP so parallel requests
  -- cannot trivially bypass the hourly caps.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account-status-email:' || v_email, 0));
  if p_ip_hash is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account-status-ip:' || p_ip_hash, 0));
  end if;

  delete from private.account_status_verifications where expires_at < now() - interval '1 day';
  if (select count(*) from private.account_status_verifications
      where email = v_email and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Request limit reached.' using errcode = 'P0001';
  end if;
  if p_ip_hash is not null and
     (select count(*) from private.account_status_verifications
      where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'Request limit reached.' using errcode = 'P0001';
  end if;

  insert into private.account_status_verifications (email, token_hash, ip_hash)
  values (v_email, p_token_hash, p_ip_hash);
end;
$$;
revoke all on function public.issue_account_status_verification(text, text, text) from public, anon, authenticated;
grant execute on function public.issue_account_status_verification(text, text, text) to service_role;

create or replace function public.consume_account_status_verification(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_status text;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then return null; end if;

  -- DELETE ... RETURNING makes each challenge single-use, even under races.
  delete from private.account_status_verifications
  where token_hash = p_token_hash and expires_at > now()
  returning email into v_email;
  if v_email is null then return null; end if;

  select case
    when exists (select 1 from public.profiles p where lower(p.email) = v_email and p.is_active)
      then 'active_account'
    when exists (select 1 from public.profiles p where lower(p.email) = v_email)
      then 'inactive_account'
    else (
      select case
        when a.status = 'approved' then 'active_account'
        when a.status = 'declined' then 'declined_application'
        else 'pending_application'
      end
      from public.career_applications a
      where lower(a.email) = v_email
      order by a.created_at desc
      limit 1
    )
  end into v_status;

  return coalesce(v_status, 'none');
end;
$$;
revoke all on function public.consume_account_status_verification(text) from public, anon, authenticated;
grant execute on function public.consume_account_status_verification(text) to service_role;

-- The older direct lookup must never be callable for an unverified address.
revoke all on function public.get_login_hint(text) from public, anon, authenticated, service_role;
drop function public.get_login_hint(text);

notify pgrst, 'reload schema';
