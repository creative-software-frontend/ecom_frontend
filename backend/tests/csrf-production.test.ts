import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/config/env.js", () => ({
  JWT_SECRET: "test-jwt-secret-must-be-at-least-32-characters-long",
  IS_PRODUCTION: true,
  CORS_ORIGINS: ["https://app.dzkom.com"],
  TRUST_PROXY: false,
}));

const { csrfOriginGuard } = await import("../src/middleware/csrfOrigin.js");

function makeProdApp() {
  const app = express();
  app.use(cookieParser());
  app.use("/api", csrfOriginGuard);
  app.post("/api/test", (_req, res) => res.json({ success: true }));
  app.post("/s/my-shop/api/orders", (_req, res) => res.json({ success: true }));
  return app;
}

describe("csrfOriginGuard in production mode", () => {
  const app = makeProdApp();

  it("blocks mutating /api/* requests carrying admin_token cookie when Origin and Referer are missing (403)", async () => {
    const res = await request(app)
      .post("/api/test")
      .set("Cookie", "admin_token=some-session-jwt");

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Forbidden: invalid request origin.");
  });

  it("allows mutating /api/* requests carrying admin_token cookie when Origin matches CORS_ORIGINS", async () => {
    const res = await request(app)
      .post("/api/test")
      .set("Cookie", "admin_token=some-session-jwt")
      .set("Origin", "https://app.dzkom.com");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("blocks mutating /api/* requests with evil Origin even when cookie is absent (403)", async () => {
    const res = await request(app)
      .post("/api/test")
      .set("Origin", "https://attacker.example");

    expect(res.status).toBe(403);
  });

  it("does not apply CSRF Origin guard to external shop API (/s/:shopSlug/api/*)", async () => {
    const res = await request(app).post("/s/my-shop/api/orders");
    expect(res.status).toBe(200);
  });
});
