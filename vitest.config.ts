import { defineConfig } from "vitest/config";

// Date and number formatting must not depend on the developer's machine; the test workers
// inherit these.
process.env.LC_ALL = "en_US.UTF-8";
process.env.TZ = "UTC";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // The recording runs in the browser only.
      exclude: ["src/**/*.test.ts", "src/main.ts", "src/testing/recording.ts"],
      // The gate fails below these values; raise them when coverage grows, never lower them.
      thresholds: { statements: 99, branches: 98, functions: 100, lines: 99 },
    },
  },
});
