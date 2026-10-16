-- Agency Ops Portal — core schema
-- Tables, enums, constraints and indexes. Access rules live in
-- 20261015000200_security.sql and business operations in 20261015000300_functions.sql.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('founder', 'manager', 'sales', 'developer');

create type public.project_status as enum (
  'draft', 'submitted', 'manager_review', 'awaiting_assignment', 'assigned', 'in_progress',
  'internal_review', 'revision_requested', 'ready_for_delivery', 'delivered', 'completed',
  'on_hold', 'cancelled'
);

create type public.priority_level as enum ('low', 'normal', 'high', 'urgent');

create type public.business_category as enum ('gym_fitness', 'hospital_clinic', 'restaurant', 'catering', 'other');

create type public.update_kind as enum (
  'progress', 'comment', 'blocker', 'revision_request', 'review_note', 'requirement_change', 'delivery'
);

-- 'everyone' = all staff with access to the project (including the sales agent)
-- 'internal' = delivery team only (managers, founders, assigned developer)
create type public.update_visibility as enum ('everyone', 'internal');

create type public.asset_kind as enum ('logo', 'reference_image', 'brand_photo', 'other');

create type public.payment_kind as enum ('advance', 'milestone', 'final', 'other');

create type public.payment_status as enum (
  'awaiting_approval', 'rejected', 'approved', 'created', 'authorized', 'partially_paid', 'paid',
  'failed', 'expired', 'cancelled', 'refund_pending', 'partially_refunded', 'refunded', 'disputed'
);

-- simulated = no provider involved (development only); test/live = Razorpay key mode
create type public.payment_mode as enum ('simulated', 'test', 'live');

create type public.issue_status as enum (
  'open', 'investigating', 'waiting_for_founder', 'waiting_for_provider', 'resolved', 'closed'
);

create type public.refund_status as enum ('requested', 'approved', 'rejected', 'processing', 'processed', 'failed');

create type public.webhook_event_status as enum ('received', 'processed', 'ignored', 'failed');

-- ---------------------------------------------------------------------------
-- Utility functions
-- ---------------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Short human-friendly reference, e.g. AOP-3F9A1C2B. Not sequential, not secret.
create or replace function private.short_ref(p_prefix text)
returns text
language sql
volatile
set search_path = ''
as $$
  select p_prefix || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
$$;

-- Mirrors slugify() in src/lib/domain/page-templates.ts (ASCII subset).
create or replace function private.slugify(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(left(trim(both '-' from regexp_replace(lower(coalesce(p_value, '')), '[^a-z0-9]+', '-', 'g')), 60), ''),
    'page'
  );
$$;

