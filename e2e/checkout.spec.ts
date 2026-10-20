import { expect, test } from "@playwright/test";

test.describe("packages, checkout and quote links (no Supabase required)", () => {
  test("pricing, checkout and quote pages open without a login", async ({ page }) => {
    for (const path of ["/pricing", "/checkout/starter-website", `/proposal/${"a".repeat(64)}`]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page, path).not.toHaveURL(/\/login/);
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    }
  });

  test("quote links are private: never indexed, bad tokens are refused", async ({ page }) => {
    await page.goto("/proposal/not-a-real-token");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/invalid or has expired/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.goto(`/proposal/${"0".repeat(64)}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/invalid or has expired|could not open/);
  });

  test("checkout is paused and a package enquiry remains available", async ({ page }) => {
    await page.goto("/checkout/no-such-package");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Online checkout is unavailable");
    await expect(page.getByRole("link", { name: "Request a written quote" })).toHaveAttribute(
      "href",
      "/contact?service=website&package=no-such-package#form",
    );
    await expect(page.getByRole("link", { name: "See website packages" })).toHaveAttribute("href", "/pricing");
  });

  test("the site menu links to pricing", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Pricing" })).toHaveAttribute("href", "/pricing");
  });
});
