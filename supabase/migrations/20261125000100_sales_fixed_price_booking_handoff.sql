-- Fixed template package prices and a payment-gated Sales -> management handoff.

-- The template-to-price map is database-owned. The JSON snapshot is supplied
-- by an authenticated client and must never choose its own price tier.
create table private.site_template_packages (
  template_id text primary key check (template_id ~ '^[a-z0-9-]{3,80}$'),
  tier text not null check (tier in ('basic', 'standard', 'premium')),
  package_slug text not null references public.service_packages(slug),
  check (
    (tier = 'basic' and package_slug = 'basic-html')
    or (tier = 'standard' and package_slug = 'website-hosting')
    or (tier = 'premium' and package_slug = 'nextjs-seo')
  )
);

insert into private.site_template_packages (template_id, tier, package_slug)
values
  ('gym-dark-studio', 'standard', 'website-hosting'),
  ('gym-premium-pt', 'premium', 'nextjs-seo'),
  ('gym-bright-local', 'basic', 'basic-html'),
  ('restaurant-premium', 'premium', 'nextjs-seo'),
  ('cafe-casual', 'standard', 'website-hosting'),
  ('restaurant-family', 'basic', 'basic-html'),
  ('clinic-modern', 'standard', 'website-hosting'),
  ('clinic-doctor-led', 'premium', 'nextjs-seo'),
  ('clinic-multispeciality', 'standard', 'website-hosting'),
  ('catering-wedding', 'premium', 'nextjs-seo'),
  ('catering-corporate', 'standard', 'website-hosting'),
  ('catering-local-party', 'basic', 'basic-html'),
  ('salon-luxe', 'premium', 'nextjs-seo'),
  ('salon-unisex', 'basic', 'basic-html'),
  ('spa-wellness', 'standard', 'website-hosting'),
  ('edu-coaching', 'standard', 'website-hosting'),
  ('edu-competitive', 'standard', 'website-hosting'),
  ('edu-kids', 'basic', 'basic-html'),
  ('hotel-heritage', 'premium', 'nextjs-seo'),
  ('travel-agency', 'standard', 'website-hosting'),
  ('hotel-budget', 'basic', 'basic-html'),
  ('retail-kirana', 'basic', 'basic-html'),
  ('retail-boutique', 'premium', 'nextjs-seo'),
  ('retail-electronics', 'standard', 'website-hosting'),
  ('services-repair', 'basic', 'basic-html'),
  ('services-cleaning', 'basic', 'basic-html'),
  ('services-professional', 'premium', 'nextjs-seo'),
  ('realestate-premium', 'premium', 'nextjs-seo'),
  ('realestate-broker', 'basic', 'basic-html'),
  ('realestate-builder', 'standard', 'website-hosting'),
  ('photo-wedding', 'premium', 'nextjs-seo'),
  ('photo-portrait', 'standard', 'website-hosting'),
  ('photo-product', 'standard', 'website-hosting'),
  ('auto-service', 'standard', 'website-hosting'),
  ('auto-showroom', 'standard', 'website-hosting'),
  ('auto-bike', 'basic', 'basic-html'),
  ('interior-luxury', 'premium', 'nextjs-seo'),
  ('interior-modular', 'standard', 'website-hosting'),
  ('interior-office', 'standard', 'website-hosting'),
  ('event-wedding-planner', 'premium', 'nextjs-seo'),
  ('event-corporate', 'premium', 'nextjs-seo'),
  ('event-birthday', 'basic', 'basic-html'),
  ('atelier-noir', 'premium', 'nextjs-seo'),
  ('maison-rose', 'premium', 'nextjs-seo'),
  ('saffron-table', 'premium', 'nextjs-seo'),
  ('form-house', 'premium', 'nextjs-seo'),
  ('casa-sol', 'premium', 'nextjs-seo'),
  ('morrow-frames', 'premium', 'nextjs-seo'),
  ('arcwell-clinic', 'premium', 'nextjs-seo'),
  ('northline-estates', 'premium', 'nextjs-seo'),
  ('little-ritual', 'premium', 'nextjs-seo'),
  ('monogram-events', 'premium', 'nextjs-seo'),
  ('rangrez-craft-house', 'premium', 'nextjs-seo'),
  ('gully-chaat-club', 'premium', 'nextjs-seo'),
  ('sattva-ayurveda-house', 'premium', 'nextjs-seo'),
  ('rankwise-academy', 'premium', 'nextjs-seo'),
  ('monsoon-miles', 'premium', 'nextjs-seo'),
  ('shaadi-sutra-studio', 'premium', 'nextjs-seo'),
  ('afterglow-auto-lab', 'premium', 'nextjs-seo'),
  ('blackline-architects', 'premium', 'nextjs-seo'),
  ('mitti-farm-market', 'premium', 'nextjs-seo'),
  ('gulmohar-bridal-jewels', 'premium', 'nextjs-seo'),
  ('latest-form-club', 'premium', 'nextjs-seo'),
  ('latest-foodly-table', 'premium', 'nextjs-seo'),
  ('latest-arc-health', 'premium', 'nextjs-seo'),
  ('latest-saffron-catering', 'premium', 'nextjs-seo'),
  ('latest-serein-studio', 'premium', 'nextjs-seo'),
  ('latest-northstar-learning', 'premium', 'nextjs-seo'),
  ('latest-slowstay-collective', 'premium', 'nextjs-seo'),
  ('latest-object-and-form', 'premium', 'nextjs-seo'),
  ('latest-goodhands-home', 'premium', 'nextjs-seo'),
  ('latest-openhouse-property', 'premium', 'nextjs-seo'),
  ('latest-stillroom-portfolio', 'premium', 'nextjs-seo'),
  ('latest-voltage-motors', 'premium', 'nextjs-seo'),
  ('latest-studio-spatial', 'premium', 'nextjs-seo'),
  ('latest-afterhours-events', 'premium', 'nextjs-seo'),
  ('school-basic', 'basic', 'basic-html'),
  ('school-standard', 'standard', 'website-hosting'),
  ('school-premium', 'premium', 'nextjs-seo'),
  ('spice-basic', 'basic', 'basic-html'),
  ('spice-standard', 'standard', 'website-hosting'),
  ('spice-premium', 'premium', 'nextjs-seo'),
  ('footwear-basic', 'basic', 'basic-html'),
  ('footwear-standard', 'standard', 'website-hosting'),
  ('footwear-premium', 'premium', 'nextjs-seo'),
  ('utensils-basic', 'basic', 'basic-html'),
  ('utensils-standard', 'standard', 'website-hosting'),
  ('utensils-premium', 'premium', 'nextjs-seo'),
  ('supermarket-basic', 'basic', 'basic-html'),
  ('supermarket-standard', 'standard', 'website-hosting'),
  ('supermarket-premium', 'premium', 'nextjs-seo'),
  ('hardware-basic', 'basic', 'basic-html'),
  ('hardware-standard', 'standard', 'website-hosting'),
  ('hardware-premium', 'premium', 'nextjs-seo'),
  ('chemical-basic', 'basic', 'basic-html'),
  ('chemical-standard', 'standard', 'website-hosting'),
  ('chemical-premium', 'premium', 'nextjs-seo'),
  ('transport-basic', 'basic', 'basic-html'),
  ('transport-standard', 'standard', 'website-hosting'),
  ('transport-premium', 'premium', 'nextjs-seo'),
  ('electronics-basic', 'basic', 'basic-html'),
  ('electronics-standard', 'standard', 'website-hosting'),
  ('electronics-premium', 'premium', 'nextjs-seo'),
  ('medical-basic', 'basic', 'basic-html'),
  ('medical-standard', 'standard', 'website-hosting'),
  ('medical-premium', 'premium', 'nextjs-seo'),
  ('books-basic', 'basic', 'basic-html'),
  ('books-standard', 'standard', 'website-hosting'),
  ('books-premium', 'premium', 'nextjs-seo'),
  ('jeweller-basic', 'basic', 'basic-html'),
  ('jeweller-standard', 'standard', 'website-hosting'),
  ('jeweller-premium', 'premium', 'nextjs-seo'),
  ('mithai-basic', 'basic', 'basic-html'),
  ('mithai-standard', 'standard', 'website-hosting'),
  ('mithai-premium', 'premium', 'nextjs-seo'),
  ('boutique-basic', 'basic', 'basic-html'),
  ('boutique-standard', 'standard', 'website-hosting'),
  ('boutique-premium', 'premium', 'nextjs-seo'),
  ('krishi-basic', 'basic', 'basic-html'),
  ('krishi-standard', 'standard', 'website-hosting'),
  ('krishi-premium', 'premium', 'nextjs-seo'),
  ('banquet-basic', 'basic', 'basic-html'),
  ('banquet-standard', 'standard', 'website-hosting'),
  ('banquet-premium', 'premium', 'nextjs-seo')