-- ---------------------------------------------------------------------------
-- Staff profiles (one per Supabase Auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  email text not null,
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  role public.app_role not null,
  phone text check (phone is null or phone ~ '^\+?[0-9][0-9 ()-]{6,19}$'),
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  deactivated_at timestamptz,
  last_invited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_role_active_idx on public.profiles (role) where is_active;
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null default '' check (char_length(contact_name) <= 120),
  business_name text not null check (char_length(trim(business_name)) between 1 and 160),
  phone text not null default '' check (phone = '' or phone ~ '^\+?[0-9][0-9 ()-]{6,19}$'),
  email text not null default '' check (email = '' or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  category public.business_category not null,
  city text not null default '' check (char_length(city) <= 120),
  reference_url text check (reference_url is null or (reference_url ~ '^https://[^\s/?#]+\.[^\s/?#]+' and char_length(reference_url) <= 2048)),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_category_idx on public.clients (category);
create index clients_created_by_idx on public.clients (created_by);
create trigger clients_touch before update on public.clients
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('AOP'),
  client_id uuid not null references public.clients (id) on delete restrict,
  title text not null check (char_length(trim(title)) between 1 and 200),
  requirements text not null default '' check (char_length(requirements) <= 5000),
  package_name text not null default '' check (char_length(package_name) <= 120),
  budget_estimate bigint check (budget_estimate is null or budget_estimate between 0 and 10000000000),
  reference_urls text[] not null default '{}' check (cardinality(reference_urls) <= 10),
  page_mode text not null default 'default' check (page_mode in ('default', 'custom')),
  confirmed boolean not null default false,
  -- Frozen copy of what sales originally submitted; never overwritten.
  original_submission jsonb,
  sales_agent_id uuid not null references public.profiles (id),
  developer_id uuid references public.profiles (id),
  manager_id uuid references public.profiles (id),
  status public.project_status not null default 'draft',
  status_before_hold public.project_status,
  priority public.priority_level not null default 'normal',
  deadline date,
  progress_percent smallint not null default 0 check (progress_percent between 0 and 100),
  preview_url text check (preview_url is null or (preview_url ~ '^https://[^\s/?#]+\.[^\s/?#]+' and char_length(preview_url) <= 2048)),
  live_url text check (live_url is null or (live_url ~ '^https://[^\s/?#]+\.[^\s/?#]+' and char_length(live_url) <= 2048)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  delivered_at timestamptz,
  completed_at timestamptz,
  last_activity_at timestamptz not null default now()
);
create index projects_status_idx on public.projects (status);
create index projects_developer_idx on public.projects (developer_id);
create index projects_sales_agent_idx on public.projects (sales_agent_id);
create index projects_client_idx on public.projects (client_id);
create index projects_deadline_idx on public.projects (deadline) where status not in ('completed', 'cancelled');
create index projects_updated_idx on public.projects (updated_at desc);
create trigger projects_touch before update on public.projects
  for each row execute function private.touch_updated_at();

create table public.project_pages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9-]{1,64}$'),
  sort_order integer not null check (sort_order >= 0),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (project_id, slug),
  unique (project_id, sort_order)
);

create table public.project_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  kind public.asset_kind not null,
  storage_path text not null unique
    check (storage_path ~ '^projects/[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp|gif|pdf)$'),
  original_name text not null check (char_length(original_name) between 1 and 200),
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  uploaded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index project_assets_project_idx on public.project_assets (project_id);

create table public.project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid references public.profiles (id),
  kind public.update_kind not null,
  visibility public.update_visibility not null default 'everyone',
  body text not null check (char_length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index project_updates_project_idx on public.project_updates (project_id, created_at desc);

create table public.project_status_history (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  from_status public.project_status,
  to_status public.project_status not null,
  changed_by uuid references public.profiles (id),
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now()
);
create index project_status_history_project_idx on public.project_status_history (project_id, created_at);

-- Why a separate table: authorised corrections to submitted requirements must be
-- visible to everyone working on the project, while audit_logs is founder-only.
create table public.project_requirement_changes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  changed_by uuid references public.profiles (id),
  reason text not null check (char_length(trim(reason)) between 1 and 1000),
  before jsonb not null,
  after jsonb not null,
  created_at timestamptz not null default now()
);
create index project_requirement_changes_project_idx on public.project_requirement_changes (project_id, created_at);

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('PAY'),
  project_id uuid not null references public.projects (id) on delete restrict,
  kind public.payment_kind not null,
  description text not null default '' check (char_length(description) <= 500),
  amount bigint not null check (amount > 0 and amount <= 10000000000),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  status public.payment_status not null default 'awaiting_approval',
  mode public.payment_mode,
  requested_by uuid not null references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  rejected_by uuid references public.profiles (id),
  rejected_at timestamptz,
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 1000),
  notify_customer boolean not null default false,
  razorpay_payment_link_id text unique,
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  payment_link_url text check (payment_link_url is null or payment_link_url ~ '^https?://'),
  link_expires_at timestamptz,
  amount_paid bigint not null default 0 check (amount_paid >= 0),
  amount_refunded bigint not null default 0 check (amount_refunded >= 0 and amount_refunded <= amount_paid),
  paid_at timestamptz,
  last_event_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_project_idx on public.payments (project_id);
create index payments_status_idx on public.payments (status);
create index payments_created_idx on public.payments (created_at desc);
create trigger payments_touch before update on public.payments
  for each row execute function private.touch_updated_at();

