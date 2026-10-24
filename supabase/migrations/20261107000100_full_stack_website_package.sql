-- Add the user-requested full-stack website option as a quote-only package.
-- The written quote confirms actual backend requirements and timeline before work starts.
insert into public.service_packages (
  slug, name, description, mode, base_price, included_pages, features, addons,
  extra_page_price, max_extra_pages, gst_mode, gst_rate_bp, delivery_days, terms,
  is_active, checkout_preapproved, sort_order
)
values (
  'fullstack-backend',
  'Full-Stack Website',
  'A Next.js website with a scoped database-backed feature using Supabase or Firebase.',
  'quote',
  1000000,
  8,
  array[
    'Everything in Next.js SEO Website',
    'Supabase or Firebase backend connection',
    'One agreed database-backed workflow, such as saving enquiries',
    'Backend scope and access requirements confirmed before work begins'
  ],
  '[]'::jsonb,
  0,
  0,
  'none',
  0,
  21,
  'Starting price ₹10,000. Backend workflow, timeline, provider fees and any applicable tax are confirmed in a written quote. Complex dashboards, payment processing and features outside the written scope are not included.',
  true,
  false,
  50
)
on conflict (slug) do nothing;
