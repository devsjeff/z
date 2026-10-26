-- An order starts as an unpriced draft while its customer and design brief are
-- being completed. Enforce the fixed package as soon as a design is selected.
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

  -- NULL means the project is still an ordinary draft. SQL's `NOT IN` returns
  -- NULL for a NULL value, so checking it alone would fall through and reject
  -- this draft as though it had an invalid template id.
  if new.design_mode is null then
    return new;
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
