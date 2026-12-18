import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
] as const;

const PUBLIC_ROUTES = [
  { path: "/", pattern: /A Unified Intelligence Platform/i },
  { path: "/platform", pattern: /Unified Tactical Command Architecture/i },
  { path: "/geospatial", pattern: /India-Wide Map/i },
  { path: "/operations", pattern: /Offline-First Field/i },
  { path: "/intelligence", pattern: /AI & Decision Intelligence/i },
  { path: "/security-overview", pattern: /Security, Access Control/i },
  { path: "/media", pattern: /Media & Demonstrations/i },
  { path: "/about", pattern: /Contested, Disconnected Edge/i },
  { path: "/contact", pattern: /Contact|Evaluation/i },
];

test.describe("SAINIK OS Public Showcase & Responsive QA", () => {
  for (const vp of VIEWPORTS) {
    test(`public routes, zero overflow, and zero errors at ${vp.name} (${vp.width}x${vp.height})`, async ({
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

      for (const route of PUBLIC_ROUTES) {
        await page.goto(route.path, { waitUntil: "domcontentloaded" });
        await expect(page.locator("h1").first()).toBeVisible({ timeout: 15000 });
        const bodyText = await page.locator("body").innerText();
        expect(bodyText).toMatch(route.pattern);

        const overflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
        });
        expect(overflow, `Horizontal overflow on ${route.path} at ${vp.name}`).toBe(false);
      }

      expect(consoleErrors, `Console errors at ${vp.name}`).toEqual([]);
      expect(pageErrors, `Page errors at ${vp.name}`).toEqual([]);
      expect(failedRequests, `5xx responses at ${vp.name}`).toEqual([]);

      await context.close();
    });
  }

  test("homepage interactive preview tabs, explore scroll, and enter dashboard CTA", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    // Explore Platform button scrolls to #platform-overview
    const exploreBtn = page.getByRole("button", { name: /explore platform/i });
    await expect(exploreBtn).toBeVisible();
    await exploreBtn.click();
    await page.waitForTimeout(300);

    // InteractivePlatformPreview tab switching
    const geoTab = page.getByRole("tab", { name: /Geospatial & 3D Twin/i });
    await geoTab.scrollIntoViewIfNeeded();
    await geoTab.click();
    await expect(page.getByText(/MapLibre 2D, CesiumJS 3D Globe/i)).toBeVisible();

    const fieldTab = page.getByRole("tab", { name: /Offline Field & QR/i });
    await fieldTab.click();
    await expect(page.getByText(/Atomic IndexedDB Outbox, QR Scanner/i)).toBeVisible();

    const aiTab = page.getByRole("tab", { name: /AI & Security/i });
    await aiTab.click();
    await expect(page.getByText(/Local RAG Assistant, Anomaly Detection/i)).toBeVisible();

    // TacticalGlobeShowcase sector & timeline interaction
    const westBtn = page.getByRole("button", { name: /Western Corridor/i });
    await westBtn.scrollIntoViewIfNeeded();
    await westBtn.click();
    await expect(page.getByText(/26\.91°N · 70\.90°E/i)).toBeVisible();

    const day5Btn = page.getByRole("button", { name: /Day 05/i });
    await day5Btn.click();
    await expect(page.getByText(/SECTOR: WESTERN CORRIDOR · DAY 05/i)).toBeVisible();

    // Enter Dashboard CTA routes to /login (isolated portal entry)
    const enterBtn = page.getByRole("link", { name: /enter dashboard/i }).first();
    await expect(enterBtn).toBeVisible();
    await enterBtn.click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("media page displays exactly ONE master walkthrough video player", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/media", { waitUntil: "domcontentloaded" });

    const videos = page.locator("video");
    await expect(videos).toHaveCount(1);
    const src = await videos.first().getAttribute("src");
    expect(src).toBe("/media/sainik-os-complete-product-walkthrough.mp4");
    await expect(
      page.getByText(/Explore the complete SAINIK OS platform in one continuous product walkthrough/i).first(),
    ).toBeVisible();
  });
});
