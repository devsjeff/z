-- ZEP: the four standard website packages (source of truth for their public
-- wording: src/lib/domain/website-packages.ts; tests/db/standard-packages.test.ts
-- checks both agree).
--
-- * Seeded as system defaults: price_approved_by / created_by / updated_by are
--   NULL because no founder exists yet when migrations run on a new install.
--   Any later founder edit (Settings → Packages) records the founder as usual.
-- * mode = 'instant': customers can place an order online. checkout_preapproved
--   stays FALSE, so every online order still creates a payment request that
--   the founder must approve before a payment link exists.
-- * GST: 'none' with conditional wording until the business confirms its GST
--   treatment; change it in Settings → Packages.
-- * ON CONFLICT DO NOTHING: re-running never overwrites a founder's edits.

alter table public.service_packages alter column price_approved_by drop not null;
alter table public.service_packages alter column created_by drop not null;
alter table public.service_packages alter column updated_by drop not null;

insert into public.service_packages (
  slug, name, description, mode, base_price, included_pages, features, addons,
  extra_page_price, max_extra_pages, gst_mode, gst_rate_bp, delivery_days, terms,
  is_active, checkout_preapproved, sort_order)
values
  ('basic-html', 'Basic HTML Website',
   'A simple, fast, mobile-friendly website for your business.',
   'instant', 400000, 5,
   array['Mobile-friendly design', 'Your business details, services and photos', 'Call and WhatsApp buttons', 'Google Maps location', 'Simple enquiry/contact section'],
   '[]'::jsonb, 0, 0, 'none', 0, 7,
   'Hosting and domain are not included. Delivery time starts when we receive your content. Any GST or tax is shown in your order summary and invoice.',
   true, false, 10),
  ('website-hosting', 'Website with Hosting',
   'Everything in Basic, plus we host the website for you.',
   'instant', 500000, 5,
   array['Everything in Basic HTML Website', 'Hosting set up and managed by ZEP', 'Free HTTPS (secure padlock)', 'Website published on your domain'],
   '[]'::jsonb, 0, 0, 'none', 0, 7,
   'Hosting period and renewal charges are confirmed in your order. Domain name is charged at cost. Any GST or tax is shown in your order summary and invoice.',
   true, false, 20),
  ('nextjs-seo', 'Next.js SEO Website',
   'A polished, fast website built with Next.js and a strong SEO foundation.',
   'instant', 900000, 8,
   array['Modern Next.js website', 'Google-friendly SEO setup (titles, sitemap, robots)', 'Fast loading on mobile networks', 'Social sharing previews (WhatsApp, Facebook)', 'Enquiry form, WhatsApp and Maps'],
   '[]'::jsonb, 0, 0, 'none', 0, 14,
   'SEO setup does not guarantee a particular Google ranking. Delivery time starts when we receive your content. Any GST or tax is shown in your order summary and invoice.',
   true, false, 30),
  ('premium-custom', 'Premium Custom Website',
   'A fully custom design made only for your brand — up to 10 pages.',
   'instant', 1600000, 10,
   array['Unique design made for your brand', 'Up to 10 pages', 'Everything in Next.js SEO Website', 'Custom sections and animations', 'Priority support during the build'],
   '[]'::jsonb, 0, 0, 'none', 0, 21,
   'E-commerce, booking systems, customer logins, third-party subscriptions and complex integrations are quoted separately. Any GST or tax is shown in your order summary and invoice.',
   true, false, 40)
on conflict (slug) do nothing;
