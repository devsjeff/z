import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, type TestDb } from "./harness";
import { WEBSITE_PACKAGES } from "@/lib/domain/website-packages";

let t: TestDb;
let founder: string, manager: string;

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
});

describe("standard website packages", () => {
  it("are seeded with exactly the prices and pages defined in website-packages.ts", async () => {
    const rows = await t.admin<{ slug: string; name: string; base_price: string; included_pages: number; delivery_days: number; mode: string; is_active: boolean; checkout_preapproved: boolean; features: string[] }>(
      "select slug, name, base_price::text, included_pages, delivery_days, mode, is_active, checkout_preapproved, features from service_packages order by sort_order",
    );
    expect(rows.map((r) => r.slug)).toEqual(WEBSITE_PACKAGES.map((p) => p.slug));
    for (const p of WEBSITE_PACKAGES) {
      const row = rows.find((r) => r.slug === p.slug)!;
      expect(row, p.slug).toMatchObject({
        name: p.name,
        base_price: String(p.price),
        included_pages: p.includedPages,
        delivery_days: p.deliveryDays,
        mode: p.mode ?? "instant",
        is_active: true,
        // Approved fixed instant packages allow direct booking; quote-only is not pre-approved.
        checkout_preapproved: p.mode !== "quote",
      });
      expect(row.features, p.slug).toEqual(p.features);
    }
    expect(rows.map((r) => Number(r.base_price) / 100)).toEqual(WEBSITE_PACKAGES.map((p) => p.price / 100));
  });

  it("are visible to the public and priced by the database", async () => {
    const pkgs = await t.query<{ slug: string; starting_total: number }>("anon", "select (p ->> 'slug') as slug, (p ->> 'starting_total')::bigint as starting_total from jsonb_array_elements(public.get_public_packages()::jsonb) p");
    expect(pkgs.map((p) => [p.slug, Number(p.starting_total)])).toEqual(WEBSITE_PACKAGES.map((p) => [p.slug, p.price]));
    const [priced] = await t.query<{ result: { price: { total: number } } }>("anon", "select public.price_public_package('nextjs-seo', 0, '{}') as result");
    expect(Number(priced.result.price.total)).toBe(900000);
    const [fullStack] = await t.query<{ result: { price: { total: number } } }>(
      "anon",
      "select public.price_public_package('fullstack-backend', 0, '{}') as result",
    );
    expect(Number(fullStack.result.price.total)).toBe(1000000);
  });

  it("can only be changed by the founder", async () => {
    await expectDbError(t.query(manager, "update service_packages set base_price = 1 where slug = 'basic-html'"), /permission denied/);
    const [row] = await t.admin<{ id: string }>("select id from service_packages where slug = 'basic-html'");
    await expectDbError(t.rpc(manager, "save_service_package", { p_package_id: row.id, p_package: { base_price: 1 } }), /permission|founder|not allowed/i);
    expect(founder).toBeTruthy();
  });

  it("takes a Premium Custom order with a custom design and enables the approved booking link", async () => {
    const order = await t.rpc<{ project_id: string; payment_id: string; payment_status: string; total: number }>("service", "create_instant_order", {
      p_package_slug: "premium-custom",
      p_extra_pages: 0,
      p_addons: "{}",
      p_expected_total: 1600000,
      p_customer: { name: "Meera Shah", phone: "+91 98111 22334", email: "meera@example.com", business_name: "Meera Interiors", category: "interior_design", city: "Pune", message: "" },
      p_template: {},
      p_referral_code: null,
      p_ip_hash: null,
    });
    expect(order).toMatchObject({ payment_status: "approved" });
    expect(Number(order.total)).toBe(1600000);
    const [project] = await t.admin<{ design_mode: string; template_id: string | null; status: string }>("select design_mode, template_id, status from projects where id = $1", [order.project_id]);
    expect(project).toMatchObject({ design_mode: "custom", template_id: null, status: "submitted" });
    const [payment] = await t.admin<{ status: string; amount_paid: string }>("select status, amount_paid::text from payments where id = $1", [order.payment_id]);
    // Ordering never marks anything paid.
    expect(payment).toEqual({ status: "approved", amount_paid: "0" });
  });
});
