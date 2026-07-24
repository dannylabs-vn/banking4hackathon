import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:4000",
    extraHTTPHeaders: {
      "Accept": "application/json",
    },
  },
  projects: [
    {
      name: "api",
      use: {
        baseURL: "http://localhost:4000",
      },
    },
  ],
  webServer: {
    command: "npx tsx src/server.ts",
    cwd: "../../apps/api",
    url: "http://localhost:4000/health",
    reuseExistingServer: true,
    env: {
      ...process.env,
      LLM_PROVIDER: "",
      PORT: "4000",
    },
  },
});
