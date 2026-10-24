-- Show manager/founder the contact details on the inactivity screen without
-- widening profile-table access for other roles.
create or replace function public.get_team_activity_with_email()
returns table (
  id uuid, full_name text, email text, role text, phone text, city text, district text,
  last_seen_at timestamptz, last_action_at timestamptz,
  idle_days integer, calls_today integer, open_tasks integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['manager', 'founder']::public.app_role[]);
  return query
  with people as (
    select p.* from public.profiles p
    where p.is_active and p.role::text in ('founder', 'manager', 'sales', 'developer')
      and (private.current_app_role()::text = 'founder' or p.role::text <> 'founder')
  ), acts as (
    select pe.id,
      (select s.last_seen_at from public.staff_presence s where s.user_id = pe.id) as seen,
      greatest(
        (select max(a.created_at) from public.audit_logs a where a.actor_id = pe.id),
        (select max(la.created_at) from public.lead_activities la where la.actor_id = pe.id),
        (select max(pu.created_at) from public.project_updates pu where pu.author_id = pe.id)
      ) as acted
    from people pe
  )
  select pe.id, pe.full_name, pe.email, pe.role::text, pe.phone, pe.city, pe.district, a.seen, a.acted,
    floor(extract(epoch from now() - coalesce(greatest(a.seen, a.acted), pe.created_at)) / 86400)::int,
    (select count(*)::int from public.lead_activities la
      where la.actor_id = pe.id and la.kind = 'call'
        and la.created_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')),
    (select count(*)::int from public.tasks t
      where t.status = 'open' and private.task_targets(t.audience, t.assignee_id, pe.id, pe.role::text)
        and not exists (select 1 from public.task_completions c where c.task_id = t.id and c.user_id = pe.id))
  from people pe join acts a on a.id = pe.id
  order by 10 desc, pe.full_name;
end;
$$;
revoke all on function public.get_team_activity_with_email() from public, anon;
grant execute on function public.get_team_activity_with_email() to authenticated;

-- The standard package prices are already approved and stored in the database.
-- Enable direct booking links only while each configured price still matches
-- the published fixed amount; custom/quote-only prices remain founder-reviewed.
update public.service_packages p
set checkout_preapproved = true,
    price_version = p.price_version + case when p.checkout_preapproved then 0 else 1 end,
    price_approved_by = coalesce(p.price_approved_by, (
      select f.id from public.profiles f where f.role::text = 'founder' and f.is_active
      order by f.created_at, f.id limit 1
    )),
    price_approved_at = coalesce(p.price_approved_at, now())
where p.mode = 'instant'
  and p.is_active
  and (p.slug, p.base_price) in (
    ('basic-html', 400000),
    ('website-hosting', 500000),
    ('nextjs-seo', 900000),
    ('premium-custom', 1600000)
  );

-- Staff cannot discount or raise a standard package by typing a settlement
-- amount into a quote. Optional pages/add-ons still use their stored prices.
create or replace function private.enforce_fixed_standard_quote_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_package public.service_packages;
  v_expected jsonb;
begin
  select * into v_package from public.service_packages where id = new.package_id;
  if v_package.id is null or v_package.slug not in ('basic-html', 'website-hosting', 'nextjs-seo', 'premium-custom') then
    return new;
  end if;
  if new.adjustment <> 0 then
    raise exception 'Standard website package prices are fixed. Choose a priced add-on or request a custom scope.';
  end if;
  v_expected := private.price_package(v_package, new.extra_pages, new.addon_codes, 0);
  if new.package_price_version <> v_package.price_version
     or new.currency is distinct from (v_expected ->> 'currency')
     or new.lines is distinct from (v_expected -> 'lines')
     or new.subtotal is distinct from (v_expected ->> 'subtotal')::bigint
     or new.gst_mode is distinct from (v_expected ->> 'gst_mode')
     or new.gst_rate_bp is distinct from (v_expected ->> 'gst_rate_bp')::integer
     or new.taxable_amount is distinct from (v_expected ->> 'taxable_amount')::bigint
     or new.tax_amount is distinct from (v_expected ->> 'tax_amount')::bigint
     or new.total is distinct from (v_expected ->> 'total')::bigint then
    raise exception 'The package price changed. Refresh the quote and use the current server-calculated price.';
  end if;
  return new;
end;
$$;
drop trigger if exists quote_versions_fixed_package_price on public.quote_versions;
create trigger quote_versions_fixed_package_price
  before insert on public.quote_versions
  for each row execute function private.enforce_fixed_standard_quote_price();
