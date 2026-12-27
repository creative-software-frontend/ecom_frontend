import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  product: { findMany: vi.fn() },
  order: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
  user: { findUnique: vi.fn() },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");

describe("HTTP security hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.product.findMany.mockResolvedValue([]);
  });

  it("sets security headers on GET /api/products and hides x-powered-by", async () => {
    const res = await request(app).get("/api/products?shopId=1");

    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(res.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("rejects unsafe POST with a disallowed Origin", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Origin", "https://evil.example")
      .send({});

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      success: false,
      message: "Forbidden: invalid request origin.",
    });
  });

  it("rejects unsafe POST with Origin: null", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Origin", "null")
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it("rejects unsafe POST with a disallowed Referer", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Referer", "https://evil.example/pwn")
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it("rejects unsafe POST with Sec-Fetch-Site: cross-site", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Sec-Fetch-Site", "cross-site")
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it("allows unsafe POST with an allowed Origin (hits validation, not the guard)", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Origin", "http://localhost:5173")
      .send({});

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  it("allows unsafe POST when Origin matches the request Host", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Host", "shop.example.com")
      .set("Origin", "https://shop.example.com")
      .send({});

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  it("does not block safe GET requests with a disallowed Origin", async () => {
    const res = await request(app)
      .get("/api/products?shopId=1")
      .set("Origin", "https://evil.example");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
