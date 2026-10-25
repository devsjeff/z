-- Do not let staff alter package totals through an unlisted discount or charge.
-- Priced pages and add-ons remain available; custom scope is represented by
-- configured package options, not an arbitrary adjustment field.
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
  if new.adjustment <> 0 then
    raise exception 'Package prices are fixed. Choose a priced add-on or update the written scope.';
  end if;

  select * into v_package from public.service_packages where id = new.package_id;
  if v_package.id is null or v_package.slug not in ('basic-html', 'website-hosting', 'nextjs-seo', 'premium-custom') then
    return new;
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
