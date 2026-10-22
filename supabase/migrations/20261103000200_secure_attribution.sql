-- ZEP: secure sales attribution.
--
-- Policy (documented in docs/PAYMENTS.md):
-- * FIRST VALID REFERRAL WINS. The website remembers the first valid agent
--   link in a signed cookie for 30 days; a later different link never replaces
--   it — it is flagged for review instead.
-- * A referral code counts only if it belongs to an ACTIVE sales agent,
--   manager or founder (checked here; the browser is never trusted).
-- * A project's commission recipient (acquisition, referral_agent_id,
--   commission_percent, discount_percent) can change only through
--   set_project_acquisition() by the founder or a manager, with a written
--   reason, audited with the old and new values. Direct updates are refused.
-- * Enquiries keep their original referrer forever (leads_attribution_immutable).
-- * Conflicts (two agents' links, or a returning customer arriving through a
--   different agent) are queued in attribution_reviews for the founder or a
--   manager — commission is never awarded twice automatically.

-- ---------------------------------------------------------------------------
-- Referral code check for the website (anonymous visitors)
-- ---------------------------------------------------------------------------
create or replace function public.check_referral_code(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_code ~ '^[A-Z0-9]{8}$' and exists (
    select 1 from public.profiles
    where referral_code = p_code and is_active and role::text in ('sales', 'manager', 'founder')
  );
$$;

-- ---------------------------------------------------------------------------
-- Attribution review queue
-- ---------------------------------------------------------------------------
create table public.attribution_reviews (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('conflicting_links', 'existing_customer_other_agent')),
  lead_id uuid references public.leads (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  current_agent_id uuid references public.profiles (id),
  other_agent_id uuid references public.profiles (id),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution text check (resolution is null or char_length(resolution) <= 1000),
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index attribution_reviews_open_idx on public.attribution_reviews (created_at desc) where status = 'open';
create unique index attribution_reviews_unique_open on public.attribution_reviews (kind, lead_id, other_agent_id) where status = 'open';

revoke all on public.attribution_reviews from anon, authenticated;
grant select on public.attribution_reviews to authenticated;
grant all on public.attribution_reviews to service_role;
alter table public.attribution_reviews enable row level security;
create policy attribution_reviews_select on public.attribution_reviews for select to authenticated
  using (private.is_manager_or_founder());

-- A returning customer (same phone) arriving through a different agent.
create or replace function private.flag_returning_customer_attribution()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev public.leads;
begin
  if new.phone_key is null or new.phone_key = '' then
    return new;
  end if;
  select * into v_prev from public.leads
  where phone_key = new.phone_key and id <> new.id
    and referred_by is distinct from new.referred_by
  order by created_at
  limit 1;
  if v_prev.id is not null and (v_prev.referred_by is not null or new.referred_by is not null) then
    insert into public.attribution_reviews (kind, lead_id, project_id, current_agent_id, other_agent_id, details)
    values ('existing_customer_other_agent', new.id, v_prev.project_id, new.referred_by, v_prev.referred_by,
            'Earlier enquiry ' || v_prev.reference || ' from the same phone was ' ||
            case when v_prev.referred_by is null then 'direct' else 'referred by another agent' end || '.')
    on conflict do nothing;
    perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'Attribution needs review',
      'Enquiry ' || new.reference || ' matches an earlier customer with a different referrer.', '/leads/attribution');
  end if;
  return new;
end;
$$;
create trigger leads_flag_returning_customer after insert on public.leads
  for each row execute function private.flag_returning_customer_attribution();

-- Service role: the website saw a second, different agent link after the first.
create or replace function public.flag_referral_conflict(p_lead_reference text, p_other_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_other uuid;
begin
  select * into v_lead from public.leads where reference = p_lead_reference;
  if v_lead.id is null then return; end if;
  select id into v_other from public.profiles
  where referral_code = p_other_code and is_active and role::text in ('sales', 'manager', 'founder');
  if v_other is null or v_other is not distinct from v_lead.referred_by then return; end if;
  insert into public.attribution_reviews (kind, lead_id, project_id, current_agent_id, other_agent_id, details)
  values ('conflicting_links', v_lead.id, v_lead.project_id, v_lead.referred_by, v_other,
          'The visitor opened more than one agent link. The first valid link was kept.')
  on conflict do nothing;
  perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'Attribution needs review',
    'Enquiry ' || v_lead.reference || ' came through more than one agent link.', '/leads/attribution');
end;
$$;

-- ---------------------------------------------------------------------------
-- Project commission recipient: change only with a reason
-- ---------------------------------------------------------------------------
create or replace function private.protect_project_attribution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.acquisition is distinct from old.acquisition
      or new.referral_agent_id is distinct from old.referral_agent_id
      or new.commission_percent is distinct from old.commission_percent
      or new.discount_percent is distinct from old.discount_percent)
     and coalesce(current_setting('zep.attribution_change', true), '') <> 'on' then
    raise exception 'Commission attribution can only be changed by the founder or a manager, with a reason.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger projects_attribution_guard before update on public.projects
  for each row execute function private.protect_project_attribution();

