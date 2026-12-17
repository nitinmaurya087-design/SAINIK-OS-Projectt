import { expect, test } from "@playwright/test";

const API_URL = process.env.PW_API_URL || "http://127.0.0.1:8000";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
] as const;

const COMMANDER_ROUTES = [
  { path: "/dashboard", pattern: /dashboard|readiness|fleet/i },
  { path: "/assets", pattern: /asset|fleet/i },
  { path: "/faults", pattern: /fault|diagnostic/i },
  { path: "/maintenance", pattern: /maintenance/i },
  { path: "/inventory", pattern: /inventory|spare/i },
  { path: "/map", pattern: /forceview|map|gis/i },
  { path: "/field", pattern: /field|report/i },
  { path: "/reports", pattern: /reports|export/i },
  { path: "/security", pattern: /security|audit/i },
  { path: "/assistant", pattern: /assistant|manual|intelligence/i },
  { path: "/planner", pattern: /planner|readiness/i },
];

test.describe("SAINIK OS Full Responsive & Offline QA Suite", () => {
  for (const vp of VIEWPORTS) {
    test(`unauthorized access, login/logout, and all routes at ${vp.name} (${vp.width}x${vp.height})`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();

      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const failedRequests: string[] = [];

      page.on("console", (msg) => {
        if (msg.type() === "error") {
          consoleErrors.push(msg.text());
        }
      });
      page.on("pageerror", (err) => {
        pageErrors.push(err.message);
      });
      page.on("response", (res) => {
        if (res.status() >= 500) {
          failedRequests.push(`${res.status()} ${res.url()}`);
        }
      });

      // 1. Unauthorized route access redirects to /login
      await page.goto("/dashboard");
      await expect(page).toHaveURL(/\/login$/);
      // Wait for initial Service Worker activation/reload if first load in fresh context
      await page.evaluate(async () => {
        if ("serviceWorker" in navigator) {
          await navigator.serviceWorker.ready;
        }
      });
      await page.waitForTimeout(400);
      await expect(page.getByLabel(/username or email/i)).toBeVisible();

      // 2. Form validation / invalid login error state
      await page.getByLabel(/username or email/i).fill("commander");
      await page.getByLabel(/password/i).fill("WrongPass@999");
      await page.getByRole("button", { name: /sign in to command/i }).click();
      await expect(page.getByRole("alert")).toContainText(/invalid username or password/i);
      // Clear the expected 401 console message from the intentional invalid-login test
      consoleErrors.length = 0;

      // 3. Valid Commander login
      await page.getByLabel(/password/i).fill("Commander@123");
      await page.getByRole("button", { name: /sign in to command/i }).click();
      await expect(page).toHaveURL(/\/dashboard$/);

      // 4. Visit every protected route, verify render & no horizontal overflow
      for (const route of COMMANDER_ROUTES) {
        await page.goto(route.path);
        await expect(page.locator("h1, h2").first()).toBeVisible({ timeout: 15000 });
        const bodyText = await page.locator("body").innerText();
        expect(bodyText).toMatch(route.pattern);

        const overflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
        });
        expect(overflow, `Horizontal overflow on ${route.path} at ${vp.name}`).toBe(false);
      }

      // 5. Public contact form validation check
      await page.goto("/contact");
      await page.getByRole("button", { name: /submit/i }).click();
      await expect(page.getByText(/resolve the highlighted fields/i)).toBeVisible();

      // 6. Logout flow (open responsive menu on tablet/mobile)
      await page.goto("/dashboard");
      if (vp.width < 1024) {
        const menuBtn = page.getByRole("button", { name: /open menu/i });
        await expect(menuBtn).toBeVisible();
        await menuBtn.click();
      }
      const signOutBtn = page.getByRole("button", { name: /sign out|logout/i }).first();
      await expect(signOutBtn).toBeVisible();
      await signOutBtn.click();
      await expect(page).toHaveURL(/\/login$/);

      expect(pageErrors, `Page errors on ${vp.name}: ${pageErrors.join("; ")}`).toHaveLength(0);
      expect(failedRequests, `5xx responses on ${vp.name}: ${failedRequests.join("; ")}`).toHaveLength(0);
      expect(consoleErrors, `Console errors on ${vp.name}: ${consoleErrors.join("; ")}`).toHaveLength(0);

      await context.close();
    });
  }

  test("offline fault creation, reload persistence, reconnect sync, and duplicate prevention", async ({
    browser,
  }) => {
    const runTag = `QA-OFF-${Date.now().toString().slice(-6)}`;
    const faultTitle = `${runTag} Gearbox Overheat`;

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    await page.goto("/login");
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await page.waitForTimeout(400);
    await page.getByLabel(/username or email/i).fill("technician");
    await page.getByLabel(/password/i).fill("Tech@123");
    await page.getByRole("button", { name: /sign in to command/i }).click();
    await expect(page).toHaveURL(/\/field$/);
    await expect(page.locator("#field-asset option").first()).toBeAttached();

    // Ensure service worker controls page before going offline
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await page.reload();
    await expect(page.locator("#field-asset option").first()).toBeAttached();

    // Go offline and create fault
    await context.setOffline(true);
    await expect(page.getByText("OFFLINE", { exact: true })).toBeVisible();

    await page.getByLabel(/fault title/i).fill(faultTitle);
    await page
      .getByLabel(/diagnostic description/i)
      .fill("Offline E2E test verifying persistence and reconnect sync.");
    await page.getByRole("button", { name: /save fault report offline/i }).click();
    await expect(page.getByText("Pending: 1")).toBeVisible();

    // Reload while offline -> report must persist in IndexedDB
    await page.reload();
    await expect(page.getByText("OFFLINE", { exact: true })).toBeVisible();
    await expect(page.getByText("Pending: 1")).toBeVisible();
    await expect(page.getByText(faultTitle, { exact: true })).toBeVisible();

    // Reconnect -> automatic sync
    await context.setOffline(false);
    await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
    await expect(page.getByText("Pending: 0")).toBeVisible({ timeout: 20000 });
    await expect(page.getByText("SYNCED").first()).toBeVisible();

    // Verify exactly 1 record on server & clean up
    const loginResp = await page.request.post(`${API_URL}/auth/login`, {
      data: { username: "commander", password: "Commander@123" },
    });
    const { access_token } = await loginResp.json();
    const faultsResp = await page.request.get(
      `${API_URL}/faults?search=${encodeURIComponent(runTag)}`,
      { headers: { Authorization: `Bearer ${access_token}` } }
    );
    const serverFaults = await faultsResp.json();
    expect(serverFaults).toHaveLength(1);

    await page.request.patch(`${API_URL}/faults/${serverFaults[0].id}`, {
      headers: { Authorization: `Bearer ${access_token}` },
      data: { status: "resolved" },
    });

    await context.close();
  });
});
