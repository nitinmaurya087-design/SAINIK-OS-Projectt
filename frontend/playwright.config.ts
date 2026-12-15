import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  retries: 0,
  use: {
    baseURL: process.env.PW_BASE_URL || "http://127.0.0.1:4173",
    headless: true,
    serviceWorkers: "allow",
  },
});
