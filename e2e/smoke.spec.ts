import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";

test.describe("smoke: routing and security (no Supabase required)", () => {
  test("login page renders an accessible form", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByLabel("Work email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    // No public sign-up anywhere.
    await expect(page.getByText(/sign up|create account|register/i)).toHaveCount(0);
  });

  test("protected pages redirect signed-out visitors to login", async ({ page }) => {
    for (const path of ["/dashboard", "/projects", "/payments", "/team", "/audit"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("email links fail safely and never leave the site", async ({ request }) => {
    const location = async (path: string) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(307);
      return res.headers()["location"] ?? "";
    };
    // No token, Supabase error redirects and expired links: friendly login message, not a crash.
    expect(await location("/auth/confirm")).toMatch(/\/login\?reason=invalid$/);
    expect(await location("/auth/confirm?error=access_denied&error_code=otp_expired")).toMatch(/\/login\?reason=expired$/);
    // A link that landed on the site root is finished by /auth/confirm.
    expect(await location("/?token_hash=abc&type=recovery")).toMatch(/\/auth\/confirm\?token_hash=abc&type=recovery$/);
    // Open redirects are refused: the destination stays on this site.
    expect(await location("/auth/confirm?error=x&next=https://evil.example")).not.toContain("evil.example");
  });

  test("forgot-password page renders", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page.getByRole("heading", { name: /reset your password/i })).toBeVisible();
  });

  test("unknown pages show the not-found screen", async ({ page }) => {
    const res = await page.goto("/pay/does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("security headers are set", async ({ request }) => {
    const res = await request.get("/login");
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["x-powered-by"]).toBeUndefined();
  });

  test("webhook rejects a missing or invalid signature", async ({ request }) => {
    const body = JSON.stringify({ event: "payment_link.paid", payload: {} });
    const missing = await request.post("/api/webhooks/razorpay", { data: body, headers: { "content-type": "application/json" } });
    expect(missing.status()).toBe(400);
    const wrong = createHmac("sha256", "attacker-guess").update(body).digest("hex");
    const invalid = await request.post("/api/webhooks/razorpay", {
      data: body,
      headers: { "content-type": "application/json", "x-razorpay-signature": wrong, "x-razorpay-event-id": "evt_fake" },
    });
    expect(invalid.status()).toBe(400);
    expect(await invalid.json()).toEqual({ error: "Invalid signature" });
  });

  test("cron and asset endpoints refuse unauthenticated calls", async ({ request }) => {
    expect((await request.get("/api/cron/cleanup")).status()).toBe(401);
    expect((await request.get("/api/cron/cleanup", { headers: { authorization: "Bearer wrong-secret-wrong-secret-wrong-secret" } })).status()).toBe(401);
    expect((await request.get("/api/assets/00000000-0000-0000-0000-000000000000")).status()).toBe(401);
  });

  test("public health check reveals nothing sensitive", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.checks).toBeUndefined();
  });

  test("payment status page never claims payment from the URL alone", async ({ page }) => {
    await page.goto("/pay/status?state=forged");
    await expect(page.getByRole("heading", { name: /not recognised/i })).toBeVisible();
  });
});
