// Playwright E2E configuration (run with: npm run test:e2e)
// Uses a local disposable test server — never point at production.
export default {
  testDir: "./tests/e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:3000",
    trace: "on-first-retry",
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run start",
        url: "http://127.0.0.1:3000/login",
        reuseExistingServer: true,
        timeout: 60_000,
      },
}
