import { expect, test } from "@playwright/test";

test.describe("public ZEP website (no Supabase required)", () => {
  test("home page shows services, designs, FAQ and the quote form", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("your business");
    await expect(page.getByRole("heading", { name: "Everything you need to grow digitally" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Tell us about your business" })).toBeVisible();
    await expect(page.getByLabel("Full name")).toBeVisible();
    await expect(page.getByLabel("Phone / WhatsApp number")).toBeVisible();
    // Commission and discount are internal and never appear publicly.
    await expect(page.getByText(/commission|discount/i)).toHaveCount(0);
  });

  test("quote form presets come from links and validation errors are shown", async ({ page }) => {
    await page.goto("/?service=ecommerce&design=cafe-casual#quote");
    // Unsupported service parameters cannot restore a removed public offer.
    await expect(page.getByLabel("Service required")).toHaveValue("website");
    await expect(page.getByLabel(/Design you liked/)).toHaveValue("cafe-casual");
    await page.waitForTimeout(2600); // the form ignores instant (bot) submissions
    await page.getByRole("button", { name: /get my free quote/i }).click();
    await expect(page.getByText("Please check the highlighted fields.")).toBeVisible();
    await expect(page.getByText("Please enter your name.")).toBeVisible();
  });

  test("a referral link is stored signed, first link wins, and nothing is shown", async ({ page, context }) => {
    await page.goto("/?ref=ABCD2345");
    const first = (await context.cookies()).find((c) => c.name === "zep_ref");
    // The code may be rejected by the database (unknown agent) — but it is never stored as plain, editable text.
    if (first) {
      expect(first.value).toMatch(/^ABCD2345\.\d+\.[A-Za-z0-9_-]+$/);
      expect(first.httpOnly).toBe(true);
      await page.goto("/?ref=WXYZ6789");
      const after = (await context.cookies()).find((c) => c.name === "zep_ref");
      expect(after?.value).toBe(first.value); // a second agent link never replaces the first
    }
    await expect(page.getByText(/ABCD2345|WXYZ6789|referral|commission/i)).toHaveCount(0);
  });

  test("designs gallery filters by category and links to live demos", async ({ page }) => {
    await page.goto("/designs?category=real_estate");
    await expect(page.getByRole("heading", { name: "Find a design you love" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /Skyline Estates/ })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /Frames & Vows/ })).toHaveCount(0);
    const card = page.getByRole("article").filter({ has: page.getByRole("heading", { level: 2, name: /Skyline Estates/ }) });
    await card.getByText("Share design", { exact: true }).click();
    const share = card.getByRole("link", { name: "WhatsApp", exact: true });
    await expect(share).toHaveAttribute("href", /^https:\/\/wa\.me\//);
    const message = new URL((await share.getAttribute("href"))!).searchParams.get("text");
    expect(message).toMatch(/https?:\/\/[^/\s]+\/demo\/realestate-premium$/);
    const res = await page.request.get("/demo/realestate-premium");
    expect(res.status()).toBe(200);
  });

  test("support centre is public", async ({ page }) => {
    await page.goto("/support-centre");
    await expect(page.getByRole("heading", { name: "We are here to help" })).toBeVisible();
    await expect(page.getByRole("link", { name: /raise a support request/i })).toHaveAttribute("href", /\/login/);
  });

  test("careers page explains both roles in English and Hindi and collects an application", async ({ page }) => {
    await page.goto("/careers");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Help local businesses go online");
    await expect(page.getByRole("heading", { name: "Web Developer" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sales Executive" }).first()).toBeVisible();
    await expect(page.getByText("Commission-based").first()).toBeVisible();
    await expect(page.getByText("Fixed payment per website").first()).toBeVisible();
    await expect(page.getByText(/not a fixed monthly salary/i).first()).toBeVisible();
    await expect(page.getByText(/React/).first()).toBeVisible();
    await expect(page.getByLabel("Full name")).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByLabel("Mobile / WhatsApp number")).toBeVisible();
    await expect(page.getByRole("button", { name: /send application/i })).toBeVisible();

    await page.getByRole("link", { name: "हिंदी" }).click();
    await expect(page).toHaveURL(/lang=hi/);
    await expect(page.getByRole("heading", { name: "आगे क्या होगा?" })).toBeVisible();
    await expect(page.getByRole("button", { name: /अर्ज़ी भेजें/ })).toBeVisible();
  });

  test("every public page opens without a login", async ({ page }) => {
    for (const path of ["/about", "/services", "/work", "/contact", "/careers", "/how-we-work", "/how-we-work/hi", "/privacy", "/terms", "/refund-policy", "/services-overview"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page, path).not.toHaveURL(/\/login/);
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    }
  });

  test("searching and filtering designs does not reload the page", async ({ page }) => {
    await page.goto("/designs");
    await page.evaluate(() => ((window as unknown as { __marker: string }).__marker = "alive"));
    await page.getByRole("searchbox", { name: "Search designs" }).fill("dark");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/\/designs\?q=dark/);
    await page.getByRole("link", { name: /Restaurant/ }).first().click();
    await expect(page).toHaveURL(/category=restaurant/);
    // A full page load would have wiped the marker.
    expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe("alive");
  });
});