drop function if exists public.set_project_acquisition(uuid, text, uuid);
create or replace function public.set_project_acquisition(p_project_id uuid, p_acquisition text, p_agent_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_agent uuid := case when p_acquisition = 'direct' then null else p_agent_id end;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  v_project := private.lock_project(p_project_id);
  if p_acquisition not in ('agent', 'direct', 'agent_referral') then
    raise exception 'Choose how this customer came to us.';
  end if;
  if v_reason is null or char_length(v_reason) < 10 then
    raise exception 'Explain why the attribution is being changed (at least 10 characters).';
  end if;
  if char_length(v_reason) > 1000 then
    raise exception 'Keep the reason under 1000 characters.';
  end if;
  if v_agent is not null and not exists (
    select 1 from public.profiles where id = v_agent and role::text in ('sales', 'manager', 'founder')
  ) then
    raise exception 'Choose the agent who should receive the commission.';
  end if;
  if v_agent = auth.uid() and private.current_app_role()::text <> 'founder' then
    raise exception 'You cannot assign commission to yourself. Ask the founder.' using errcode = '42501';
  end if;
  if v_project.acquisition is not distinct from p_acquisition and v_project.referral_agent_id is not distinct from v_agent then
    raise exception 'Nothing to change.';
  end if;

  perform set_config('zep.attribution_change', 'on', true);
  update public.projects set
    acquisition = p_acquisition,
    referral_agent_id = v_agent,
    commission_percent = case when p_acquisition = 'direct' then null
      else coalesce(v_project.commission_percent, private.setting_percent('agent_commission_percent')) end,
    discount_percent = case when p_acquisition = 'direct'
      then coalesce(v_project.discount_percent, private.setting_percent('direct_discount_percent')) else null end
  where id = p_project_id;
  perform set_config('zep.attribution_change', 'off', true);

  perform private.audit('project.attribution_changed', 'project', p_project_id, jsonb_build_object(
    'from_acquisition', v_project.acquisition, 'to_acquisition', p_acquisition,
    'from_agent', v_project.referral_agent_id, 'to_agent', v_agent, 'reason', v_reason));
  perform private.notify(v_project.referral_agent_id, 'Commission attribution changed', v_project.title || ': ' || v_reason, '/projects/' || p_project_id);
  if v_agent is distinct from v_project.referral_agent_id then
    perform private.notify(v_agent, 'Project credited to you', v_project.title || ': ' || v_reason, '/projects/' || p_project_id);
  end if;
end;
$$;

-- Founder/manager: close a review (optionally after correcting a project).
create or replace function public.resolve_attribution_review(p_review_id uuid, p_status text, p_resolution text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(trim(coalesce(p_resolution, '')), '');
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  if p_status not in ('resolved', 'dismissed') then raise exception 'Choose resolved or dismissed.'; end if;
  if v_note is null or char_length(v_note) < 5 then raise exception 'Write what was decided.'; end if;
  update public.attribution_reviews
    set status = p_status, resolution = left(v_note, 1000), resolved_by = auth.uid(), resolved_at = now()
    where id = p_review_id and status = 'open';
  if not found then raise exception 'Review not found or already closed.' using errcode = 'P0002'; end if;
  perform private.audit('attribution_review.closed', 'attribution_review', p_review_id,
    jsonb_build_object('status', p_status, 'resolution', v_note));
end;
$$;

revoke all on function public.check_referral_code(text), public.flag_referral_conflict(text, text),
  public.set_project_acquisition(uuid, text, uuid, text), public.resolve_attribution_review(uuid, text, text)
from public, anon, authenticated;
grant execute on function public.check_referral_code(text) to anon, authenticated;
grant execute on function public.set_project_acquisition(uuid, text, uuid, text), public.resolve_attribution_review(uuid, text, text) to authenticated;
grant execute on function public.flag_referral_conflict(text, text) to service_role;
