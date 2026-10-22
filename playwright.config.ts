import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL || "http://localhost:3000";

/**
 * - e2e/smoke.spec.ts runs anywhere (no Supabase needed): routing, auth
 *   redirects, webhook signature rejection, security headers.
 * - e2e/workflows.spec.ts needs a NON-production Supabase project with demo
 *   users (npm run seed:demo) and the E2E_* variables; otherwise it is skipped.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : {
        command: process.env.CI ? "npm run start" : "npm run dev",
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: {
          RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || "e2e_webhook_secret_not_real",
          CRON_SECRET: process.env.CRON_SECRET || "e2e_cron_secret_not_real_0123456789abcdef",
          REFERRAL_SIGNING_SECRET: process.env.REFERRAL_SIGNING_SECRET || "e2e_referral_secret_not_real_0123456789",
        },
      },
});