-- Safe record of every provider event: ids, type, outcome and a minimal
-- summary. No raw payloads, card data, VPAs or customer contact details.
create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text not null unique check (char_length(provider_event_id) <= 200),
  event_type text not null check (char_length(event_type) <= 100),
  payment_id uuid references public.payments (id) on delete restrict,
  status public.webhook_event_status not null default 'received',
  outcome text check (outcome is null or char_length(outcome) <= 500),
  summary jsonb not null default '{}'::jsonb,
  occurred_at timestamptz,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
create index payment_webhook_events_payment_idx on public.payment_webhook_events (payment_id, received_at desc);
create index payment_webhook_events_status_idx on public.payment_webhook_events (status, received_at desc);

create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('RFD'),
  payment_id uuid not null references public.payments (id) on delete restrict,
  project_id uuid not null references public.projects (id) on delete restrict,
  amount bigint not null check (amount > 0),
  reason text not null check (char_length(trim(reason)) between 5 and 1000),
  status public.refund_status not null default 'requested',
  requested_by uuid references public.profiles (id),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  razorpay_refund_id text unique,
  submitted_at timestamptz,
  processed_at timestamptz,
  failure_reason text check (failure_reason is null or char_length(failure_reason) <= 500),
  external boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- At most one open refund request per payment prevents duplicates / double refunds.
create unique index refund_requests_one_open_per_payment
  on public.refund_requests (payment_id) where status in ('requested', 'approved', 'processing') and not external;
create index refund_requests_status_idx on public.refund_requests (status, created_at desc);
create trigger refund_requests_touch before update on public.refund_requests
  for each row execute function private.touch_updated_at();

create table public.payment_issues (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.short_ref('ISS'),
  project_id uuid not null references public.projects (id) on delete restrict,
  payment_id uuid references public.payments (id) on delete restrict,
  title text not null check (char_length(trim(title)) between 3 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  priority public.priority_level not null default 'normal',
  status public.issue_status not null default 'open',
  source text not null default 'manual' check (source in ('manual', 'system')),
  assigned_to uuid references public.profiles (id),
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  technical_resolved_at timestamptz,
  technical_resolved_by uuid references public.profiles (id),
  resolution_summary text check (resolution_summary is null or char_length(resolution_summary) <= 2000),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payment_issues_status_idx on public.payment_issues (status, priority);
create index payment_issues_assignee_idx on public.payment_issues (assigned_to);
create index payment_issues_project_idx on public.payment_issues (project_id);
create index payment_issues_payment_idx on public.payment_issues (payment_id);
create trigger payment_issues_touch before update on public.payment_issues
  for each row execute function private.touch_updated_at();

-- Why a separate table: an issue accumulates many investigation notes from
-- different people over time; a single text column would lose authorship.
create table public.payment_issue_notes (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.payment_issues (id) on delete cascade,
  author_id uuid references public.profiles (id),
  body text not null check (char_length(trim(body)) between 1 and 5000),
  is_technical_resolution boolean not null default false,
  created_at timestamptz not null default now()
);
create index payment_issue_notes_issue_idx on public.payment_issue_notes (issue_id, created_at);

-- ---------------------------------------------------------------------------
-- Notifications, audit, settings, maintenance
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 1000),
  link text check (link is null or link ~ '^/[^/\\]'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id),
  action text not null check (char_length(action) <= 100),
  entity_type text not null check (char_length(entity_type) <= 50),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

-- Audit records are append-only, even for the service role.
create or replace function private.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = '42501';
end;
$$;
create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function private.prevent_audit_mutation();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function private.prevent_audit_mutation();

create table public.app_settings (
  key text primary key check (key in ('agency_name', 'default_deadline_days', 'default_currency', 'default_priority')),
  value jsonb not null,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values
  ('agency_name', '"Our Agency"'::jsonb),
  ('default_deadline_days', '21'::jsonb),
  ('default_currency', '"INR"'::jsonb),
  ('default_priority', '"normal"'::jsonb);

create table public.maintenance_runs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cleanup')),
  dry_run boolean not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'partial', 'failed')),
  triggered_by text not null check (char_length(triggered_by) <= 100),
  summary jsonb not null default '{}'::jsonb,
  error text check (error is null or char_length(error) <= 2000),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index maintenance_runs_started_idx on public.maintenance_runs (started_at desc);
