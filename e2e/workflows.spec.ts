import { expect, test, type Page } from "@playwright/test";

/**
 * Full business workflows against a real (NON-production) Supabase project.
 * Setup: apply migrations, bootstrap a founder, run `npm run seed:demo`, set
 * PAYMENTS_MODE=simulated, then set E2E_*_EMAIL and E2E_PASSWORD (the
 * DEMO_USER_PASSWORD). Skipped automatically when not configured.
 */
const env = {
  founder: process.env.E2E_FOUNDER_EMAIL,
  manager: process.env.E2E_MANAGER_EMAIL,
  sales: process.env.E2E_SALES_EMAIL,
  developer: process.env.E2E_DEVELOPER_EMAIL,
  otherDeveloper: process.env.E2E_OTHER_DEVELOPER_EMAIL,
  password: process.env.E2E_PASSWORD,
};
const configured = Object.values(env).every(Boolean);

test.describe.configure({ mode: "serial" });
test.skip(!configured, "E2E_* users are not configured — see README › Testing");

async function signIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(env.password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

const business = `E2E Gym ${Date.now()}`;
let projectUrl = "";

test("1. sales agent submits a client request", async ({ page }) => {
  await signIn(page, env.sales!);
  expect((await page.request.get("/api/templates/gym-dark-studio/download")).status()).toBe(403);
  await page.goto("/projects/new");
  await page.getByRole("radio", { name: /Gym \/ Fitness/ }).click();
  await page.getByLabel(/Business name/).fill(business);
  await page.getByLabel(/Contact person/).fill("Test Contact");
  await page.getByLabel(/Phone \/ WhatsApp number/).fill("98765 43210");
  await page.getByRole("button", { name: "Continue" }).click();
  // Design step: preview, then select the first gym design.
  await page.getByRole("button", { name: /^Preview Forge/ }).click();
  await page.getByRole("button", { name: "Mobile" }).click();
  await page.getByRole("button", { name: "Select this design" }).click();
  await expect(page.getByText("Selected design")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("7 pages selected")).toBeVisible();
  await page.getByRole("radio", { name: /Customize pages/ }).click();
  await page.getByLabel("New page name").fill("FAQ");
  await page.getByRole("button", { name: "Add page" }).click();
  await expect(page.getByText("8 pages selected")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click(); // details (deadline prefilled)
  await page.getByRole("button", { name: "Continue" }).click(); // files
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Submit to managers" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Submitted").first()).toBeVisible();
  await expect(page.getByText("FAQ")).toBeVisible();
  await expect(page.getByText("Forge — Dark Fitness Studio").first()).toBeVisible();
  projectUrl = new URL(page.url()).pathname;
});

test("2. manager reviews and assigns a developer", async ({ page }) => {
  await signIn(page, env.manager!);
  expect((await page.request.get("/api/templates/gym-dark-studio/download")).status()).toBe(403);
  await page.goto(projectUrl);
  await page.getByRole("button", { name: "Start review" }).click();
  await expect(page.getByText("Manager review").first()).toBeVisible();
  await page.getByRole("button", { name: "Approve requirements" }).click();
  await page.getByRole("button", { name: "Assign developer" }).click();
  await page.getByLabel("Developer").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(page.getByText("Assigned").first()).toBeVisible();
});

test("3. developer updates progress and shares URLs", async ({ page }) => {
  await signIn(page, env.developer!);
  expect((await page.request.get("/api/templates/gym-dark-studio/download")).status()).toBe(200);
  await page.goto(projectUrl);
  await expect(page.getByText(/agreed design reference/)).toBeVisible();
  await page.getByRole("button", { name: "Start work" }).click();
  await page.getByLabel("Preview URL").fill("https://preview.example.com");
  await page.getByLabel("Live URL").fill("https://e2e-gym.example.com");
  await page.getByRole("button", { name: "Save links" }).click();
  await expect(page.getByText("Links saved")).toBeVisible();
  await page.getByRole("button", { name: "Ready for internal review" }).click();
  await expect(page.getByText("Internal review").first()).toBeVisible();
});

test("4. manager approves and delivers; sales sees the live URL", async ({ page }) => {
  await signIn(page, env.manager!);
  await page.goto(projectUrl);
  await page.getByRole("button", { name: "Approve for delivery" }).click();
  await page.getByRole("button", { name: "Mark delivered" }).click();
  await expect(page.getByText("Delivered").first()).toBeVisible();

  await signIn(page, env.sales!);
  await page.goto(projectUrl);
  await expect(page.getByRole("link", { name: /e2e-gym\.example\.com/ }).first()).toBeVisible();
});

test("5. an unrelated developer cannot open the project", async ({ page }) => {
  await signIn(page, env.otherDeveloper!);
  expect((await page.request.get("/api/templates/gym-dark-studio/download")).status()).toBe(403);
  const res = await page.goto(projectUrl);
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("6. only the founder manages staff", async ({ page }) => {
  await signIn(page, env.manager!);
  await page.goto("/team");
  await expect(page).toHaveURL(/\/forbidden/);
  await signIn(page, env.founder!);
  await page.goto("/team");
  await expect(page.getByRole("button", { name: "Invite staff" })).toBeVisible();
  expect((await page.request.get("/api/templates/gym-dark-studio/download")).status()).toBe(200);
});

test("7 & 10. simulated payment is applied, refund needs founder approval", async ({ page }) => {
  await signIn(page, env.manager!);
  await page.goto(projectUrl);
  await page.getByRole("button", { name: "Request payment" }).click();
  await page.getByLabel("Amount (₹)").fill("1000");
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByText("Awaiting founder approval")).toBeVisible();

  await signIn(page, env.founder!);
  await page.goto("/payments?status=awaiting_approval");
  await page.getByRole("link", { name: /^PAY-/ }).first().click();
  await page.getByRole("button", { name: "Approve & create link" }).click();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.getByText("Link sent — awaiting payment").first()).toBeVisible();
  await page.getByRole("button", { name: "Simulate: customer pays" }).click();
  await expect(page.getByText("Paid", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Request refund" }).click();
  await page.getByLabel("Reason").fill("E2E refund check");
  await page.getByRole("button", { name: "Send for approval" }).click();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await page.getByRole("button", { name: "Approve & submit" }).click();
  await expect(page.getByText("Refunded").first()).toBeVisible();
});
