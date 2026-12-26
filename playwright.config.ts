import { defineConfig, devices } from "@playwright/test"

import { e2eEnv, isCI } from "./e2e/env"

/**
 * Playwright configuration for the automated browser suite.
 *
 * - One worker and no parallelism: the suite writes to a shared database and
 *   must stay kind to the login and demo-request rate limits.
 * - `auth.setup.ts` logs each admin in once and stores the session cookies in
 *   `e2e/.auth/`; specs never see the credentials.
 * - The backend and Vite dev servers are started automatically unless they are
 *   already running locally.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: e2eEnv.baseUrl,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "setup",
      testMatch: /.*\.setup\.ts/,
    },
    {
      name: "chromium-public",
      testMatch: /01-public-and-demo\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        storageState: "e2e/.auth/super-admin.json",
      },
    },
    {
      name: "chromium-shop",
      testMatch: /02-shop-panel\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        storageState: "e2e/.auth/shop-admin.json",
      },
    },
    {
      name: "chromium-super",
      testMatch: /03-super-admin\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        storageState: "e2e/.auth/super-admin.json",
      },
    },
  ],
  webServer: [
    {
      command: "npm run dev",
      cwd: "backend",
      url: "http://localhost:5000/",
      reuseExistingServer: !isCI,
      timeout: 120_000,
    },
    {
      command: "npm run dev",
      cwd: "frontend",
      url: "http://localhost:5173/",
      reuseExistingServer: !isCI,
      timeout: 120_000,
    },
  ],
})
