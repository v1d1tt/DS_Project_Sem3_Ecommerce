import { defineConfig, devices } from "@playwright/test";

// e2e runs against the production build (`vite preview`), the same files Vercel serves.
// E2E_PORT lets parallel worktrees run e2e at the same time without sharing a server.
const port = Number(process.env.E2E_PORT ?? 4173);
const url = `http://localhost:${port}`;
const chromium = { name: "chromium", use: { ...devices["Desktop Chrome"] } };
const others = [
  { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  { name: "webkit", use: { ...devices["Desktop Safari"] } },
];

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 4 : "70%",
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: url, trace: "retain-on-failure" },
  projects: process.env.BROWSERS === "all" ? [chromium, ...others] : [chromium],
  webServer: { command: `npx vite preview --port ${port} --strictPort`, url, reuseExistingServer: !process.env.CI },
});
