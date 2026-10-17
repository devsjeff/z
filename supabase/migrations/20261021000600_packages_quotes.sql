-- ZEP: founder-configured service packages, versioned quotes (proposals) with
-- a token-protected customer view, and the public instant-purchase path.
--
-- Rules (enforced here, not just in the UI):
-- 1. Prices are integer paise and are ALWAYS computed in the database from the
--    package record (private.price_package). Browsers send only a package,
--    extra-page count and add-on codes. The TypeScript mirror in
--    src/lib/domain/pricing.ts is only for display; tests/db/quotes.test.ts
--    checks that both give the same result.
-- 2. Only the founder manages packages. Founder/manager prepare, revise and
--    approve quotes. Every version records who set the price and why.
-- 3. A quote accepted by the customer is locked (trigger): no new versions,
--    no price changes. Versions themselves are immutable once written.
-- 4. Customers see a quote only through an unguessable, expiring token (only
--    its SHA-256 hash is stored). Internal notes and price-change reasons are
--    never returned to them.
-- 5. Accepting a quote or placing an online order never marks anything paid.
--    Online orders create a normal payment request. It is approved up front
--    only when the founder ticked "pre-approved for online checkout" on that
--    package (a standing founder approval of that exact price, recorded on the
--    payment and in the audit log); otherwise it waits for founder approval.
--    Money is recorded only by apply_payment_event from verified provider data.

-- ---------------------------------------------------------------------------
-- Service packages
-- ---------------------------------------------------------------------------
create table public.service_packages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  mode text not null check (mode in ('instant', 'quote')),
  currency text not null default 'INR' check (currency = 'INR'),
  base_price bigint not null check (base_price between 0 and 10000000000),
  included_pages integer not null check (included_pages between 1 and 100),
  features text[] not null default '{}' check (cardinality(features) <= 30),
  addons jsonb not null default '[]'::jsonb check (jsonb_typeof(addons) = 'array' and jsonb_array_length(addons) <= 20),
  extra_page_price bigint not null default 0 check (extra_page_price between 0 and 1000000000),
  max_extra_pages integer not null default 0 check (max_extra_pages between 0 and 100),
  gst_mode text not null default 'exclusive' check (gst_mode in ('exclusive', 'inclusive', 'none')),
  gst_rate_bp integer not null default 1800 check (gst_rate_bp between 0 and 2800),
  delivery_days integer not null check (delivery_days between 1 and 365),
  terms text not null default '' check (char_length(terms) <= 4000),
  is_active boolean not null default false,
  checkout_preapproved boolean not null default false,
  sort_order integer not null default 0 check (sort_order between 0 and 1000),
  -- Bumped whenever anything that affects the price changes.
  price_version integer not null default 1 check (price_version >= 1),
  price_approved_by uuid not null references public.profiles (id),
  price_approved_at timestamptz not null default now(),
  created_by uuid not null references public.profiles (id),
  updated_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_packages_preapproval_instant check (mode = 'instant' or not checkout_preapproved)
);
create index service_packages_active_idx on public.service_packages (sort_order, name) where is_active;
create trigger service_packages_touch before update on public.service_packages
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Quotes and immutable quote versions
-- ---------------------------------------------------------------------------
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('QUO'),
  lead_id uuid references public.leads (id),
  -- Draft projects can be removed by the cleanup job; the quote stays.
  project_id uuid references public.projects (id) on delete set null,
  source text not null default 'staff' check (source in ('staff', 'instant')),
  status text not null default 'draft' check (status in ('draft', 'approved', 'sent', 'accepted', 'declined', 'withdrawn')),
  current_version integer not null default 1 check (current_version >= 1),
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 120),
  customer_business text not null default '' check (char_length(customer_business) <= 160),
  customer_phone text not null default '' check (char_length(customer_phone) <= 25),
  customer_email text not null default '' check (char_length(customer_email) <= 254),
  internal_note text not null default '' check (char_length(internal_note) <= 2000),
  token_hash text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  token_expires_at timestamptz,
  sent_at timestamptz,
  accepted_version integer,
  accepted_at timestamptz,
  accepted_by_name text check (accepted_by_name is null or char_length(accepted_by_name) <= 120),
  declined_at timestamptz,
  decline_reason text check (decline_reason is null or char_length(decline_reason) <= 1000),
  withdrawn_reason text check (withdrawn_reason is null or char_length(withdrawn_reason) <= 1000),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quotes_accepted_consistent check (
    (status = 'accepted') = (accepted_at is not null and accepted_version is not null)
  )
);
create index quotes_lead_idx on public.quotes (lead_id) where lead_id is not null;
create index quotes_project_idx on public.quotes (project_id) where project_id is not null;
create index quotes_status_idx on public.quotes (status, created_at desc);
create trigger quotes_touch before update on public.quotes
  for each row execute function private.touch_updated_at();

create table public.quote_versions (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete restrict,
  version integer not null check (version >= 1),
  package_id uuid not null references public.service_packages (id),
  package_price_version integer not null,
  -- What the customer is buying, frozen at the time of this version.
  package_snapshot jsonb not null check (jsonb_typeof(package_snapshot) = 'object'),
  extra_pages integer not null default 0 check (extra_pages between 0 and 100),
  addon_codes text[] not null default '{}',
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  currency text not null default 'INR' check (currency = 'INR'),
  subtotal bigint not null check (subtotal >= 0),
  adjustment bigint not null default 0,
  adjustment_reason text check (adjustment_reason is null or char_length(adjustment_reason) <= 500),
  gst_mode text not null check (gst_mode in ('exclusive', 'inclusive', 'none')),
  gst_rate_bp integer not null check (gst_rate_bp between 0 and 2800),
  taxable_amount bigint not null check (taxable_amount >= 0),
  tax_amount bigint not null check (tax_amount >= 0),
  total bigint not null check (total between 0 and 10000000000),
  terms text not null default '' check (char_length(terms) <= 4000),
  valid_until date not null,
  change_reason text check (change_reason is null or char_length(change_reason) <= 1000),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  unique (quote_id, version),
  constraint quote_versions_adjustment_reason check (adjustment = 0 or char_length(trim(coalesce(adjustment_reason, ''))) > 0),
  constraint quote_versions_change_reason check (version = 1 or char_length(trim(coalesce(change_reason, ''))) > 0)
);
create index quote_versions_quote_idx on public.quote_versions (quote_id, version);

-- Versions never change after they are written, except the one-time approval.
create or replace function private.protect_quote_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Quote versions cannot be deleted.' using errcode = '42501';
  end if;
  if old.approved_by is not null
     or (to_jsonb(new) - array['approved_by', 'approved_at']) <> (to_jsonb(old) - array['approved_by', 'approved_at']) then
    raise exception 'A quote version cannot be changed. Create a new version instead.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger quote_versions_immutable before update or delete on public.quote_versions
  for each row execute function private.protect_quote_version();