on conflict (template_id) do nothing;

alter table private.site_template_packages enable row level security;
revoke all on private.site_template_packages from public, anon, authenticated, service_role;

create or replace function private.template_package_slug(p_template_id text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select package_slug
  from private.site_template_packages
  where template_id = p_template_id;
$$;

revoke all on function private.template_package_slug(text) from public, anon, authenticated, service_role;

-- A catalog design's total is always the current server-configured package
-- price. Accepted quotes cannot replace a fixed template price.
create or replace function private.project_agreed_total(p_project_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.payment_plan_version = 1 and p.design_mode = 'custom' then p.quote_amount
    when p.payment_plan_version = 1 and p.design_mode = 'template'
      and private.template_package_slug(p.template_id) is not null then p.quote_amount
    else coalesce((
      select v.total
      from public.quotes q
      join public.quote_versions v on v.quote_id = q.id and v.version = q.accepted_version
      where q.status = 'accepted'
        and (q.project_id = p_project_id or exists (
          select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
        ))
      order by q.accepted_at desc limit 1
    ), p.quote_amount)
  end
  from public.projects p
  where p.id = p_project_id;
$$;

-- A project is eligible for management access only when its exact 30% booking
-- payment was confirmed against the stored amount and has not been refunded
-- or put into dispute review.
create or replace function private.project_booking_confirmed(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects pr
    where pr.id = p_project_id
      and pr.payment_plan_version = 1
      and pr.quote_amount > 0
      and not exists (
        select 1 from public.payments hold
        where hold.project_id = pr.id and hold.status in ('refund_pending', 'disputed')
      )
      and exists (
        select 1 from public.payments pay
        where pay.project_id = pr.id
          and pay.kind = 'advance'
          and pay.currency = 'INR'
          and pay.amount = private.project_booking_amount(pr.id, private.project_agreed_total(pr.id))
          and pay.status in ('paid', 'partially_refunded')
          and pay.amount_paid >= pay.amount
          and greatest(0, pay.amount_paid - pay.amount_refunded) >= pay.amount
      )
  );
$$;

revoke all on function private.project_booking_confirmed(uuid) from public, anon;
grant execute on function private.project_booking_confirmed(uuid) to authenticated, service_role;

-- Repair old Sales drafts once, then lock the database-derived price as soon
-- as a catalog design is selected. Editing the browser payload cannot change it.
update public.projects p
set package_name = case when p.design_mode = 'custom' then 'Custom' else case (
      select map.tier from private.site_template_packages map where map.template_id = p.template_id
    )
      when 'basic' then 'Basic'
      when 'standard' then 'Standard'
      when 'premium' then 'Premium'
    end end,
    quote_amount = case when exists (
      select 1 from public.payments pay where pay.project_id = p.id and pay.kind = 'advance'
        and pay.status not in ('rejected', 'cancelled', 'expired')
    ) then p.quote_amount else (private.price_package(sp, 0, '{}'::text[], 0) ->> 'total')::bigint end,
    booking_rule = case when exists (
      select 1 from public.payments pay where pay.project_id = p.id and pay.kind = 'advance'
        and pay.status not in ('rejected', 'cancelled', 'expired')
    ) then p.booking_rule else 2 end,
    payment_plan_version = 1
from public.service_packages sp
where p.status = 'draft'
  and p.design_mode in ('template', 'custom')
  and sp.slug = case when p.design_mode = 'custom' then 'premium-custom' else private.template_package_slug(p.template_id) end
  and sp.mode = 'instant';

create or replace function private.enforce_template_package_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier text;
  v_slug text;
  v_label text;
  v_package public.service_packages;
  v_total bigint;
begin
  if tg_op = 'UPDATE' and old.status = 'draft'
     and old.design_mode is not distinct from new.design_mode
     and old.template_id is not distinct from new.template_id
     and old.template_version is not distinct from new.template_version
     and old.template_snapshot is not distinct from new.template_snapshot
     and new.quote_amount is null and old.quote_amount is not null then
    -- Draft save payloads intentionally omit client-controlled prices. Keep the
    -- stored database price when ordinary client details are edited.
    new.quote_amount := old.quote_amount;
    new.package_name := old.package_name;
  end if;

  if tg_op = 'UPDATE' and old.status = 'draft'
     and (old.design_mode is distinct from new.design_mode
       or old.template_id is distinct from new.template_id
       or old.template_version is distinct from new.template_version
       or old.template_snapshot is distinct from new.template_snapshot
       or old.package_name is distinct from new.package_name
       or old.quote_amount is distinct from new.quote_amount)
     and exists (
       select 1 from public.payments pay where pay.project_id = old.id
         and pay.kind = 'advance' and pay.status not in ('rejected', 'cancelled', 'expired')
     ) then
    raise exception 'The selected design is locked while its booking link is active. Cancel the link before choosing another design.' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and old.status <> 'draft'
     and (new.design_mode is distinct from old.design_mode
       or new.template_id is distinct from old.template_id
       or new.template_version is distinct from old.template_version
       or new.template_snapshot is distinct from old.template_snapshot
       or new.package_name is distinct from old.package_name
       or new.quote_amount is distinct from old.quote_amount) then
    raise exception 'The selected design and its published package price are locked after submission.' using errcode = '42501';
  end if;

  if new.design_mode not in ('template', 'custom') then
    return new;
  end if;

  if new.design_mode = 'custom' then
    v_tier := 'custom';
    v_slug := 'premium-custom';
  else
    select map.tier, map.package_slug into v_tier, v_slug
    from private.site_template_packages map where map.template_id = new.template_id;
    if not found or new.template_snapshot ->> 'id' is distinct from new.template_id
       or new.template_snapshot ->> 'version' is distinct from new.template_version::text then
      raise exception 'Choose a valid catalog design before setting its package price.';
    end if;
    if new.template_snapshot ->> 'tier' is null then
      new.template_snapshot := jsonb_set(new.template_snapshot, '{tier}', to_jsonb(v_tier), true);
    elsif new.template_snapshot ->> 'tier' is distinct from v_tier then
      raise exception 'The selected design does not match its catalog package.';
    end if;
  end if;

  select * into v_package from public.service_packages where slug = v_slug and mode = 'instant';
  if not found then
    raise exception 'This design package is unavailable for new bookings. Please contact management.';
  end if;
  if (tg_op = 'INSERT' or old.template_id is distinct from new.template_id
      or old.template_version is distinct from new.template_version
      or old.quote_amount is null) and not v_package.is_active then
    raise exception 'This design package is temporarily unavailable for new bookings.';
  end if;

  v_label := case v_tier
    when 'basic' then 'Basic'
    when 'standard' then 'Standard'
    when 'premium' then 'Premium'
    when 'custom' then 'Custom'
  end;
  v_total := (private.price_package(v_package, 0, '{}'::text[], 0) ->> 'total')::bigint;

  if tg_op = 'UPDATE'
     and old.design_mode = new.design_mode
     and old.template_id is not distinct from new.template_id
     and old.template_version is not distinct from new.template_version
     and old.quote_amount is not null then
    -- A saved draft keeps the price it already showed, even if the catalog
    -- package is edited later. A client cannot alter that stored value.
    v_total := old.quote_amount;
  end if;

  new.package_name := v_label;
  new.quote_amount := v_total;
  new.payment_plan_version := 1;
  return new;
end;
$$;

drop trigger if exists projects_enforce_template_package_price on public.projects;
create trigger projects_enforce_template_package_price
  before insert or update of design_mode, template_id, template_version, template_snapshot,
    package_name, quote_amount on public.projects
  for each row execute function private.enforce_template_package_price();

-- Managers and founders do not receive draft Sales project details before the
-- booking is provider-confirmed. The Sales owner retains access throughout.
create or replace function private.can_access_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects pr
    where pr.id = p_project_id
      and case private.current_app_role()
        -- Founder retains full oversight. Unpaid projects still remain in the
        -- Sales owner's worklist and are not handed to the manager queue.
        when 'founder' then true
        when 'manager' then not (
          exists (
            select 1 from public.profiles owner_profile
            where owner_profile.id = pr.sales_agent_id and owner_profile.role::text = 'sales'
          ) and not private.project_booking_confirmed(pr.id)
        )
        when 'sales' then pr.sales_agent_id = auth.uid()
        when 'developer' then private.is_project_developer(pr, auth.uid()) and not (
          exists (
            select 1 from public.profiles owner_profile
            where owner_profile.id = pr.sales_agent_id and owner_profile.role::text = 'sales'
          ) and not private.project_booking_confirmed(pr.id)
        )
        else false
      end
  );
$$;

-- Project status cannot be advanced out of an unpaid Sales draft by directly
-- calling another server action or RPC. The payment-confirmation trigger below
-- is the only path that forwards it to management.
create or replace function private.require_sales_booking_before_handoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
       select 1 from public.profiles owner_profile
       where owner_profile.id = old.sales_agent_id and owner_profile.role::text = 'sales'
     ) and not private.project_booking_confirmed(old.id) and (
       (new.status is distinct from old.status and new.status <> 'cancelled')
       or (new.developer_id is not null and new.developer_id is distinct from old.developer_id)
       or (new.co_developer_id is not null and new.co_developer_id is distinct from old.co_developer_id)
     ) then
    raise exception 'A Sales project can move to management or a developer only after the booking payment is confirmed by the payment provider.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists projects_sales_booking_handoff_gate on public.projects;
