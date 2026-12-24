import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: "chromium-android-small", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 640 } } },
    { name: "chromium-android-medium", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 800 } } },
    { name: "chromium-android-large", use: { ...devices["Desktop Chrome"], viewport: { width: 412, height: 915 } } },
    { name: "chromium-android-tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 800, height: 1280 } } },
    { name: "firefox-iphone-se", use: { ...devices["Desktop Firefox"], viewport: { width: 375, height: 667 } } },
    { name: "firefox-ipad", use: { ...devices["Desktop Firefox"], viewport: { width: 820, height: 1180 } } },
    { name: "webkit-iphone-15", use: { ...devices["iPhone 15"] } },
    { name: "webkit-iphone-15-pro-max", use: { ...devices["iPhone 15 Pro Max"] } },
    { name: "webkit-ipad-pro", use: { ...devices["iPad Pro 11"] } },
  ],
});
