import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
  { name: "small-mobile", width: 360, height: 800 },
] as const;

const ROUTES = [
  "/",
  "/platform",
  "/geospatial",
  "/operations",
  "/intelligence",
  "/security-overview",
  "/media",
  "/contact",
  "/login",
];

test.describe("SAINIK OS 5-Viewport Public, Media & SEO Audit", () => {
  for (const vp of VIEWPORTS) {
    test(`all public routes + images + zero overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();

      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const badResponses: string[] = [];

      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("response", (res) => {
        if (res.status() >= 400 && !res.url().includes("favicon")) {
          badResponses.push(`${res.status()} ${res.url()}`);
        }
      });

      for (const path of ROUTES) {
        await page.goto(path, { waitUntil: "domcontentloaded" });
        await expect(page.locator("h1").first()).toBeVisible({ timeout: 15000 });

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        );
        expect(overflow, `Horizontal overflow on ${path} at ${vp.name}`).toBe(false);
      }

      expect(consoleErrors, `Console errors at ${vp.name}`).toEqual([]);
      expect(pageErrors, `Page errors at ${vp.name}`).toEqual([]);
      expect(badResponses, `HTTP >=400 responses at ${vp.name}`).toEqual([]);
      await context.close();
    });
  }

  test("master walkthrough video loads metadata and plays on click", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/media", { waitUntil: "networkidle" });

    const video = page.locator("video").first();
    await expect(video).toBeVisible();

    const playBtn = page.getByRole("button", { name: /play complete sainik os product walkthrough/i });
    await expect(playBtn).toBeVisible();
    await playBtn.click();

    await page.waitForFunction(() => {
      const v = document.querySelector("video");
      return v && v.readyState >= 1 && !v.paused;
    }, { timeout: 15000 });

    const dims = await page.evaluate(() => {
      const v = document.querySelector("video")!;
      return { width: v.videoWidth, height: v.videoHeight, duration: v.duration };
    });
    expect(dims.width).toBe(1920);
    expect(dims.height).toBe(1080);
    expect(dims.duration).toBeGreaterThan(120);
  });
});
