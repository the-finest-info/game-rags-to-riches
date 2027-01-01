import { defineConfig } from "@playwright/test";

// Blackbox tests of the built app.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  reporter: [["html", { open: "never" }]],
  use: { baseURL: "http://localhost:4173" },
  webServer: [
    {
      command: "npm run build && npm run preview",
      url: "http://localhost:4173",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npx vite --config vite.recording.config.ts",
      url: "http://localhost:4174",
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: [
    {
      name: "chromium",
      testIgnore: "recording.spec.ts",
      use: { browserName: "chromium" },
    },
    {
      // The sounds as the game plays them, computed without an audio device.
      name: "recording",
      testMatch: "recording.spec.ts",
      use: { browserName: "chromium", baseURL: "http://localhost:4174" },
    },
  ],
});
