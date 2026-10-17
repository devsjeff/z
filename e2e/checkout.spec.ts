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

  test("an unknown package cannot be bought", async ({ page }) => {
    await page.goto("/checkout/no-such-package");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/not available online/);
    await expect(page.getByRole("link", { name: "See packages" })).toHaveAttribute("href", "/pricing");
  });

  test("the site menu links to pricing", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Pricing" })).toHaveAttribute("href", "/pricing");
  });
});

/**
 * Full public purchase against a NON-production Supabase project:
 * migrations applied, `npm run seed:demo` run (creates the pre-approved
 * "starter-website" package), PAYMENTS_MODE=simulated, and E2E_CHECKOUT=1.
 */
test.describe("instant purchase (needs seeded Supabase)", () => {
  test.skip(!process.env.E2E_CHECKOUT, "E2E_CHECKOUT is not set — see the comment above");

  test("customer picks a package and design, reviews the server price and is sent to payment — not marked paid", async ({ page }) => {
    await page.goto("/pricing");
    const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Starter Website" }) });
    await card.getByRole("link", { name: /buy now/i }).click();
    await expect(page).toHaveURL(/\/checkout\/starter-website/);

    await page.getByLabel("Type of business").selectOption("gym_fitness");
    await page.getByLabel("Website design").selectOption({ index: 1 });
    await page.getByRole("checkbox", { name: /Logo design/ }).check();
    await page.getByLabel("Full name").fill("E2E Checkout Customer");
    await page.getByLabel("Phone / WhatsApp number").fill(`9${String(Date.now()).slice(-9)}`);
    await page.getByRole("checkbox", { name: /may call, WhatsApp or email me/ }).check();
    await page.waitForTimeout(3500); // the order is refused if submitted instantly (bot protection)

    await page.getByRole("button", { name: /review price/i }).click();
    const total = page.getByTestId("price-total");
    // ₹9,999 + ₹3,000 logo = ₹12,999 + 18% GST (₹2,339.82) = ₹15,338.82
    await expect(total).toHaveText("₹15,338.82");

    await page.getByRole("button", { name: /confirm order/i }).click();
    await expect(page).toHaveURL(/\/proposal\/[0-9a-f]{64}$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Starter Website");
    const pay = page.getByRole("link", { name: /pay ₹15,338.82 securely/i });
    await expect(pay).toBeVisible();
    await expect(page.getByText("Payment received")).toHaveCount(0);

    const orderUrl = page.url();
    await pay.click();
    await expect(page.getByText(/Simulated — no real money/i)).toBeVisible();

    // Reaching the payment page is not a payment.
    await page.goto(orderUrl);
    await expect(page.getByRole("link", { name: /securely/i })).toBeVisible();
    await expect(page.getByText("Payment received")).toHaveCount(0);
  });
});
