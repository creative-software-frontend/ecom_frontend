import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    clearMocks: true,
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-jwt-secret-must-be-at-least-32-characters-long",
      CORS_ORIGIN: "http://localhost:5173",
    },
  },
});
