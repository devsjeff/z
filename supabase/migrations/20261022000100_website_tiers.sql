-- Website tiers are customer-visible project commitments. A submitted project
-- cannot be downgraded by sales or management; only the founder can correct it.

alter table public.projects
  add column quote_amount bigint check (quote_amount is null or quote_amount between 0 and 10000000000);

-- Keep the customer's planning budget separate from the final written quote.
create or replace function private.write_project_fields(p_project_id uuid, p_project jsonb, p_business_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_urls text[] := private.jsonb_text_array(p_project -> 'reference_urls');
  v_budget bigint := (p_project ->> 'budget_estimate')::bigint;
  v_quote bigint := (p_project ->> 'quote_amount')::bigint;
  v_mode text := nullif(p_project ->> 'design_mode', '');
  v_template_id text := nullif(p_project ->> 'template_id', '');
  v_keep boolean := coalesce((p_project ->> 'template_keep')::boolean, false);
  v_version integer;
  v_snapshot jsonb := case when jsonb_typeof(p_project -> 'template_snapshot') = 'object' then p_project -> 'template_snapshot' end;
  v_existing public.projects;
begin
  if cardinality(v_urls) > 10 then
    raise exception 'Add at most 10 reference links.';
  end if;
  if exists (select 1 from unnest(v_urls) u where u !~ '^https://[^\s/?#]+\.[^\s/?#]+' or char_length(u) > 2048) then
    raise exception 'Each reference link must be a full https:// address.';
  end if;
  if v_budget is not null and (v_budget < 0 or v_budget > 10000000000) then
    raise exception 'The budget estimate is not valid.';
  end if;
  if v_quote is not null and (v_quote < 0 or v_quote > 10000000000) then
    raise exception 'The written quote is not valid.';
  end if;
  if char_length(coalesce(p_project ->> 'requirements', '')) > 5000 then
    raise exception 'Additional requirements must be 5000 characters or fewer.';
  end if;

  -- Design choice ------------------------------------------------------------
  if v_mode is null or v_mode = 'custom' then
    v_template_id := null;
    v_version := null;
    v_snapshot := null;
  elsif v_mode = 'template' then
    if v_template_id is null or v_template_id !~ '^[a-z0-9-]{3,80}$' then
      raise exception 'Choose a valid design template.';
    end if;
    if v_keep then
      -- Keep the snapshot agreed earlier; only allowed for the same template.
      select * into v_existing from public.projects where id = p_project_id;
      if v_existing.template_id is distinct from v_template_id or v_existing.template_snapshot is null then
        raise exception 'The design template selection is not valid. Choose the template again.';
      end if;
      v_version := v_existing.template_version;
      v_snapshot := v_existing.template_snapshot;
    else
      v_version := (p_project ->> 'template_version')::integer;
      if v_version is null or v_version < 1 or v_version > 1000 then
        raise exception 'The design template version is not valid.';
      end if;
      if v_snapshot is null
        or v_snapshot ->> 'id' is distinct from v_template_id
        or (v_snapshot ->> 'version') is distinct from v_version::text
        or pg_column_size(v_snapshot) > 16384 then
        raise exception 'The design template details are not valid.';
      end if;
    end if;
  else
    raise exception 'Choose a design template or custom design.';
  end if;

  update public.projects set
    title = left(coalesce(nullif(trim(p_project ->> 'title'), ''), trim(p_business_name) || ' website'), 200),
    requirements = trim(coalesce(p_project ->> 'requirements', '')),
    package_name = left(trim(coalesce(p_project ->> 'package_name', '')), 120),
    budget_estimate = v_budget,
    quote_amount = v_quote,
    reference_urls = v_urls,
    page_mode = case when p_project ->> 'page_mode' = 'custom' then 'custom' else 'default' end,
    deadline = nullif(p_project ->> 'deadline', '')::date,
    priority = coalesce(nullif(p_project ->> 'priority', ''), 'normal')::public.priority_level,
    confirmed = coalesce((p_project ->> 'confirmed')::boolean, false),
    design_mode = v_mode,
    template_id = v_template_id,
    template_version = v_version,
    template_snapshot = v_snapshot,
    last_activity_at = now()
  where id = p_project_id;
end;
$$;

create or replace function private.project_snapshot(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'client', jsonb_build_object(
      'contact_name', c.contact_name, 'business_name', c.business_name, 'phone', c.phone,
      'email', c.email, 'category', c.category, 'city', c.city, 'reference_url', c.reference_url,
      'state', c.state, 'pincode', c.pincode, 'address', c.address
    ),
    'design', jsonb_build_object(
      'mode', p.design_mode,
      'template_id', p.template_id,
      'template_version', p.template_version,
      'template_name', p.template_snapshot ->> 'name'
    ),
    'title', p.title,
    'requirements', p.requirements,
    'package_name', p.package_name,
    'budget_estimate', p.budget_estimate,
    'quote_amount', p.quote_amount,
    'reference_urls', to_jsonb(p.reference_urls),
    'deadline', p.deadline,
    'priority', p.priority,
    'page_mode', p.page_mode,
    'pages', coalesce(
      (select jsonb_agg(pp.name order by pp.sort_order) from public.project_pages pp where pp.project_id = p.id),
      '[]'::jsonb
    )
  )
  from public.projects p
  join public.clients c on c.id = p.client_id
  where p.id = p_project_id;
$$;

create or replace function private.website_package_rank(p_name text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when lower(trim(coalesce(p_name, ''))) like 'basic%' or lower(trim(coalesce(p_name, ''))) = 'starter' then 1
    when lower(trim(coalesce(p_name, ''))) like 'standard%'
      or lower(trim(coalesce(p_name, ''))) in ('business', 'e-commerce', 'ecommerce', 'website with hosting') then 2
    when lower(trim(coalesce(p_name, ''))) like 'premium%' then 4
    when lower(trim(coalesce(p_name, ''))) like 'next.js seo%' then 3
    when lower(trim(coalesce(p_name, ''))) like 'custom%' then 4
    else null
  end;
$$;

create or replace function private.protect_submitted_website_tier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := private.current_app_role();
  v_old_rank integer := private.website_package_rank(old.package_name);
  v_new_rank integer := private.website_package_rank(new.package_name);
begin
  if v_role = 'founder' then
    return new;
  end if;

  if old.status::text <> 'draft' and new.package_name is distinct from old.package_name
     and ((v_old_rank is null and trim(coalesce(old.package_name, '')) <> '')
          or v_new_rank is null or (v_old_rank is not null and v_new_rank < v_old_rank)) then
    raise exception 'This project was submitted as a % website. Only the founder can change it to a lower package.', trim(old.package_name)
      using errcode = '42501';
  end if;

  if old.status::text <> 'draft' and old.quote_amount is not null
     and (new.quote_amount is null or new.quote_amount < old.quote_amount) then
    raise exception 'The written project quote cannot be reduced by staff. Ask the founder to review the change.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.enforce_submitted_website_tier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status::text <> 'draft' or new.status::text = 'draft' then
    return new;
  end if;

  if trim(coalesce(new.package_name, '')) = '' then
    raise exception 'Choose a website package before submitting this project.';
  end if;
  return new;
end;
$$;

drop trigger if exists projects_protect_submitted_website_tier on public.projects;
create trigger projects_protect_submitted_website_tier
  before update of package_name, quote_amount on public.projects
  for each row execute function private.protect_submitted_website_tier();

drop trigger if exists projects_enforce_submitted_website_tier on public.projects;
create trigger projects_enforce_submitted_website_tier
  before update of status on public.projects
  for each row execute function private.enforce_submitted_website_tier();

-- Payment requests require a recorded INR quote and cannot collect above it.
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
  select quote_amount into v_quote from public.projects where id = new.project_id for update;
  if v_quote is null then
    -- Fixed-price online orders use the server-calculated package total stored
    -- on the payment request. Staff-quoted projects use quote_amount below.
    return new;
  end if;
  if v_quote <= 0 then
    raise exception 'Enter a positive written project quote before requesting payment.';
  end if;
  if new.currency <> 'INR' then
    raise exception 'Project quotes and payment links must use INR.';
  end if;
  select coalesce(sum(amount), 0) into v_requested
    from public.payments
    where project_id = new.project_id and currency = 'INR' and status not in ('rejected', 'cancelled');
  if v_requested + new.amount > v_quote then
    raise exception 'This payment request would exceed the written project quote of INR %.', to_char(v_quote / 100.0, 'FM999999999990.00');
  end if;
  return new;
end;
$$;

drop trigger if exists payments_guard_project_quote on public.payments;
create trigger payments_guard_project_quote
  before insert on public.payments
  for each row execute function private.guard_payment_against_project_quote();

-- Expose the submitted package and written quote in the customer portal.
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
    'preview_url', p.preview_url,
    'live_url', p.live_url,
    'updated_at', p.last_activity_at,
    'package_name', p.package_name,
    'quote_amount', p.quote_amount,
    'design', case when p.design_mode = 'template'
      then jsonb_build_object('name', p.template_snapshot ->> 'name', 'slug', p.template_snapshot ->> 'slug')
      when p.design_mode = 'custom' then jsonb_build_object('name', 'Custom design') end,
    'open_tickets', (select count(*) from public.support_tickets t where t.project_id = p.id and t.status not in ('resolved', 'closed'))
  ) || case when p_detail then jsonb_build_object(
    'pages', coalesce((select jsonb_agg(pp.name order by pp.sort_order) from public.project_pages pp where pp.project_id = p.id), '[]'::jsonb),
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at)
                          from public.project_status_history h where h.project_id = p.id), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
                            'reference', pay.reference, 'kind', pay.kind, 'amount', pay.amount, 'currency', pay.currency,
                            'status', pay.status, 'mode', pay.mode,
                            'pay_url', case when pay.status in ('created', 'failed', 'authorized', 'partially_paid') then pay.payment_link_url end)
                          order by pay.created_at)
                          from public.payments pay where pay.project_id = p.id
                            and pay.status not in ('awaiting_approval', 'rejected', 'approved', 'cancelled')), '[]'::jsonb)
  ) else '{}'::jsonb end
  from public.projects p
  join public.clients c on c.id = p.client_id
  where p.id = p_project_id;
$$;
