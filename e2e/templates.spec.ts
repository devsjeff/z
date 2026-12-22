import { expect, test } from "@playwright/test";
import { SITE_TEMPLATES } from "../src/lib/site-templates/catalog";

/** Public, customer-safe demo previews. No Supabase needed. */
test.describe("template demo previews (public)", () => {
  test("every template has a public demo page with sample labels", async ({ request }) => {
    for (const t of SITE_TEMPLATES) {
      const res = await request.get(`/demo/${t.slug}`);
      expect(res.status(), t.slug).toBe(200);
      const html = await res.text();
      expect(html, t.slug).toContain("SAMPLE DESIGN");
      expect(html, t.slug).toContain('name="robots" content="noindex, nofollow"');
    }
  });

  test("unknown templates return 404", async ({ request }) => {
    expect((await request.get("/demo/not-a-real-template")).status()).toBe(404);
  });

  test("demo pages expose only sample content and inert links", async ({ page }) => {
    await page.goto("/demo/clinic-modern");
    await expect(page.getByText(/SAMPLE DESIGN/)).toBeVisible();
    const hrefs = await page.locator("[data-template] a").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    expect(hrefs.length).toBeGreaterThan(3);
    // Links stay inside this sample: an anchor, or one of its own pages.
    expect(hrefs.every((h) => h?.startsWith("#") || h === "/demo/clinic-modern" || h?.startsWith("/demo/clinic-modern/"))).toBe(true);
    const text = await page.locator("[data-template]").innerText();
    expect(text).not.toMatch(/AOP-|PAY-|@example\.|₹\s?0\b/);
    // No staff navigation or portal chrome on the public page.
    await expect(page.getByRole("link", { name: /dashboard|projects|payment ledger/i })).toHaveCount(0);
  });

  test("every page of a sample opens, including on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const sample = SITE_TEMPLATES.find((t) => t.slug === "clinic-modern")!;
    for (const name of sample.pages.slice(1)) {
      const path = `/demo/${sample.slug}/${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.locator("h1"), path).toHaveCount(1);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
    expect((await page.goto(`/demo/${sample.slug}/no-such-page`))?.status()).toBe(404);
  });

  test("demo pages fit a budget phone screen and meet accessibility basics", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const slug of ["gym-dark-studio", "restaurant-family", "catering-wedding", "retail-kirana", "services-repair"]) {
      await page.goto(`/demo/${slug}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, slug).toBeLessThanOrEqual(0);
      await expect(page.locator("h1"), slug).toHaveCount(1);
      expect(await page.locator("html").getAttribute("lang"), slug).toBe("en");
      // Every link/button has an accessible name.
      const unnamed = await page.locator("[data-template] a, [data-template] button").evaluateAll((els) =>
        els.filter((e) => !(e.textContent?.trim() || e.getAttribute("aria-label"))).length,
      );
      expect(unnamed, slug).toBe(0);
      // Main call-to-action buttons are large enough to tap.
      const cta = page.locator("[data-template] a", { hasText: "WhatsApp" }).first();
      const box = await cta.boundingBox();
      expect(box?.height ?? 0, slug).toBeGreaterThanOrEqual(40);
    }
  });

  test("the staff gallery requires sign-in", async ({ page }) => {
    expect((await page.request.get("/api/templates/gym-dark-studio/download")).status()).toBe(401);
    await page.goto("/templates");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/templates/gym-dark-studio");
    await expect(page).toHaveURL(/\/login/);
  });
});
