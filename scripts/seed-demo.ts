/**
 * Optional DEMO data for local development and end-to-end tests.
 * - Refuses to run when NODE_ENV=production.
 * - Refuses non-local Supabase projects unless --allow-remote is given
 *   (only ever use a throwaway staging project for that).
 * - Demo staff use @example.test addresses and the password from DEMO_USER_PASSWORD.
 * - Demo businesses are prefixed with "[DEMO]". Safe to run repeatedly.
 * Requires a founder to exist first (npm run bootstrap:founder).
 */
import { createClient } from "@supabase/supabase-js";
import { adminClient, flag, isLocalSupabase, requireEnv } from "./_shared";
import { buildTemplateSnapshot, getTemplate } from "@/lib/site-templates/catalog";

const DEMO_STAFF = [
  { email: "demo.founder@example.test", name: "Demo Founder", role: "founder" },
  { email: "demo.manager@example.test", name: "Maya Manager", role: "manager" },
  { email: "demo.sales@example.test", name: "Sameer Sales", role: "sales" },
  { email: "demo.sales2@example.test", name: "Sara Sales", role: "sales" },
  { email: "demo.dev@example.test", name: "Dev Patel", role: "developer" },
  { email: "demo.dev2@example.test", name: "Divya Developer", role: "developer" },
] as const;

