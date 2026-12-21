import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

test("Team login opens on tap and handles pasted email, password spacing and retry without losing the email", async ({ page }) => {
  // Intercept the sign-in endpoint so this test never submits credentials to a real account.
  let requests = 0;
  await page.route("**/auth/sign-in", async (route) => {
    const body = new URLSearchParams(route.request().postData() ?? "");
    expect(body.get("email")).toBe("member@example.test");
    expect(body.get("password")).toBe("a".repeat(10));
    requests++;
    await route.fulfill({ status: 400, json: { issue: requests === 1 ? "limited" : "credentials" } });
  });
  await page.goto("/login/choose");
  await page.getByRole("link", { name: "Team login" }).tap();
  await expect(page).toHaveURL(/\/login$/);
  const submit = page.getByRole("button", { name: "Sign in" });
  await expect(submit).toBeInViewport({ ratio: 0.95 });
  const email = page.getByLabel("Email");
  const password = page.getByLabel("Password");
  await expect(email).toHaveAttribute("autocomplete", "username");
  await email.fill("\u200BMember@Example.Test\u00a0");
  await password.fill("a".repeat(10) + " ");
  await page.getByRole("button", { name: "Remove extra spaces" }).tap();
  await submit.tap();
  await expect(page.getByText(/Too many sign-in attempts/)).toBeVisible();
  await expect(email).toHaveValue("member@example.test");
  await submit.tap();
  await expect(page.getByText(/Check your email and password/)).toBeVisible();
  expect(requests).toBe(2);
});

test("Team login remains a normal form when mobile JavaScript is unavailable", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 375, height: 667 }, hasTouch: true });
  try {
    await page.goto("/login/choose");
    await page.getByRole("link", { name: "Team login" }).tap();
    await expect(page.locator('form[action="/auth/sign-in"][method="post"]')).toBeVisible();
  } finally {
    await page.close();
  }
});
