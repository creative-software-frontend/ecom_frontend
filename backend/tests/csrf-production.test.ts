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
const { signAdminSessionToken } = await import("../src/lib/adminSession.js");

function makeProdApp() {
  const app = express();
  app.use(cookieParser());
  app.use("/api", csrfOriginGuard);
  app.post("/api/test", (_req, res) => res.json({ success: true }));
  app.post("/api/auth/login", (_req, res) => res.json({ success: true }));
  app.post("/api/auth/login/", (_req, res) => res.json({ success: true }));
  app.post("/api/auth/login/extra", (_req, res) => res.json({ success: true }));
  app.post("/api/auth/refresh", (_req, res) => res.json({ success: true }));
  app.post("/api/auth/logout", (_req, res) => res.json({ success: true }));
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

  it("allows cookie-less native clients to POST the exact mobile auth endpoints without Origin/Referer", async () => {
    for (const path of [
      "/api/auth/login",
      "/api/auth/refresh",
      "/api/auth/logout",
    ]) {
      const res = await request(app).post(path);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    }
  });

  it("normalizes a trailing slash but never prefix-matches the allowlist", async () => {
    const trailing = await request(app).post("/api/auth/login/");
    expect(trailing.status).toBe(200);

    const prefixed = await request(app).post("/api/auth/login/extra");
    expect(prefixed.status).toBe(403);
  });

  it("still blocks cookie-less login with an evil Origin or cross-site refresh", async () => {
    const evilOrigin = await request(app)
      .post("/api/auth/login")
      .set("Origin", "https://attacker.example");
    expect(evilOrigin.status).toBe(403);

    const crossSite = await request(app)
      .post("/api/auth/refresh")
      .set("sec-fetch-site", "cross-site");
    expect(crossSite.status).toBe(403);
  });

  it("still blocks login carrying admin_token cookie without Origin/Referer", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Cookie", "admin_token=some-session-jwt");

    expect(res.status).toBe(403);
  });

  it("still blocks cookie-less unauthenticated mutating requests outside the auth allowlist", async () => {
    const res = await request(app).post("/api/test");
    expect(res.status).toBe(403);
  });

  it("allows a valid Bearer token on other mutating routes without Origin/Referer", async () => {
    const res = await request(app)
      .post("/api/test")
      .set("Authorization", `Bearer ${signAdminSessionToken(1)}`);

    expect(res.status).toBe(200);
  });
});
