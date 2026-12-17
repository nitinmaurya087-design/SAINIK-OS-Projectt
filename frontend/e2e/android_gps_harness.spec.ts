import { devices, expect, test } from "@playwright/test";

/**
 * [SIMULATED ANDROID HARNESS]
 * Uses Playwright Pixel 7 Android Chromium emulation & simulated Geolocation API callbacks
 * against /map. These tests verify software-side UI/marker/error/recovery behavior ONLY
 * and MUST NOT be reported as physical Android hardware verification.
 */
test.describe("[SIMULATED ANDROID HARNESS] /map GPS Allow, Deny, Location OFF & Recovery", () => {
  test("verifies all 4 GPS states on Pixel 7 Android Chrome emulation", async ({ browser }) => {
    const pixel7 = devices["Pixel 7"];
    const context = await browser.newContext({
      ...pixel7,
      permissions: ["geolocation"],
      geolocation: { latitude: 28.6139, longitude: 77.209, accuracy: 14 },
    });
    const page = await context.newPage();

    // Authenticate as commander
    await page.goto("/login");
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await page.waitForTimeout(400);
    await page.getByLabel(/username or email/i).fill("commander");
    await page.getByLabel(/password/i).fill("Commander@123");
    await page.getByRole("button", { name: /sign in to command/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Open /map in 2D Map mode
    await page.goto("/map");
    const locateBtn = page.getByRole("button", { name: /^locate$/i });
    await expect(locateBtn).toBeVisible({ timeout: 15000 });

    // A. PERMISSION ALLOW (simulated coordinates via Playwright context)
    await locateBtn.click();
    await expect(page.getByText(/GPS Fix: 28\.61390, 77\.20900/i)).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".sainik-gps-marker")).toBeVisible();

    // B. PERMISSION DENY (simulate code 1 PERMISSION_DENIED) -> stale marker & fix must clear
    await page.evaluate(() => {
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
          getCurrentPosition: (_ok: PositionCallback, err: PositionErrorCallback) => {
            err({
              code: 1,
              message: "User denied Geolocation",
              PERMISSION_DENIED: 1,
              POSITION_UNAVAILABLE: 2,
              TIMEOUT: 3,
            } as GeolocationPositionError);
          },
        },
      });
    });
    await locateBtn.click();
    await expect(page.getByText(/GPS Status: Location permission denied/i)).toBeVisible();
    await expect(page.getByText(/GPS Fix:/i)).toHaveCount(0);
    await expect(page.locator(".sainik-gps-marker")).toHaveCount(0);

    // C. LOCATION OFF (simulate code 2 POSITION_UNAVAILABLE) -> clear unavailable error, no stale fix
    await page.evaluate(() => {
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
          getCurrentPosition: (_ok: PositionCallback, err: PositionErrorCallback) => {
            err({
              code: 2,
              message: "Location unavailable",
              PERMISSION_DENIED: 1,
              POSITION_UNAVAILABLE: 2,
              TIMEOUT: 3,
            } as GeolocationPositionError);
          },
        },
      });
    });
    await locateBtn.click();
    await expect(page.getByText(/GPS Status: Device GPS position is currently unavailable/i)).toBeVisible();
    await expect(page.getByText(/GPS Fix:/i)).toHaveCount(0);
    await expect(page.locator(".sainik-gps-marker")).toHaveCount(0);

    // D. GPS RECOVERY (fresh coordinates) -> error clears, fresh fix & marker appear
    await page.evaluate(() => {
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
          getCurrentPosition: (ok: PositionCallback) => {
            ok({
              coords: {
                latitude: 26.9124,
                longitude: 70.9083,
                accuracy: 9,
                altitude: null,
                altitudeAccuracy: null,
                heading: null,
                speed: null,
              },
              timestamp: Date.now(),
            } as GeolocationPosition);
          },
        },
      });
    });
    await locateBtn.click();
    await expect(page.getByText(/GPS Fix: 26\.91240, 70\.90830 \(±9m/i)).toBeVisible();
    await expect(page.locator(".sainik-gps-marker")).toBeVisible();
    await expect(page.getByText(/GPS Status:/i)).toHaveCount(0);

    await context.close();
  });
});