-- Accepted quotes are locked: only the project link, the customer link token
-- (so they can come back to pay) and the internal note may change.
create or replace function private.protect_accepted_quote()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_free text[] := array['project_id', 'token_hash', 'token_expires_at', 'sent_at', 'internal_note', 'updated_at'];
begin
  if tg_op = 'DELETE' then
    raise exception 'Quotes cannot be deleted. Withdraw the quote instead.' using errcode = '42501';
  end if;
  if old.status = 'accepted' and (to_jsonb(new) - v_free) <> (to_jsonb(old) - v_free) then
    raise exception 'This quote was accepted by the customer and is locked.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger quotes_lock_accepted before update or delete on public.quotes
  for each row execute function private.protect_accepted_quote();

-- Links between quotes, payments and enquiries.
alter table public.payments add column quote_id uuid references public.quotes (id);
create index payments_quote_idx on public.payments (quote_id) where quote_id is not null;
alter table public.leads add column package_id uuid references public.service_packages (id);

-- ---------------------------------------------------------------------------
-- Row level security (read only; every write goes through the functions below)
-- ---------------------------------------------------------------------------
create or replace function private.can_access_quote(p_quote_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.quotes q
    left join public.leads l on l.id = q.lead_id
    left join public.projects p on p.id = q.project_id
    where q.id = p_quote_id
      and (
        private.is_manager_or_founder()
        or (private.current_app_role()::text = 'sales'
            and (auth.uid() in (l.referred_by, l.assigned_to, l.created_by) or p.sales_agent_id = auth.uid()))
      )
  );
$$;

revoke all on public.service_packages, public.quotes, public.quote_versions from anon, authenticated;
grant select on public.service_packages, public.quotes, public.quote_versions to authenticated;
grant all on public.service_packages, public.quotes, public.quote_versions to service_role;
alter table public.service_packages enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_versions enable row level security;
create policy service_packages_select on public.service_packages for select to authenticated using (private.is_staff());
create policy quotes_select on public.quotes for select to authenticated using (private.can_access_quote(id));
create policy quote_versions_select on public.quote_versions for select to authenticated using (private.can_access_quote(quote_id));

-- ---------------------------------------------------------------------------
-- Pricing (single source of truth; mirrored in src/lib/domain/pricing.ts)
-- ---------------------------------------------------------------------------
create or replace function private.price_package(
  p_package public.service_packages, p_extra_pages integer, p_addons text[], p_adjustment bigint
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_extra integer := coalesce(p_extra_pages, 0);
  v_adjust bigint := coalesce(p_adjustment, 0);
  v_codes text[];
  v_lines jsonb;
  v_subtotal bigint;
  v_pre bigint;
  v_taxable bigint;
  v_tax bigint;
  v_total bigint;
  v_rate integer := case when p_package.gst_mode = 'none' then 0 else p_package.gst_rate_bp end;
  v_addon record;
begin
  if p_package.id is null then
    raise exception 'Package not found.' using errcode = 'P0002';
  end if;
  if v_extra < 0 or v_extra > p_package.max_extra_pages then
    if p_package.max_extra_pages = 0 then
      raise exception 'This package does not offer extra pages.';
    end if;
    raise exception 'You can add up to % extra pages to this package.', p_package.max_extra_pages;
  end if;
  select coalesce(array_agg(c order by c collate "C"), '{}') into v_codes
  from (select distinct c from unnest(coalesce(p_addons, '{}'::text[])) c where c is not null and c <> '') s;
  if exists (
    select 1 from unnest(v_codes) c
    where not exists (select 1 from jsonb_array_elements(p_package.addons) a where a ->> 'code' = c)
  ) then
    raise exception 'One of the selected add-ons is not available for this package.';
  end if;

  v_lines := jsonb_build_array(jsonb_build_object(
    'kind', 'base', 'code', null, 'description', p_package.name, 'quantity', 1,
    'unit_price', p_package.base_price, 'amount', p_package.base_price));
  v_subtotal := p_package.base_price;
  if v_extra > 0 then
    v_lines := v_lines || jsonb_build_object(
      'kind', 'extra_pages', 'code', null, 'description', 'Extra pages', 'quantity', v_extra,
      'unit_price', p_package.extra_page_price, 'amount', v_extra * p_package.extra_page_price);
    v_subtotal := v_subtotal + v_extra * p_package.extra_page_price;
  end if;
  for v_addon in
    select a.value as item from jsonb_array_elements(p_package.addons) with ordinality as a(value, ord)
    where a.value ->> 'code' = any (v_codes) order by a.ord
  loop
    v_lines := v_lines || jsonb_build_object(
      'kind', 'addon', 'code', v_addon.item ->> 'code', 'description', v_addon.item ->> 'name', 'quantity', 1,
      'unit_price', (v_addon.item ->> 'price')::bigint, 'amount', (v_addon.item ->> 'price')::bigint);
    v_subtotal := v_subtotal + (v_addon.item ->> 'price')::bigint;
  end loop;
  if v_adjust <> 0 then
    v_lines := v_lines || jsonb_build_object(
      'kind', 'adjustment', 'code', null,
      'description', case when v_adjust < 0 then 'Discount' else 'Additional charge' end,
      'quantity', 1, 'unit_price', v_adjust, 'amount', v_adjust);
  end if;

  v_pre := v_subtotal + v_adjust;
  if v_pre < 0 then
    raise exception 'The discount cannot be larger than the price.';
  end if;
  -- GST, rounded half up to the nearest paisa.
  if p_package.gst_mode = 'exclusive' then
    v_taxable := v_pre;
    v_tax := (v_pre * v_rate + 5000) / 10000;
    v_total := v_pre + v_tax;
  elsif p_package.gst_mode = 'inclusive' then
    v_total := v_pre;
    v_taxable := (v_pre * 20000 + (10000 + v_rate)) / (2 * (10000 + v_rate));
    v_tax := v_total - v_taxable;
  else
    v_taxable := v_pre;
    v_tax := 0;
    v_total := v_pre;
  end if;
  if v_total > 10000000000 then
    raise exception 'The total is too large.';
  end if;

  return jsonb_build_object(
    'currency', p_package.currency,
    'lines', v_lines,
    'extra_pages', v_extra,
    'addon_codes', to_jsonb(v_codes),
    'subtotal', v_subtotal,
    'adjustment', v_adjust,
    'gst_mode', p_package.gst_mode,
    'gst_rate_bp', v_rate,
    'taxable_amount', v_taxable,
    'tax_amount', v_tax,
    'total', v_total
  );
end;
$$;

create or replace function private.package_snapshot(p_package public.service_packages)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_package.id, 'slug', p_package.slug, 'name', p_package.name, 'description', p_package.description,
    'mode', p_package.mode, 'included_pages', p_package.included_pages, 'features', to_jsonb(p_package.features),
    'delivery_days', p_package.delivery_days, 'price_version', p_package.price_version
  );
$$;