function designFor(id: string) {
  const t = getTemplate(id);
  if (!t) throw new Error(`Unknown template ${id}`);
  return { design_mode: "template", template_id: t.id, template_version: t.version, template_snapshot: buildTemplateSnapshot(t) };
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo data with NODE_ENV=production.");
  if (!isLocalSupabase() && !flag("allow-remote")) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not a local Supabase. Re-run with --allow-remote ONLY for a throwaway staging project.");
  }
  const password = requireEnv("DEMO_USER_PASSWORD");
  if (password.length < 12 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("DEMO_USER_PASSWORD must be at least 12 characters with letters and digits.");
  }
  const admin = adminClient();
  const { data: founder } = await admin.from("profiles").select("id").eq("role", "founder").eq("is_active", true).limit(1).maybeSingle();
  if (!founder) throw new Error("No founder exists yet. Run: npm run bootstrap:founder -- --email ... --name ...");

  const ids: Record<string, string> = {};
  for (const s of DEMO_STAFF) {
    const { data: existing } = await admin.from("profiles").select("id").eq("email", s.email).maybeSingle();
    if (existing) {
      ids[s.email] = existing.id;
      continue;
    }
    const { data, error } = await admin.auth.admin.createUser({ email: s.email, password, email_confirm: true, user_metadata: { full_name: s.name } });
    if (error || !data.user) throw new Error(`Could not create ${s.email}: ${error?.message}`);
    const { error: pErr } = await admin.rpc("create_staff_profile", {
      p_user_id: data.user.id, p_email: s.email, p_full_name: s.name, p_role: s.role, p_created_by: founder.id,
      // Placeholder demo contact details (not a real number), required for non-founder accounts.
      p_phone: `+91 00000 ${String(DEMO_STAFF.indexOf(s) + 1).padStart(5, "0")}`,
      p_city: DEMO_STAFF.indexOf(s) % 2 ? "Pune" : "Indore",
      p_district: DEMO_STAFF.indexOf(s) % 2 ? "Pune" : "Indore",
    });
    if (pErr) throw new Error(`Profile for ${s.email}: ${pErr.message}`);
    ids[s.email] = data.user.id;
    console.log(`✔ ${s.role.padEnd(9)} ${s.email}`);
  }

  // Create demo projects through the real RPCs, signed in as the demo users.
  const signIn = async (email: string) => {
    const client = createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
      auth: { persistSession: false },
    });
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error(`Sign-in as ${email} failed: ${error.message}`);
    return client;
  };
  const sales = await signIn("demo.sales@example.test");
  const manager = await signIn("demo.manager@example.test");
  const dev = await signIn("demo.dev@example.test");

  // Demo packages, saved by the demo founder through the founder-only RPC.
  // "starter-website" is pre-approved for online checkout (used by e2e/checkout.spec.ts).
  const founderClient = await signIn("demo.founder@example.test");
  const demoPackages = [
    {
      slug: "starter-website", name: "Starter Website", mode: "instant", base_price: 999_900, included_pages: 5, max_extra_pages: 5, extra_page_price: 150_000,
      description: "A fast, mobile-friendly website to get your business online.", features: ["Mobile friendly", "WhatsApp & call buttons", "Contact form", "Google Maps"],
      addons: [{ code: "logo", name: "Logo design", price: 300_000 }, { code: "seo-setup", name: "Google SEO setup", price: 400_000 }],
      gst_mode: "exclusive", gst_rate_bp: 1800, delivery_days: 10, checkout_preapproved: true, sort_order: 1,
      terms: "Work starts after payment. Two rounds of changes are included.",
    },
    {
      slug: "business-website", name: "Business Website", mode: "instant", base_price: 2_499_900, included_pages: 10, max_extra_pages: 10, extra_page_price: 120_000,
      description: "More pages, a gallery and a blog for growing businesses.", features: ["Everything in Starter", "Photo gallery", "Blog", "Basic SEO"],
      addons: [{ code: "booking", name: "Online booking form", price: 500_000 }],
      gst_mode: "exclusive", gst_rate_bp: 1800, delivery_days: 21, checkout_preapproved: false, sort_order: 2, terms: "",
    },
    {
      slug: "custom-web-app", name: "Custom Web App", mode: "quote", base_price: 9_999_900, included_pages: 15, max_extra_pages: 0, extra_page_price: 0,
      description: "Online stores, portals and custom software — priced for your needs.", features: ["Requirement workshop", "Admin panel", "Payment integration"],
      addons: [], gst_mode: "exclusive", gst_rate_bp: 1800, delivery_days: 45, checkout_preapproved: false, sort_order: 3, terms: "",
    },
  ];
  for (const pkg of demoPackages) {
    const { data: existing } = await admin.from("service_packages").select("id").eq("slug", pkg.slug).maybeSingle();
    if (existing) continue;
    const { error } = await founderClient.rpc("save_service_package", { p_package_id: null, p_package: { ...pkg, is_active: true } });
    if (error) throw new Error(`Package ${pkg.slug}: ${error.message}`);
    console.log(`✔ package  ${pkg.name} (${pkg.mode})`);
  }

  const { count } = await admin.from("clients").select("id", { count: "exact", head: true }).like("business_name", "[DEMO]%");
  if ((count ?? 0) > 0) {
    console.log("Demo projects already exist — skipping.");
    return;
  }
  const deadline = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const demos = [
    { business: "[DEMO] Iron Temple Gym", category: "gym_fitness", pages: ["Home", "About", "Services / Classes", "Trainers", "Membership / Pricing", "Gallery", "Contact"], stage: "in_progress", template: "gym-dark-studio" },
    { business: "[DEMO] CarePlus Clinic", category: "hospital_clinic", pages: ["Home", "About", "Departments / Services", "Doctors", "Appointments", "Contact"], stage: "submitted", template: "clinic-modern" },
    { business: "[DEMO] Spice Route Restaurant", category: "restaurant", pages: ["Home", "About", "Menu", "Gallery", "Contact"], stage: "draft", template: "restaurant-family" },
  ] as const;

  for (const d of demos) {
    const { data: id, error } = await sales.rpc("save_project_draft", {
      p_project_id: null,
      p_client: { contact_name: "Demo Contact", phone: "+91 90000 00000", email: "", business_name: d.business, category: d.category, city: "Pune", reference_url: "" },
      p_project: { deadline: deadline(21), priority: "normal", package_name: "Standard", budget_estimate: 2500000, reference_urls: [], requirements: "Demo project created by seed script.", page_mode: "default", confirmed: true, ...designFor(d.template) },
      p_pages: d.pages.map((name) => ({ name, is_default: true })),
    });
    if (error) throw new Error(`${d.business}: ${error.message}`);
    if (d.stage !== "draft") await sales.rpc("submit_project", { p_project_id: id });
    if (d.stage === "in_progress") {
      await manager.rpc("assign_project", { p_project_id: id, p_developer_id: ids["demo.dev@example.test"], p_note: "Demo assignment" });
      await dev.rpc("transition_project", { p_project_id: id, p_to: "in_progress", p_note: null });
      await dev.rpc("set_project_links", { p_project_id: id, p_preview_url: "https://preview.example.com", p_live_url: null });
    }
    console.log(`✔ project  ${d.business} (${d.stage})`);
  }
  console.log("\nDemo data ready. Sign in with any demo.*@example.test address and DEMO_USER_PASSWORD.");
}

main().catch((err) => {
  console.error("✖", err instanceof Error ? err.message : err);
  process.exit(1);
});
