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
        mode: "instant",
        is_active: true,
        // Every online order still needs founder approval before a payment link.
        checkout_preapproved: false,
      });
      expect(row.features, p.slug).toEqual(p.features);
    }
    expect(rows.map((r) => Number(r.base_price) / 100)).toEqual([4000, 5000, 9000, 16000]);
  });

  it("are visible to the public and priced by the database", async () => {
    const pkgs = await t.query<{ slug: string; starting_total: number }>("anon", "select (p ->> 'slug') as slug, (p ->> 'starting_total')::bigint as starting_total from jsonb_array_elements(public.get_public_packages()::jsonb) p");
    expect(pkgs.map((p) => [p.slug, Number(p.starting_total)])).toEqual(WEBSITE_PACKAGES.map((p) => [p.slug, p.price]));
    const [priced] = await t.query<{ result: { price: { total: number } } }>("anon", "select public.price_public_package('nextjs-seo', 0, '{}') as result");
    expect(Number(priced.result.price.total)).toBe(900000);
  });

  it("can only be changed by the founder", async () => {
    await expectDbError(t.query(manager, "update service_packages set base_price = 1 where slug = 'basic-html'"), /permission denied/);
    const [row] = await t.admin<{ id: string }>("select id from service_packages where slug = 'basic-html'");
    await expectDbError(t.rpc(manager, "save_service_package", { p_package_id: row.id, p_package: { base_price: 1 } }), /permission|founder|not allowed/i);
    expect(founder).toBeTruthy();
  });
});
