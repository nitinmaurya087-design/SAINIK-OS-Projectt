import { expect, test } from "@playwright/test";

test.describe("SAINIK OS Login, RBAC & Intelligence Steps 6-10 E2E", () => {
  test("invalid and valid login, reload persistence, RBAC, and Steps 6-10 across viewports", async ({
    page,
  }) => {
    // 1. Invalid login returns proper 401 message (not Network Error)
    await page.goto("/login");
    await page.getByLabel(/username or email/i).fill("commander");
    await page.getByLabel(/password/i).fill("WrongPass@123");
    await page.getByRole("button", { name: /sign in to command/i }).click();
    await expect(page.getByRole("alert")).toContainText(/invalid username or password/i);

    // 2. Valid Commander login & reload persistence
    await page.getByLabel(/password/i).fill("Commander@123");
    await page.getByRole("button", { name: /sign in to command/i }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.reload();
    await expect(page).toHaveURL(/\/$/);

    // 3. Step 6 & Step 9: AI Assistant (supported + fallback) & What-If Simulator
    await page.goto("/assistant");
    await page.getByLabel(/maintenance question/i).fill("Engine garam hona coolant overheat");
    await page.getByRole("button", { name: /^ask$/i }).click();
    await expect(page.getByText(/verified manual guidance/i)).toBeVisible();
    await expect(page.getByText("vajra_apc_manual.md", { exact: true })).toBeVisible();

    await page.getByLabel(/maintenance question/i).fill("quantum teleportation rocket xyz");
    await page.getByRole("button", { name: /^ask$/i }).click();
    await expect(page.getByText(/unsupported query fallback/i)).toBeVisible();

    // What-if simulation (select first checkbox & simulate)
    const firstBox = page.locator('input[type="checkbox"]').first();
    await firstBox.check();
    await page.getByRole("button", { name: /simulate \(1 unavailable\)/i }).click();
    await expect(page.getByText(/^before$/i)).toBeVisible();
    await expect(page.getByText(/^after$/i)).toBeVisible();

    // 4. Step 8 & Step 10: Security Dashboard & Anomaly Scan
    await page.goto("/security");
    await expect(page.getByText(/VERIFIED/i)).toBeVisible();
    await expect(page.getByText(/recent login events/i)).toBeVisible();
    await page.getByRole("button", { name: /run & audit anomaly scan/i }).click();
    await expect(page.getByText(/anomaly scan recorded/i)).toBeVisible();

    // 5. Responsive checks: Desktop, Tablet, Mobile
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await expect(page.locator("h1")).toBeVisible();
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // 6. Technician RBAC check
    await page.getByRole("button", { name: /sign out|logout/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel(/username or email/i).fill("technician");
    await page.getByLabel(/password/i).fill("Tech@123");
    await page.getByRole("button", { name: /sign in to command/i }).click();
    await expect(page).toHaveURL(/\/field$/);

    await page.goto("/security");
    await expect(page.getByText(/commander authorization required/i)).toBeVisible();
    await page.goto("/planner");
    await expect(page.getByText(/commander authorization required/i)).toBeVisible();
  });
});
