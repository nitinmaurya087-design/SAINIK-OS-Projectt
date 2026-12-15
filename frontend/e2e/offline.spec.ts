import { expect, test } from "@playwright/test";

const API_URL = process.env.PW_API_URL || "http://127.0.0.1:8000";
const ARTIFACT_DIR =
  process.env.PW_SCREENSHOT_DIR ||
  "/Users/nitinmaurya/.gemini/antigravity/brain/b425e547-e716-4620-add2-95366cbe9596";

test.describe("SAINIK OS Real-Browser Offline-First Verification", () => {
  test("offline submission of 3 faults, offline reload persistence, auto-sync, and commander verification", async ({
    browser,
  }) => {
    const runTag = `PW-${Date.now().toString().slice(-6)}`;
    const faultTitles = [
      `${runTag} Coolant Pressure Drop`,
      `${runTag} Alternator Belt Slip`,
      `${runTag} Steering Servo Lag`,
    ];

    const techContext = await browser.newContext();
    const page = await techContext.newPage();

    // 1. Login as technician while online
    await page.goto("/login");
    await page.getByLabel(/username or email/i).fill("technician");
    await page.getByLabel(/password/i).fill("Tech@123");
    await page.getByRole("button", { name: /sign in to command/i }).click();

    await expect(page).toHaveURL(/\/field$/);
    await expect(page.getByText("ONLINE")).toBeVisible();
    await expect(page.locator("#field-asset option").first()).toBeAttached();

    // Ensure Service Worker is active and controlling the page before going offline
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    // Reload once online so SW controls the client
    await page.reload();
    await expect(page.locator("#field-asset option").first()).toBeAttached();

    // 2. Switch browser network to offline
    await techContext.setOffline(true);
    await expect(page.getByText("OFFLINE", { exact: true })).toBeVisible();

    // 3. Submit 3 different fault reports while offline
    for (const title of faultTitles) {
      await page.getByLabel(/fault title/i).fill(title);
      await page
        .getByLabel(/diagnostic description/i)
        .fill(`Automated Playwright offline description for ${title}`);
      await page
        .getByRole("button", { name: /save fault report offline/i })
        .click();
      await expect(page.getByRole("status")).toContainText(
        /saved locally \(pending\)/i
      );
    }

    // 4. Verify all 3 appear in local history with unique op_ids and Pending: 3
    await expect(page.getByText("Pending: 3")).toBeVisible();
    for (const title of faultTitles) {
      await expect(page.getByText(title, { exact: true })).toBeVisible();
    }
    const opIdsBefore = await page.evaluate(async () => {
      const req = indexedDB.open("sainik_os_offline_db");
      return await new Promise<string[]>((resolve, reject) => {
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("outbox", "readonly");
          const getAll = tx.objectStore("outbox").getAll();
          getAll.onsuccess = () =>
            resolve(getAll.result.map((r: { op_id: string }) => r.op_id));
        };
      });
    });
    expect(new Set(opIdsBefore).size).toBeGreaterThanOrEqual(3);

    await page.screenshot({
      path: `${ARTIFACT_DIR}/pw-offline-queued.png`,
      fullPage: true,
    });

    // 5. Refresh the page while offline and verify IndexedDB persistence
    await page.reload();
    await expect(page.getByText("OFFLINE", { exact: true })).toBeVisible();
    await expect(page.getByText("Pending: 3")).toBeVisible();
    for (const title of faultTitles) {
      await expect(page.getByText(title, { exact: true })).toBeVisible();
    }

    // 6. Restore connectivity and verify automatic synchronization
    await techContext.setOffline(false);
    await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
    await expect(page.getByText("Pending: 0")).toBeVisible({ timeout: 20000 });

    for (const title of faultTitles) {
      const card = page.locator("div", { hasText: title }).first();
      await expect(card).toBeVisible();
    }
    await expect(page.getByText("SYNCED").first()).toBeVisible();

    await page.screenshot({
      path: `${ARTIFACT_DIR}/pw-online-synced.png`,
      fullPage: true,
    });

    // 7. Confirm exactly 3 server-side fault records exist for this runTag
    const loginResp = await page.request.post(`${API_URL}/auth/login`, {
      data: { username: "commander", password: "Commander@123" },
    });
    const { access_token } = await loginResp.json();
    const faultsResp = await page.request.get(
      `${API_URL}/faults?search=${encodeURIComponent(runTag)}`,
      { headers: { Authorization: `Bearer ${access_token}` } }
    );
    const serverFaults = await faultsResp.json();
    expect(serverFaults).toHaveLength(3);

    // 8. Verify Commander Dashboard displays all 3 faults
    const cmdContext = await browser.newContext();
    const cmdPage = await cmdContext.newPage();
    await cmdPage.goto("/login");
    await cmdPage.getByLabel(/username or email/i).fill("commander");
    await cmdPage.getByLabel(/password/i).fill("Commander@123");
    await cmdPage.getByRole("button", { name: /sign in to command/i }).click();

    await expect(cmdPage).toHaveURL(/\/$/);
    for (const title of faultTitles) {
      await expect(cmdPage.getByText(title)).toBeVisible({ timeout: 10000 });
    }
    await cmdPage.screenshot({
      path: `${ARTIFACT_DIR}/pw-commander-dashboard.png`,
      fullPage: true,
    });

    // Cleanup: resolve the 3 test faults via API so fleet readiness stays clean
    for (const f of serverFaults) {
      await cmdPage.request.patch(`${API_URL}/faults/${f.id}`, {
        headers: { Authorization: `Bearer ${access_token}` },
        data: { status: "resolved" },
      });
    }

    await techContext.close();
    await cmdContext.close();
  });

  test("duplicate delivery after lost server response does not create duplicate fault", async ({
    browser,
  }) => {
    const runTag = `DUP-${Date.now().toString().slice(-6)}`;
    const faultTitle = `${runTag} Lost Response Fault`;

    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto("/login");
    await page.getByLabel(/username or email/i).fill("technician");
    await page.getByLabel(/password/i).fill("Tech@123");
    await page.getByRole("button", { name: /sign in to command/i }).click();
    await expect(page).toHaveURL(/\/field$/);
    await expect(page.locator("#field-asset option").first()).toBeAttached();

    // Intercept first /sync/push: forward to real backend so server commits,
    // then abort the response back to browser to simulate lost response!
    let droppedOnce = false;
    await page.route("**/sync/push", async (route) => {
      if (!droppedOnce) {
        droppedOnce = true;
        await route.fetch();
        await route.abort("failed");
        return;
      }
      await route.continue();
    });

    await page.getByLabel(/fault title/i).fill(faultTitle);
    await page
      .getByLabel(/diagnostic description/i)
      .fill("Testing lost response and duplicate op_id retry.");
    await page
      .getByRole("button", { name: /submit & sync fault report/i })
      .click();

    // First push response was dropped -> remains Pending: 1
    await expect(page.getByText("Pending: 1")).toBeVisible();

    // Trigger manual retry -> backend sees same op_id, returns duplicate, marks SYNCED
    await page.getByRole("button", { name: /sync now/i }).click();
    await expect(page.getByText("Pending: 0")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(faultTitle, { exact: true }).first()).toBeVisible();

    // Verify only 1 server fault record exists for faultTitle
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

    // Cleanup
    await page.request.patch(`${API_URL}/faults/${serverFaults[0].id}`, {
      headers: { Authorization: `Bearer ${access_token}` },
      data: { status: "resolved" },
    });

    await context.close();
  });

  test("ForceView 2D MapLibre, AOI analysis, 3D Cesium Globe, and 3D Three.js Mesh", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/login");
    await page.getByLabel(/username or email/i).fill("commander");
    await page.getByLabel(/password/i).fill("Commander@123");
    await page.getByRole("button", { name: /sign in to command/i }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/map");
    await expect(page.getByText(/forceview live gis & 3d twin/i)).toBeVisible();
    await expect(page.getByText(/20\/20 ASSETS/i)).toBeVisible({ timeout: 15000 });

    // Open Layers panel & test style switch + coordinate/asset search
    await page.getByRole("button", { name: /^layers$/i }).click();
    await page.getByRole("button", { name: /satellite/i }).click();
    await page.getByRole("button", { name: /street \(osm\)/i }).click();
    await page.getByLabel(/search asset or coordinates/i).fill("SNK-04");
    await page.getByLabel(/search asset or coordinates/i).press("Enter");
    await expect(page.getByText("Garuda UAV-02")).toBeVisible();
    await page.getByRole("button", { name: /close asset details/i }).click();

    // Open AOIs drawer & analyze seeded AOI
    await page.getByRole("button", { name: /aois \(/i }).click();
    await expect(page.getByText("Sector-7 Alpha Patrol Box")).toBeVisible();
    await page.getByRole("button", { name: /analyze aoi/i }).first().click();
    await expect(page.getByText(/assets inside:/i)).toBeVisible();

    // Switch to 3D Globe (CesiumJS) and verify canvas + controls
    await page.getByRole("button", { name: /3d globe/i }).click();
    const cesiumCanvas = page.locator(".cesium-widget canvas").first();
    await expect(cesiumCanvas).toBeVisible({ timeout: 15000 });
    const cesiumBox = await cesiumCanvas.boundingBox();
    expect(cesiumBox?.width ?? 0).toBeGreaterThan(200);
    expect(cesiumBox?.height ?? 0).toBeGreaterThan(200);
    await page.getByRole("button", { name: "3D Zoom In" }).click();
    await page.getByRole("button", { name: /reset 3d/i }).click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${ARTIFACT_DIR}/pw-cesium-3d.png`, fullPage: true });

    // Resize test on 3D Globe
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(300);
    const resizedBox = await cesiumCanvas.boundingBox();
    expect(resizedBox?.width ?? 0).toBeGreaterThan(200);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Switch to 3D Mesh (Three.js) and verify canvas + controls
    await page.getByRole("button", { name: /3d mesh/i }).click();
    const threeCanvas = page.locator("canvas").last();
    await expect(threeCanvas).toBeVisible({ timeout: 10000 });
    const threeBox = await threeCanvas.boundingBox();
    expect(threeBox?.width ?? 0).toBeGreaterThan(200);
    await page.getByRole("button", { name: /^reset$/i }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${ARTIFACT_DIR}/pw-three-3d.png`, fullPage: true });

    expect(pageErrors).toHaveLength(0);
    await context.close();
  });
});
