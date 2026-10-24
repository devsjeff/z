-- Keep the Full-Stack Website package after the Next.js package and before Premium.
-- Only update the seeded default position; preserve any custom position.
update public.service_packages
set sort_order = 35
where slug = 'fullstack-backend'
  and sort_order = 50;
