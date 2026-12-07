import { defineConfig, devices } from "@playwright/test";

// Runs against the dev stack that is already up (`just up-video`). In Docker the e2e container
// shares the frontend container's network, so the app is at localhost:5173 either way.
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:5173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    viewport: { width: 1440, height: 1000 },
    // Slow every action down (ms) so a --headed run is easy to follow, e.g. E2E_SLOWMO=500.
    launchOptions: { slowMo: Number(process.env.E2E_SLOWMO) || 0 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } } }],
});