-- Read an integer field from JSON with a friendly error.
create or replace function private.json_int(p_value jsonb, p_key text, p_min bigint, p_max bigint, p_label text)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_raw text := p_value ->> p_key;
begin
  if v_raw is null or v_raw !~ '^-?[0-9]{1,12}$' or v_raw::bigint not between p_min and p_max then
    raise exception '% must be a whole number between % and %.', p_label, p_min, p_max;
  end if;
  return v_raw::bigint;
end;
$$;

-- The most expensive combination must still be a valid amount.
create or replace function private.check_package_limits(p_package public.service_packages)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  perform private.price_package(p_package, p_package.max_extra_pages,
    array(select a ->> 'code' from jsonb_array_elements(p_package.addons) a), 0);
exception when raise_exception then
  raise exception 'With every extra page and add-on the total would be too large. Lower the prices.';
end;
$$;

-- ---------------------------------------------------------------------------
-- Package management (founder only)
-- ---------------------------------------------------------------------------
create or replace function public.save_service_package(p_package_id uuid, p_package jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.service_packages;
  v_new public.service_packages;
  v_id uuid;
  v_slug text := lower(trim(coalesce(p_package ->> 'slug', '')));
  v_name text := trim(coalesce(p_package ->> 'name', ''));
  v_mode text := p_package ->> 'mode';
  v_gst text := coalesce(p_package ->> 'gst_mode', 'exclusive');
  v_features text[] := private.jsonb_text_array(p_package -> 'features');
  v_addons jsonb := coalesce(p_package -> 'addons', '[]'::jsonb);
  v_clean_addons jsonb := '[]'::jsonb;
  v_addon jsonb;
  v_preapproved boolean := coalesce((p_package ->> 'checkout_preapproved')::boolean, false);
  v_price_changed boolean;
begin
  perform private.require_role(array['founder']::public.app_role[]);
  if p_package is null or jsonb_typeof(p_package) <> 'object' then
    raise exception 'The package details are invalid.';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'Give the package a name (up to 80 characters).';
  end if;
  if char_length(coalesce(p_package ->> 'description', '')) > 1000 then
    raise exception 'The description must be 1000 characters or fewer.';
  end if;
  if char_length(coalesce(p_package ->> 'terms', '')) > 4000 then
    raise exception 'The terms must be 4000 characters or fewer.';
  end if;
  if v_mode is null or v_mode not in ('instant', 'quote') then
    raise exception 'Choose how customers buy this package: instant checkout or quote.';
  end if;
  if v_gst not in ('exclusive', 'inclusive', 'none') then
    raise exception 'Choose how GST applies to this package.';
  end if;
  if cardinality(v_features) > 30 or exists (select 1 from unnest(v_features) f where char_length(f) > 120) then
    raise exception 'Add at most 30 included features of up to 120 characters each.';
  end if;
  if jsonb_typeof(v_addons) <> 'array' or jsonb_array_length(v_addons) > 20 then
    raise exception 'Add at most 20 add-ons.';
  end if;
  for v_addon in select value from jsonb_array_elements(v_addons) loop
    if jsonb_typeof(v_addon) <> 'object'
       or coalesce(v_addon ->> 'code', '') !~ '^[a-z0-9][a-z0-9-]{1,39}$'
       or char_length(trim(coalesce(v_addon ->> 'name', ''))) not between 1 and 80 then
      raise exception 'Every add-on needs a name (up to 80 characters).';
    end if;
    perform private.json_int(v_addon, 'price', 0, 1000000000, 'Add-on price (in paise)');
    if exists (select 1 from jsonb_array_elements(v_clean_addons) e where e ->> 'code' = v_addon ->> 'code') then
      raise exception 'Two add-ons have the same name. Give each add-on a different name.';
    end if;
    v_clean_addons := v_clean_addons || jsonb_build_object(
      'code', v_addon ->> 'code', 'name', trim(v_addon ->> 'name'), 'price', (v_addon ->> 'price')::bigint);
  end loop;
  if v_preapproved and v_mode <> 'instant' then
    raise exception 'Only instant-checkout packages can be pre-approved for online payment.';
  end if;

  if p_package_id is null then
    if v_slug !~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$' then
      raise exception 'The web address must be 3 to 60 lowercase letters, numbers or dashes.';
    end if;
    if exists (select 1 from public.service_packages where slug = v_slug) then
      raise exception 'Another package already uses the web address "%".', v_slug;
    end if;
    insert into public.service_packages (
      slug, name, description, mode, base_price, included_pages, features, addons, extra_page_price,
      max_extra_pages, gst_mode, gst_rate_bp, delivery_days, terms, is_active, checkout_preapproved,
      sort_order, price_approved_by, created_by, updated_by)
    values (
      v_slug, v_name, trim(coalesce(p_package ->> 'description', '')), v_mode,
      private.json_int(p_package, 'base_price', 0, 10000000000, 'Base price (in paise)'),
      private.json_int(p_package, 'included_pages', 1, 100, 'Included pages')::integer,
      v_features, v_clean_addons,
      private.json_int(p_package, 'extra_page_price', 0, 1000000000, 'Extra page price (in paise)'),
      private.json_int(p_package, 'max_extra_pages', 0, 100, 'Maximum extra pages')::integer,
      v_gst, private.json_int(p_package, 'gst_rate_bp', 0, 2800, 'GST rate (basis points)')::integer,
      private.json_int(p_package, 'delivery_days', 1, 365, 'Delivery estimate (days)')::integer,
      trim(coalesce(p_package ->> 'terms', '')),
      coalesce((p_package ->> 'is_active')::boolean, false), v_preapproved,
      private.json_int(p_package, 'sort_order', 0, 1000, 'Display order')::integer,
      auth.uid(), auth.uid(), auth.uid())
    returning * into v_new;
    perform private.check_package_limits(v_new);
    perform private.audit('package.created', 'service_package', v_new.id, jsonb_build_object(
      'slug', v_new.slug, 'mode', v_new.mode, 'base_price', v_new.base_price, 'is_active', v_new.is_active,
      'checkout_preapproved', v_new.checkout_preapproved));
    return v_new.id;
  end if;

  select * into v_old from public.service_packages where id = p_package_id for update;
  if v_old.id is null then
    raise exception 'Package not found.' using errcode = 'P0002';
  end if;
  update public.service_packages set
    name = v_name,
    description = trim(coalesce(p_package ->> 'description', '')),
    mode = v_mode,
    base_price = private.json_int(p_package, 'base_price', 0, 10000000000, 'Base price (in paise)'),
    included_pages = private.json_int(p_package, 'included_pages', 1, 100, 'Included pages')::integer,
    features = v_features,
    addons = v_clean_addons,
    extra_page_price = private.json_int(p_package, 'extra_page_price', 0, 1000000000, 'Extra page price (in paise)'),
    max_extra_pages = private.json_int(p_package, 'max_extra_pages', 0, 100, 'Maximum extra pages')::integer,
    gst_mode = v_gst,
    gst_rate_bp = private.json_int(p_package, 'gst_rate_bp', 0, 2800, 'GST rate (basis points)')::integer,
    delivery_days = private.json_int(p_package, 'delivery_days', 1, 365, 'Delivery estimate (days)')::integer,
    terms = trim(coalesce(p_package ->> 'terms', '')),
    is_active = coalesce((p_package ->> 'is_active')::boolean, false),
    checkout_preapproved = v_preapproved,
    sort_order = private.json_int(p_package, 'sort_order', 0, 1000, 'Display order')::integer,
    updated_by = auth.uid()
  where id = p_package_id
  returning * into v_new;
  perform private.check_package_limits(v_new);

  v_price_changed := (v_new.mode, v_new.base_price, v_new.included_pages, v_new.addons, v_new.extra_page_price,
                      v_new.max_extra_pages, v_new.gst_mode, v_new.gst_rate_bp, v_new.checkout_preapproved)
    is distinct from (v_old.mode, v_old.base_price, v_old.included_pages, v_old.addons, v_old.extra_page_price,
                      v_old.max_extra_pages, v_old.gst_mode, v_old.gst_rate_bp, v_old.checkout_preapproved);
  if v_price_changed then
    update public.service_packages set
      price_version = v_old.price_version + 1, price_approved_by = auth.uid(), price_approved_at = now()
    where id = p_package_id;
  end if;
  perform private.audit('package.updated', 'service_package', p_package_id, jsonb_build_object(
    'slug', v_old.slug, 'price_changed', v_price_changed,
    'base_price', jsonb_build_object('from', v_old.base_price, 'to', v_new.base_price),
    'mode', jsonb_build_object('from', v_old.mode, 'to', v_new.mode),
    'is_active', jsonb_build_object('from', v_old.is_active, 'to', v_new.is_active),
    'checkout_preapproved', jsonb_build_object('from', v_old.checkout_preapproved, 'to', v_new.checkout_preapproved)));
  return p_package_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public package catalogue and price preview (no login needed)
-- ---------------------------------------------------------------------------
create or replace function private.public_package_json(p_package public.service_packages)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'slug', p_package.slug, 'name', p_package.name, 'description', p_package.description, 'mode', p_package.mode,
    'currency', p_package.currency, 'base_price', p_package.base_price, 'included_pages', p_package.included_pages,
    'features', to_jsonb(p_package.features), 'addons', p_package.addons,
    'extra_page_price', p_package.extra_page_price, 'max_extra_pages', p_package.max_extra_pages,
    'gst_mode', p_package.gst_mode, 'gst_rate_bp', p_package.gst_rate_bp, 'delivery_days', p_package.delivery_days,
    'terms', p_package.terms, 'price_version', p_package.price_version,
    'starting_total', (private.price_package(p_package, 0, '{}', 0) ->> 'total')::bigint
  );