create trigger projects_sales_booking_handoff_gate
  before update of status, developer_id, co_developer_id on public.projects
  for each row execute function private.require_sales_booking_before_handoff();

-- Routine Sales contacts remain private to their owner. Managers/founders see
-- a Sales lead only after a management-call request or verified booking.
drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads for select to authenticated
  using (
    (private.current_app_role()::text = 'founder')
    or (private.current_app_role()::text = 'manager' and (
      request_type = 'discussion'
      or referred_by is null
      or not exists (
        select 1 from public.profiles sales_owner
        where sales_owner.id = leads.referred_by and sales_owner.role::text = 'sales'
      )
      or (project_id is not null and private.project_booking_confirmed(project_id))
    ))
    or (private.current_app_role()::text = 'sales' and auth.uid() in (referred_by, assigned_to, created_by))
  );

-- Keep the manager dashboard's security-definer count aligned with the visible
-- enquiry policy so routine Sales contacts do not create phantom alerts.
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
      'leads_new', (select count(*) from public.leads l where l.status = 'new' and (
        v_role = 'founder' or (
          l.request_type = 'discussion'
          or l.referred_by is null
          or not exists (select 1 from public.profiles sp where sp.id = l.referred_by and sp.role::text = 'sales')
          or (l.project_id is not null and private.project_booking_confirmed(l.project_id))
        )
      )),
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

