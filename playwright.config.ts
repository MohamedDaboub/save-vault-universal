import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  outputDir: ".tools/tests",
  use: {
    baseURL: "http://localhost:1420",
    channel: process.env.BROWSER_CHANNEL || "chrome",
    screenshot: "only-on-failure",
  },
  webServer: { command: "npm run dev", url: "http://localhost:1420", reuseExistingServer: true },
});