$$;

create or replace function public.get_public_packages()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.public_package_json(p) order by p.sort_order, p.name), '[]'::jsonb)
  from public.service_packages p
  where p.is_active;
$$;

create or replace function public.price_public_package(p_slug text, p_extra_pages integer, p_addons text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_package public.service_packages;
begin
  select * into v_package from public.service_packages where slug = p_slug and is_active;
  if v_package.id is null then
    raise exception 'This package is not available.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'package', private.public_package_json(v_package),
    'price', private.price_package(v_package, p_extra_pages, p_addons, 0)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Quotes (founder / manager)
-- ---------------------------------------------------------------------------
create or replace function private.insert_quote_version(
  p_quote_id uuid, p_version integer, p_package_id uuid, p_extra_pages integer, p_addons text[],
  p_adjustment bigint, p_adjustment_reason text, p_terms text, p_valid_until date, p_change_reason text
)
returns public.quote_versions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_package public.service_packages;
  v_price jsonb;
  v_row public.quote_versions;
  v_adjust bigint := coalesce(p_adjustment, 0);
  v_reason text := nullif(trim(coalesce(p_adjustment_reason, '')), '');
begin
  select * into v_package from public.service_packages where id = p_package_id;
  if v_package.id is null or not v_package.is_active then
    raise exception 'Choose an active package.';
  end if;
  if v_adjust < -10000000000 or v_adjust > 10000000000 then
    raise exception 'The price adjustment is too large.';
  end if;
  if v_adjust <> 0 and v_reason is null then
    raise exception 'Give a reason for the discount or extra charge.';
  end if;
  if char_length(coalesce(v_reason, '')) > 500 then
    raise exception 'The adjustment reason must be 500 characters or fewer.';
  end if;
  if p_valid_until is null or p_valid_until < current_date or p_valid_until > current_date + 180 then
    raise exception 'Choose a valid-until date between today and 180 days from now.';
  end if;
  if char_length(coalesce(p_terms, '')) > 4000 then
    raise exception 'The terms must be 4000 characters or fewer.';
  end if;
  v_price := private.price_package(v_package, p_extra_pages, p_addons, v_adjust);

  insert into public.quote_versions (
    quote_id, version, package_id, package_price_version, package_snapshot, extra_pages, addon_codes, lines,
    currency, subtotal, adjustment, adjustment_reason, gst_mode, gst_rate_bp, taxable_amount, tax_amount, total,
    terms, valid_until, change_reason, created_by)
  values (
    p_quote_id, p_version, v_package.id, v_package.price_version, private.package_snapshot(v_package),
    (v_price ->> 'extra_pages')::integer, private.jsonb_text_array(v_price -> 'addon_codes'), v_price -> 'lines',
    v_price ->> 'currency', (v_price ->> 'subtotal')::bigint, v_adjust, v_reason, v_price ->> 'gst_mode',
    (v_price ->> 'gst_rate_bp')::integer, (v_price ->> 'taxable_amount')::bigint, (v_price ->> 'tax_amount')::bigint,
    (v_price ->> 'total')::bigint, trim(coalesce(nullif(trim(coalesce(p_terms, '')), ''), v_package.terms)),
    p_valid_until, nullif(trim(coalesce(p_change_reason, '')), ''), auth.uid())
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.create_quote(
  p_lead_id uuid, p_project_id uuid, p_package_id uuid, p_extra_pages integer, p_addons text[],
  p_adjustment bigint, p_adjustment_reason text, p_terms text, p_valid_until date, p_internal_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_project public.projects;
  v_client public.clients;
  v_quote_id uuid;
  v_version public.quote_versions;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  if p_lead_id is null and p_project_id is null then
    raise exception 'A quote must belong to an enquiry or a project.';
  end if;
  if p_project_id is not null then
    v_project := private.lock_project(p_project_id);
    select * into v_client from public.clients where id = v_project.client_id;
  end if;
  if p_lead_id is not null then
    select * into v_lead from public.leads where id = p_lead_id;
    if v_lead.id is null then
      raise exception 'Enquiry not found.' using errcode = 'P0002';
    end if;
    if v_project.id is null and v_lead.project_id is not null then
      v_project := private.lock_project(v_lead.project_id);
    end if;
  elsif v_project.lead_id is not null then
    select * into v_lead from public.leads where id = v_project.lead_id;
  end if;
  if char_length(coalesce(p_internal_note, '')) > 2000 then
    raise exception 'The internal note must be 2000 characters or fewer.';
  end if;

  insert into public.quotes (lead_id, project_id, customer_name, customer_business, customer_phone, customer_email,
                             internal_note, created_by)
  values (
    v_lead.id, v_project.id,
    left(coalesce(nullif(trim(v_client.contact_name), ''), v_lead.name, v_client.business_name), 120),
    left(coalesce(v_client.business_name, nullif(v_lead.business_name, ''), ''), 160),
    left(coalesce(nullif(v_client.phone, ''), v_lead.phone, ''), 25),
    left(coalesce(nullif(v_client.email, ''), v_lead.email, ''), 254),
    trim(coalesce(p_internal_note, '')), auth.uid())
  returning id into v_quote_id;

  v_version := private.insert_quote_version(v_quote_id, 1, p_package_id, p_extra_pages, p_addons, p_adjustment,
    p_adjustment_reason, p_terms, p_valid_until, null);
  perform private.audit('quote.created', 'quote', v_quote_id, jsonb_build_object(
    'lead_id', v_lead.id, 'project_id', v_project.id, 'package_id', p_package_id,
    'total', v_version.total, 'adjustment', v_version.adjustment, 'adjustment_reason', v_version.adjustment_reason));
  return v_quote_id;
end;
$$;

create or replace function public.revise_quote(
  p_quote_id uuid, p_package_id uuid, p_extra_pages integer, p_addons text[], p_adjustment bigint,
  p_adjustment_reason text, p_terms text, p_valid_until date, p_change_reason text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes;
  v_old public.quote_versions;
  v_new public.quote_versions;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if v_quote.id is null then
    raise exception 'Quote not found.' using errcode = 'P0002';
  end if;
  if v_quote.status = 'accepted' then
    raise exception 'This quote was accepted by the customer and is locked.' using errcode = '42501';
  end if;
  if v_quote.status = 'withdrawn' then
    raise exception 'This quote was withdrawn. Create a new quote instead.';
  end if;
  if nullif(trim(coalesce(p_change_reason, '')), '') is null then
    raise exception 'Explain why the quote is being changed.';
  end if;
  if char_length(p_change_reason) > 1000 then
    raise exception 'The reason must be 1000 characters or fewer.';
  end if;
  select * into v_old from public.quote_versions where quote_id = p_quote_id and version = v_quote.current_version;

  v_new := private.insert_quote_version(p_quote_id, v_quote.current_version + 1, p_package_id, p_extra_pages, p_addons,
    p_adjustment, p_adjustment_reason, p_terms, p_valid_until, p_change_reason);
  -- A new version needs approval again, and any link sent earlier stops working.
  update public.quotes set current_version = v_new.version, status = 'draft', token_hash = null,
    token_expires_at = null, declined_at = null, decline_reason = null
  where id = p_quote_id;
  perform private.audit('quote.revised', 'quote', p_quote_id, jsonb_build_object(
    'version', v_new.version, 'reason', trim(p_change_reason),
    'total', jsonb_build_object('from', v_old.total, 'to', v_new.total),
    'adjustment', v_new.adjustment, 'adjustment_reason', v_new.adjustment_reason));
  return v_new.version;
end;
$$;

create or replace function public.approve_quote(p_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if v_quote.id is null then
    raise exception 'Quote not found.' using errcode = 'P0002';
  end if;
  if v_quote.status <> 'draft' then
    raise exception 'Only a draft quote can be approved.';
  end if;
  update public.quote_versions set approved_by = auth.uid(), approved_at = now()
  where quote_id = p_quote_id and version = v_quote.current_version;
  update public.quotes set status = 'approved' where id = p_quote_id;
  perform private.audit('quote.approved', 'quote', p_quote_id, jsonb_build_object('version', v_quote.current_version));
end;
$$;

create or replace function private.new_quote_token()
returns text
language sql
volatile
set search_path = ''
as $$
  -- 64 hex characters from two random UUIDs (about 244 bits of randomness).
  select encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex');
$$;

create or replace function private.hash_quote_token(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
$$;

-- Returns the raw token ONCE; only its hash is stored. Issuing a new link
-- invalidates the previous one.
create or replace function public.issue_quote_link(p_quote_id uuid, p_days integer default 14)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes;
  v_version public.quote_versions;
  v_token text := private.new_quote_token();
  v_lead_status text;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if v_quote.id is null then
    raise exception 'Quote not found.' using errcode = 'P0002';
  end if;
  if v_quote.status not in ('approved', 'sent', 'accepted') then
    raise exception 'Approve the quote before sending it to the customer.';
  end if;
  if coalesce(p_days, 0) not between 1 and 60 then
    raise exception 'The link can be valid for 1 to 60 days.';
  end if;
  select * into v_version from public.quote_versions where quote_id = p_quote_id and version = v_quote.current_version;
  if v_quote.status <> 'accepted' and v_version.valid_until < current_date then
    raise exception 'This quote has expired. Revise it with a new valid-until date first.';
  end if;
  update public.quotes set
    token_hash = private.hash_quote_token(v_token),
    token_expires_at = now() + make_interval(days => p_days),
    status = case when status = 'approved' then 'sent' else status end,
    sent_at = coalesce(sent_at, now())
  where id = p_quote_id;
  -- CRM: an open enquiry moves to "quote sent" when its first link goes out.
  if v_quote.status = 'approved' and v_quote.lead_id is not null then
    select status into v_lead_status from public.leads where id = v_quote.lead_id for update;
    if v_lead_status in ('new', 'contacted', 'qualified') then
      update public.leads set status = 'quote_sent', status_changed_at = now() where id = v_quote.lead_id;
      perform private.add_lead_activity(v_quote.lead_id, 'status_change', 'Quote ' || v_quote.reference || ' sent to the customer',
        v_lead_status, 'quote_sent');
    end if;
  end if;
  perform private.audit('quote.link_issued', 'quote', p_quote_id, jsonb_build_object('days', p_days, 'version', v_quote.current_version));
  return v_token;
end;
$$;

create or replace function public.withdraw_quote(p_quote_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if v_quote.id is null then
    raise exception 'Quote not found.' using errcode = 'P0002';
  end if;
  if v_quote.status = 'accepted' then
    raise exception 'This quote was accepted by the customer and is locked.' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'Give a reason for withdrawing the quote.';
  end if;
  update public.quotes set status = 'withdrawn', withdrawn_reason = left(trim(p_reason), 1000),
    token_hash = null, token_expires_at = null
  where id = p_quote_id;
  perform private.audit('quote.withdrawn', 'quote', p_quote_id, jsonb_build_object('reason', left(trim(p_reason), 1000)));
end;
$$;

-- Request payment for an accepted quote. Goes through the normal founder
-- approval like every other request; the amount comes from the accepted
-- version, never from the browser (only a smaller instalment may be chosen).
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
  v_requested bigint;
  v_remaining bigint;
  v_amount bigint;
  v_payment_id uuid;
begin
  perform private.require_role(array['founder', 'manager']::public.app_role[]);
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if v_quote.id is null then
    raise exception 'Quote not found.' using errcode = 'P0002';
  end if;
  if v_quote.status <> 'accepted' then
    raise exception 'Payment can be requested only after the customer accepts the quote.';
  end if;
  v_project_id := coalesce(v_quote.project_id, (select project_id from public.leads where id = v_quote.lead_id));
  if v_project_id is null then
    raise exception 'Convert the enquiry to a project before requesting payment.';
  end if;
  if v_quote.project_id is null then
    update public.quotes set project_id = v_project_id where id = p_quote_id;
  end if;
  select * into v_version from public.quote_versions where quote_id = p_quote_id and version = v_quote.accepted_version;
  select coalesce(sum(amount), 0) into v_requested from public.payments
    where quote_id = p_quote_id and status not in ('rejected', 'cancelled', 'expired');
  v_remaining := v_version.total - v_requested;
  if v_remaining <= 0 then
    raise exception 'Payment for the full quote amount has already been requested.';
  end if;
  v_amount := coalesce(p_amount, v_remaining);
  if v_amount <= 0 or v_amount > v_remaining then
    raise exception 'The amount must be more than zero and at most the remaining % paise.', v_remaining;
  end if;

  v_payment_id := public.request_payment(v_project_id, p_kind, v_amount, v_version.currency,
    coalesce(nullif(trim(coalesce(p_description, '')), ''), 'Quote ' || v_quote.reference || ' (version ' || v_version.version || ')'),
    false);
  update public.payments set quote_id = p_quote_id where id = v_payment_id;
  return v_payment_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Customer view through the token link (anonymous visitors allowed)
-- ---------------------------------------------------------------------------
create or replace function private.quote_by_token(p_token text, p_lock boolean)
returns public.quotes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'This link is invalid or has expired. Please contact us for a new one.' using errcode = 'P0002';
  end if;
  if p_lock then
    select * into v_quote from public.quotes where token_hash = private.hash_quote_token(p_token) for update;
  else
    select * into v_quote from public.quotes where token_hash = private.hash_quote_token(p_token);
  end if;
  if v_quote.id is null or v_quote.token_expires_at is null or v_quote.token_expires_at < now() then
    raise exception 'This link is invalid or has expired. Please contact us for a new one.' using errcode = 'P0002';
  end if;
  return v_quote;
end;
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
    where quote_id = v_quote.id and status not in ('rejected', 'cancelled')
    order by created_at desc limit 1;
  v_status := case
    when v_quote.status = 'sent' and v_version.valid_until < current_date then 'expired'
    else v_quote.status end;

  -- Deliberately excludes internal notes, adjustment / change reasons, staff
  -- names, attribution and provider identifiers.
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
      'status', v_payment.status,
      'amount', v_payment.amount,
      'currency', v_payment.currency,
      'mode', v_payment.mode,
      'pay_url', case when v_payment.status in ('created', 'failed') then v_payment.payment_link_url end,
      'paid', v_payment.status in ('paid', 'refund_pending', 'partially_refunded', 'refunded', 'disputed')
    ) end
  );
end;
$$;

create or replace function public.respond_to_quote(
  p_token text, p_version integer, p_accept boolean, p_name text default null, p_reason text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.quotes := private.quote_by_token(p_token, true);
  v_version public.quote_versions;
  v_name text := trim(coalesce(p_name, ''));
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if v_quote.status = 'accepted' then
    raise exception 'This quote has already been accepted.';
  end if;
  if v_quote.status = 'declined' then
    raise exception 'This quote was declined. Please contact us if you have changed your mind.';
  end if;
  if v_quote.status <> 'sent' then
    raise exception 'This quote is not open for a response.';
  end if;
  if p_version is distinct from v_quote.current_version then
    raise exception 'This quote was updated after you opened it. Please reload the page to see the latest version.';
  end if;
  select * into v_version from public.quote_versions where quote_id = v_quote.id and version = v_quote.current_version;
  if v_version.approved_by is null then
    raise exception 'This quote is not open for a response.';
  end if;
  if v_version.valid_until < current_date then
    raise exception 'This quote has expired. Please contact us for an updated quote.';
  end if;

  if p_accept then
    if char_length(v_name) not between 2 and 120 then
      raise exception 'Type your full name to accept the quote.';
    end if;
    update public.quotes set status = 'accepted', accepted_version = v_version.version, accepted_at = now(),
      accepted_by_name = v_name
    where id = v_quote.id;
  else
    if char_length(coalesce(v_reason, '')) > 1000 then
      raise exception 'Please keep the reason under 1000 characters.';
    end if;
    update public.quotes set status = 'declined', declined_at = now(), decline_reason = v_reason where id = v_quote.id;
  end if;

  perform private.notify_roles(array['founder', 'manager']::public.app_role[],
    case when p_accept then 'Quote accepted' else 'Quote declined' end,
    v_quote.reference || ' · ' || v_quote.customer_name || case when p_accept then ' accepted ' || to_char(v_version.total / 100.0, 'FM999999999990.00') || ' ' || v_version.currency else coalesce(': ' || v_reason, '') end,
    '/quotes/' || v_quote.id);
  perform private.audit(case when p_accept then 'quote.accepted' else 'quote.declined' end, 'quote', v_quote.id,
    jsonb_build_object('version', v_version.version, 'total', v_version.total));
  return case when p_accept then 'accepted' else 'declined' end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public instant purchase (service role only, called by the website after
-- validation; mirrors submit_public_lead's abuse protection)
-- ---------------------------------------------------------------------------
create or replace function public.create_instant_order(
  p_package_slug text, p_extra_pages integer, p_addons text[], p_expected_total bigint,
  p_customer jsonb, p_template jsonb, p_referral_code text, p_ip_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_package public.service_packages;
  v_price jsonb;
  v_total bigint;
  v_agent uuid;
  v_founder uuid;
  v_owner uuid;
  v_lead public.leads;
  v_client_id uuid;
  v_project_id uuid;
  v_quote_id uuid;
  v_quote_ref text;
  v_payment_id uuid;
  v_payment_status public.payment_status;
  v_token text := private.new_quote_token();
  v_name text := trim(coalesce(p_customer ->> 'name', ''));
  v_phone text := trim(coalesce(p_customer ->> 'phone', ''));
  v_business text := trim(coalesce(p_customer ->> 'business_name', ''));
  v_category text := nullif(p_customer ->> 'category', '');
  v_template_id text := nullif(p_template ->> 'template_id', '');
  v_pages jsonb;
begin
  if (select count(*) from public.leads where phone = v_phone and created_at > now() - interval '24 hours') >= 3
     or (p_ip_hash is not null and (select count(*) from public.leads where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 5) then
    raise exception 'We already received several requests from you today. Our team will contact you soon.';
  end if;

  select * into v_package from public.service_packages where slug = p_package_slug and is_active;
  if v_package.id is null or v_package.mode <> 'instant' then
    raise exception 'This package cannot be bought online. Please ask us for a quote.';
  end if;
  v_price := private.price_package(v_package, p_extra_pages, p_addons, 0);
  v_total := (v_price ->> 'total')::bigint;
  if v_total <= 0 then
    raise exception 'This package cannot be bought online. Please ask us for a quote.';
  end if;
  -- The browser never sends a price. The total the customer reviewed is only
  -- compared, so a change in between is shown instead of silently charged.
  if p_expected_total is distinct from v_total then
    raise exception 'The price has changed since you reviewed it. Please review the new price before paying.';
  end if;

  -- The founder who approved this price stands behind the payment request.
  select id into v_founder from public.profiles
    where id = v_package.price_approved_by and role = 'founder' and is_active;
  if v_founder is null then
    select id into v_founder from public.profiles where role = 'founder' and is_active order by created_at limit 1;
  end if;
  if v_founder is null then
    raise exception 'Online checkout is not available right now. Please ask us for a quote.';
  end if;

  if p_referral_code ~ '^[A-Z0-9]{8}$' then
    select id into v_agent from public.profiles
    where referral_code = p_referral_code and is_active and role::text in ('sales', 'manager', 'founder');
  end if;
  v_owner := coalesce(v_agent, v_founder);

  insert into public.leads (name, phone, email, business_name, category, city, service, template_id, message, source,
                            referred_by, assigned_to, ip_hash, package_id, status)
  values (
    v_name, v_phone, lower(trim(coalesce(p_customer ->> 'email', ''))), v_business,
    v_category::public.business_category, trim(coalesce(p_customer ->> 'city', '')), 'website', v_template_id,
    trim(coalesce(p_customer ->> 'message', '')),
    case when v_agent is null then 'direct' else 'agent_link' end, v_agent, v_agent, p_ip_hash, v_package.id, 'won'
  )
  returning * into v_lead;

  v_client_id := private.write_client(null, jsonb_build_object(
    'contact_name', v_name, 'phone', v_phone, 'email', v_lead.email,
    'business_name', coalesce(nullif(v_business, ''), v_name),
    'category', coalesce(v_category, 'other'), 'city', v_lead.city
  ), v_owner);

  -- The customer paid the package price, so no direct-customer discount applies.
  insert into public.projects (client_id, title, sales_agent_id, acquisition, referral_agent_id,
                               commission_percent, discount_percent, lead_id)
  values (
    v_client_id, left(coalesce(nullif(v_business, ''), v_name) || ' website', 200), v_owner,
    case when v_agent is null then 'direct' else 'agent_referral' end, v_agent,
    case when v_agent is null then null else private.setting_percent('agent_commission_percent') end,
    case when v_agent is null then 0 end, v_lead.id
  )
  returning id into v_project_id;

  perform private.write_project_fields(v_project_id, jsonb_build_object(
    'requirements', left(trim(
      'Online order: ' || v_package.name || ' package.' ||
      case when (v_price ->> 'extra_pages')::integer > 0 then E'\nExtra pages: ' || (v_price ->> 'extra_pages') else '' end ||
      case when jsonb_array_length(v_price -> 'addon_codes') > 0 then E'\nAdd-ons: ' ||
        (select string_agg(l ->> 'description', ', ') from jsonb_array_elements(v_price -> 'lines') l where l ->> 'kind' = 'addon') else '' end ||
      case when v_lead.message <> '' then E'\n\n' || v_lead.message else '' end), 5000),
    'package_name', v_package.name,
    'budget_estimate', v_total,
    'page_mode', 'default',
    'deadline', (current_date + v_package.delivery_days)::text,
    'priority', 'normal',
    'confirmed', true,
    'design_mode', case when v_template_id is null then 'custom' else 'template' end,
    'template_id', v_template_id,
    'template_version', p_template -> 'template_version',
    'template_snapshot', p_template -> 'template_snapshot'
  ), coalesce(nullif(v_business, ''), v_name));

  v_pages := case
    when jsonb_typeof(p_template -> 'template_snapshot' -> 'pages') = 'array' and jsonb_array_length(p_template -> 'template_snapshot' -> 'pages') > 0
      then (select jsonb_agg(jsonb_build_object('name', left(x, 80), 'is_default', true))
            from jsonb_array_elements_text(p_template -> 'template_snapshot' -> 'pages') x)
    else '[{"name":"Home","is_default":true},{"name":"About","is_default":true},{"name":"Services","is_default":true},{"name":"Contact","is_default":true}]'::jsonb
  end;
  perform private.replace_pages(v_project_id, v_pages);

  insert into public.project_status_history (project_id, from_status, to_status, changed_by, note)
  values (v_project_id, null, 'draft', null, 'Created from online order');
  update public.projects set original_submission = private.project_snapshot(v_project_id) where id = v_project_id;
  perform private.apply_status(v_project_id, 'draft', 'submitted', 'Online order — payment pending');

  -- Accepted quote recording exactly what was bought at which price.
  insert into public.quotes (lead_id, project_id, source, status, current_version, customer_name, customer_business,
                             customer_phone, customer_email, token_hash, token_expires_at, sent_at,
                             accepted_version, accepted_at, accepted_by_name)
  values (v_lead.id, v_project_id, 'instant', 'draft', 1, v_name, v_business, v_phone, v_lead.email,
          private.hash_quote_token(v_token), now() + interval '30 days', now(), null, null, null)
  returning id, reference into v_quote_id, v_quote_ref;
  insert into public.quote_versions (
    quote_id, version, package_id, package_price_version, package_snapshot, extra_pages, addon_codes, lines, currency,
    subtotal, adjustment, gst_mode, gst_rate_bp, taxable_amount, tax_amount, total, terms, valid_until,
    created_by, approved_by, approved_at)
  values (
    v_quote_id, 1, v_package.id, v_package.price_version, private.package_snapshot(v_package),
    (v_price ->> 'extra_pages')::integer, private.jsonb_text_array(v_price -> 'addon_codes'), v_price -> 'lines',
    v_price ->> 'currency', (v_price ->> 'subtotal')::bigint, 0, v_price ->> 'gst_mode',
    (v_price ->> 'gst_rate_bp')::integer, (v_price ->> 'taxable_amount')::bigint, (v_price ->> 'tax_amount')::bigint,
    v_total, v_package.terms, current_date + 30, null, v_founder, now());
  update public.quotes set status = 'accepted', accepted_version = 1, accepted_at = now(), accepted_by_name = v_name
  where id = v_quote_id;

  -- A normal payment request. Pre-approved only when the founder said so for
  -- this package; it is NOT paid until a verified provider event arrives.
  v_payment_status := case when v_package.checkout_preapproved then 'approved' else 'awaiting_approval' end;
  insert into public.payments (project_id, kind, description, amount, currency, requested_by, notify_customer,
                               quote_id, status, approved_by, approved_at)
  values (v_project_id, 'advance', left('Online order ' || v_quote_ref || ': ' || v_package.name, 500), v_total,
          v_price ->> 'currency', v_founder, true, v_quote_id, v_payment_status,
          case when v_package.checkout_preapproved then v_founder end,
          case when v_package.checkout_preapproved then now() end)
  returning id into v_payment_id;

  update public.leads set project_id = v_project_id where id = v_lead.id;
  perform private.add_lead_activity(v_lead.id, 'converted', 'Online order ' || v_quote_ref || ' (' || v_package.name || ') — payment pending', null, 'won');

  perform private.audit_as(null, 'order.created', 'quote', v_quote_id, jsonb_build_object(
    'package_id', v_package.id, 'price_version', v_package.price_version, 'total', v_total,
    'project_id', v_project_id, 'lead_id', v_lead.id, 'source', v_lead.source));
  perform private.audit_as(null, 'payment.requested', 'payment', v_payment_id, jsonb_build_object(
    'project_id', v_project_id, 'amount', v_total, 'currency', v_price ->> 'currency', 'kind', 'advance',
    'source', 'instant_checkout'));
  if v_package.checkout_preapproved then
    perform private.audit_as(null, 'payment.preapproved', 'payment', v_payment_id, jsonb_build_object(
      'package_id', v_package.id, 'price_version', v_package.price_version, 'approved_by', v_founder,
      'price_approved_at', v_package.price_approved_at));
  else
    perform private.notify_roles(array['founder']::public.app_role[], 'Online order needs payment approval',
      v_package.name || ' for ' || v_name || ': INR ' || to_char(v_total / 100.0, 'FM999999999990.00'),
      '/payments/' || v_payment_id);
  end if;
  perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'New online order',
    v_quote_ref || ' · ' || v_package.name || ' for ' || v_name || ' (payment pending)', '/projects/' || v_project_id);
  perform private.notify(v_agent, 'New online order from your link', v_quote_ref || ' · ' || v_package.name, '/projects/' || v_project_id);

  return jsonb_build_object(
    'reference', v_quote_ref, 'token', v_token, 'quote_id', v_quote_id, 'project_id', v_project_id,
    'payment_id', v_payment_id, 'payment_status', v_payment_status, 'total', v_total, 'approved_by', v_founder);
end;
$$;

-- Enquiries can now name the package the visitor asked about.
drop function public.submit_public_lead(text, text, text, text, text, text, text, text, text, text, text);
create or replace function public.submit_public_lead(
  p_name text, p_phone text, p_email text, p_business_name text, p_category text, p_city text,
  p_service text, p_template_id text, p_message text, p_referral_code text, p_ip_hash text,
  p_package_slug text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agent uuid;
  v_lead public.leads;
begin
  if (select count(*) from public.leads where phone = trim(p_phone) and created_at > now() - interval '24 hours') >= 3
     or (p_ip_hash is not null and (select count(*) from public.leads where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 5) then
    raise exception 'We already received your request. Our team will contact you soon.';
  end if;

  if p_referral_code ~ '^[A-Z0-9]{8}$' then
    select id into v_agent from public.profiles
    where referral_code = p_referral_code and is_active and role::text in ('sales', 'manager', 'founder');
  end if;

  insert into public.leads (name, phone, email, business_name, category, city, service, template_id, message, source,
                            referred_by, assigned_to, ip_hash, package_id)
  values (
    trim(p_name), trim(p_phone), lower(trim(coalesce(p_email, ''))), trim(coalesce(p_business_name, '')),
    nullif(p_category, '')::public.business_category, trim(coalesce(p_city, '')), p_service,
    nullif(p_template_id, ''), trim(coalesce(p_message, '')),
    case when v_agent is null then 'direct' else 'agent_link' end, v_agent, v_agent, p_ip_hash,
    (select id from public.service_packages where slug = p_package_slug and is_active)
  )
  returning * into v_lead;

  insert into public.notifications (user_id, title, body, link)
  select p.id, 'New website enquiry', v_lead.name || coalesce(' · ' || nullif(v_lead.business_name, ''), ''), '/leads/' || v_lead.id
  from public.profiles p
  where p.is_active and (p.role::text in ('founder', 'manager') or p.id = v_agent);

  perform private.audit_as(null, 'lead.created', 'lead', v_lead.id, jsonb_build_object('source', v_lead.source));
  return v_lead.reference;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.protect_quote_version(), private.protect_accepted_quote(),
  private.price_package(public.service_packages, integer, text[], bigint),
  private.package_snapshot(public.service_packages), private.check_package_limits(public.service_packages),
  private.json_int(jsonb, text, bigint, bigint, text),
  private.public_package_json(public.service_packages),
  private.insert_quote_version(uuid, integer, uuid, integer, text[], bigint, text, text, date, text),
  private.new_quote_token(), private.hash_quote_token(text), private.quote_by_token(text, boolean),
  public.save_service_package(uuid, jsonb),
  public.get_public_packages(),
  public.price_public_package(text, integer, text[]),
  public.create_quote(uuid, uuid, uuid, integer, text[], bigint, text, text, date, text),
  public.revise_quote(uuid, uuid, integer, text[], bigint, text, text, date, text),
  public.approve_quote(uuid),
  public.issue_quote_link(uuid, integer),
  public.withdraw_quote(uuid, text),
  public.request_quote_payment(uuid, public.payment_kind, bigint, text),
  public.get_public_quote(text),
  public.respond_to_quote(text, integer, boolean, text, text),
  public.create_instant_order(text, integer, text[], bigint, jsonb, jsonb, text, text),
  public.submit_public_lead(text, text, text, text, text, text, text, text, text, text, text, text)
from public, anon, authenticated;

-- RLS helper used by the select policies.
grant execute on function private.can_access_quote(uuid) to authenticated;

-- Staff (each function re-checks the exact role).
grant execute on function
  public.save_service_package(uuid, jsonb),
  public.create_quote(uuid, uuid, uuid, integer, text[], bigint, text, text, date, text),
  public.revise_quote(uuid, uuid, integer, text[], bigint, text, text, date, text),
  public.approve_quote(uuid),
  public.issue_quote_link(uuid, integer),
  public.withdraw_quote(uuid, text),
  public.request_quote_payment(uuid, public.payment_kind, bigint, text)
to authenticated;

-- Public website: the catalogue, price preview and the token-protected quote.
grant execute on function
  public.get_public_packages(),
  public.price_public_package(text, integer, text[]),
  public.get_public_quote(text),
  public.respond_to_quote(text, integer, boolean, text, text)
to anon, authenticated;

-- create_instant_order and submit_public_lead: service role only.
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