-- Sales may create the fixed booking link without waiting for a quote approval.
-- The amount comes from the selected template's saved database package price.
-- Existing accepted-quote projects keep their approved quote flow.
create or replace function public.request_sales_booking_payment(p_project_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_quote_id uuid;
  v_total bigint;
  v_amount bigint;
  v_payment_id uuid;
  v_is_template boolean;
begin
  perform private.require_role(array['sales']::public.app_role[]);
  select * into v_project from public.projects where id = p_project_id for update;
  if v_project.id is null then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  if v_project.sales_agent_id is distinct from auth.uid() then
    raise exception 'Only the sales representative assigned to this project can create its booking link.' using errcode = '42501';
  end if;
  if v_project.payment_plan_version <> 1 or v_project.status not in ('draft', 'submitted', 'manager_review', 'awaiting_assignment') then
    raise exception 'This project is not ready for a booking payment.';
  end if;

  select p.id into v_payment_id from public.payments p
  where p.project_id = p_project_id and p.kind = 'advance'
    and p.status not in ('rejected', 'cancelled', 'expired')
  order by p.created_at desc limit 1;
  if v_payment_id is not null then
    return v_payment_id;
  end if;

  v_is_template := v_project.design_mode = 'custom'
    or (v_project.design_mode = 'template'
      and private.template_package_slug(v_project.template_id) is not null);
  if v_is_template then
    if v_project.quote_amount is null or v_project.quote_amount <= 0 then
      raise exception 'The selected design has no valid fixed package price. Reopen the brief and choose the design again.';
    end if;
    if v_project.status = 'draft' and (
      not v_project.confirmed or v_project.deadline is null or v_project.deadline < current_date
      or trim(coalesce((select c.contact_name from public.clients c where c.id = v_project.client_id), '')) = ''
      or trim(coalesce((select c.phone from public.clients c where c.id = v_project.client_id), '')) = ''
      or not exists (select 1 from public.project_pages pp where pp.project_id = p_project_id)
    ) then
      raise exception 'Finish the client details, pages and confirmation before creating a booking link.';
    end if;
    v_total := v_project.quote_amount;
  else
    select q.id into v_quote_id
    from public.quotes q
    join public.quote_versions qv on qv.quote_id = q.id and qv.version = q.accepted_version
    where q.status = 'accepted' and q.accepted_version is not null and qv.approved_by is not null
      and (q.project_id = p_project_id or exists (
        select 1 from public.leads l where l.id = q.lead_id and l.project_id = p_project_id
      ))
    order by q.accepted_at desc limit 1;
    if v_quote_id is null then
      raise exception 'A manager or founder must approve the custom quote, and the client must accept it, before a booking link can be created.';
    end if;
    v_total := private.project_agreed_total(p_project_id);
  end if;

  if v_total is null or v_total <= 0 then
    raise exception 'The selected package does not have a valid price.';
  end if;
  v_amount := private.project_booking_amount(p_project_id, v_total);
  if v_amount is null or v_amount <= 0 then
    raise exception 'The booking amount could not be calculated.';
  end if;

  insert into public.payments (
    project_id, quote_id, kind, description, amount, currency, requested_by,
    notify_customer, status, approved_by, approved_at
  ) values (
    p_project_id, v_quote_id, 'advance',
    case when v_is_template then 'Fixed package booking payment — about 30%' else 'Booking payment — approved quote' end,
    v_amount, 'INR', auth.uid(), true, 'approved', null, now()
  ) returning id into v_payment_id;

  perform private.audit('payment.sales_booking_preapproved', 'payment', v_payment_id,
    jsonb_build_object('project_id', p_project_id, 'quote_id', v_quote_id,
      'amount', v_amount, 'fixed_template_price', v_is_template, 'requested_by', auth.uid()));
  return v_payment_id;
end;
$$;

revoke all on function public.request_sales_booking_payment(uuid) from public, anon;
grant execute on function public.request_sales_booking_payment(uuid) to authenticated;

-- A paid booking moves a Sales-owned fixed-template draft into the manager
-- queue. This runs only after apply_payment_event verifies provider amount and
-- currency; simulated/demo records cannot satisfy the production path.
create or replace function private.advance_sales_project_after_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  if new.kind <> 'advance' or new.status <> 'paid' or old.status = 'paid' then
    return new;
  end if;

  select * into v_project from public.projects where id = new.project_id for update;
  if v_project.id is null or v_project.sales_agent_id is null or v_project.status <> 'draft'
     or v_project.design_mode not in ('template', 'custom') or v_project.payment_plan_version <> 1
     or (v_project.design_mode = 'template' and private.template_package_slug(v_project.template_id) is null)
     or not private.project_booking_confirmed(v_project.id) then
    return new;
  end if;

  update public.projects set original_submission = coalesce(original_submission, private.project_snapshot(v_project.id))
    where id = v_project.id;
  perform private.apply_status(v_project.id, 'draft', 'submitted', 'Booking payment confirmed by the payment provider');
  perform private.audit_as(null, 'project.booking_paid_submitted', 'project', v_project.id,
    jsonb_build_object('payment_id', new.id, 'sales_agent_id', v_project.sales_agent_id));
  return new;
end;
$$;

drop trigger if exists payments_advance_sales_project on public.payments;
create trigger payments_advance_sales_project
  after update of status on public.payments
  for each row when (new.status = 'paid' and old.status is distinct from new.status)
  execute function private.advance_sales_project_after_booking();

-- A normal call log is private to Sales. Only a deliberate request to speak
-- with management changes a lead into a discussion request and notifies them.
create or replace function private.protect_lead_attribution()
returns trigger
language plpgsql
security definer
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
  if new.request_type is distinct from old.request_type
     and not (old.request_type = 'project' and new.request_type = 'discussion' and old.project_id is null
       and private.current_app_role() = 'sales' and old.referred_by = auth.uid()
       and old.assigned_to = auth.uid()) then
    raise exception 'The request type can only change when its Sales owner asks management to call.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.request_lead_discussion(p_lead_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_note text := left(trim(coalesce(p_note, '')), 500);
begin
  perform private.require_role(array['sales']::public.app_role[]);
  v_lead := private.lock_lead_for_work(p_lead_id);
  if v_lead.referred_by is distinct from auth.uid() or v_lead.assigned_to is distinct from auth.uid() then
    raise exception 'Only the Sales owner can ask management to call this client.' using errcode = '42501';
  end if;
  if v_lead.status in ('won', 'lost') then
    raise exception 'This client record is closed. Reopen it before requesting a management call.';
  end if;
  if v_lead.project_id is not null then
    raise exception 'This lead already has a project. Use the project conversation instead.';
  end if;
  if v_lead.request_type = 'discussion' then
    return;
  end if;

  update public.leads set request_type = 'discussion', follow_up_on = null, callback_at = null,
    follow_up_reminded_on = null, last_activity_at = now()
  where id = p_lead_id;
  perform private.add_lead_activity(p_lead_id, 'discussion_requested',
    'Sales asked management to speak with this client' || case when v_note <> '' then ': ' || v_note else '' end,
    v_lead.status, v_lead.status);
  perform private.notify_roles(array['founder', 'manager']::public.app_role[], 'Client asked to speak with management',
    v_lead.name || ' · ' || v_lead.phone, '/leads/' || p_lead_id);
  perform private.audit('lead.discussion_requested', 'lead', p_lead_id,
    jsonb_build_object('sales_owner', auth.uid()));
end;
$$;

revoke all on function public.request_lead_discussion(uuid, text) from public, anon;
grant execute on function public.request_lead_discussion(uuid, text) to authenticated;

-- A request is not a usable payment link until the provider URL has been
-- saved and is still within its validity window. This prevents Sales from
-- being told to collect payment when link creation failed or the link expired.
create or replace function private.project_payment_stage(p_project_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan smallint;
  v_total bigint;
  v_paid bigint;
begin
  select payment_plan_version into v_plan from public.projects where id = p_project_id;
  if exists (select 1 from public.payments where project_id = p_project_id and status in ('refund_pending', 'disputed')) then
    return 'under_review';
  end if;
  if exists (select 1 from public.payments where project_id = p_project_id and status = 'awaiting_approval') then
    return 'awaiting_approval';
  end if;
  if exists (
    select 1 from public.payments
    where project_id = p_project_id
      and status in ('created', 'failed', 'authorized', 'partially_paid')
      and payment_link_url is not null
      and (link_expires_at is null or link_expires_at > now())
  ) then
    return 'link_sent';
  end if;
  if exists (
    select 1 from public.payments
    where project_id = p_project_id
      and status in ('approved', 'created', 'failed', 'authorized', 'partially_paid')
      and (payment_link_url is null or (link_expires_at is not null and link_expires_at <= now()))
  ) then
    return 'link_pending';
  end if;

  v_paid := private.project_paid_total(p_project_id);
  if coalesce(v_plan, 1) = 0 then
    return case when v_paid > 0 then 'paid' else 'not_requested' end;
  end if;
  v_total := private.project_agreed_total(p_project_id);
  if v_total is null or v_total <= 0 then
    return case when v_paid > 0 then 'part_paid' else 'no_total' end;
  end if;
  if v_paid >= v_total then
    return 'fully_paid';
  end if;
  if v_paid > 0 then
    return case when v_paid >= private.project_booking_amount(p_project_id, v_total) then 'booking_paid' else 'part_paid' end;
  end if;
  return 'not_requested';
end;
$$;

revoke all on function private.project_payment_stage(uuid) from public, anon, authenticated;
grant execute on function private.project_payment_stage(uuid) to service_role;
