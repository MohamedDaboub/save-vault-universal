import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  outputDir: ".tools/tests",
  use: {
    baseURL: "http://127.0.0.1:15471",
    channel: process.env.BROWSER_CHANNEL || "chrome",
    screenshot: "only-on-failure",
  },
  webServer: { command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 15471 --strictPort", url: "http://127.0.0.1:15471", reuseExistingServer: false },
});
