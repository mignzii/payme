import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      DB_PATH: ":memory:",
    },
    setupFiles: ["./tests/setup.ts"],
    pool: "forks",
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
  },
});
