import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  order: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
  },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

function authCookie(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeUser(overrides: {
  id?: number;
  status?: string;
  shopId?: number | null;
  shopStatus?: string;
  roleName?: string;
  permissions?: Record<string, string[]>;
}) {
  const shopId = overrides.shopId === undefined ? 42 : overrides.shopId;
  return {
    id: overrides.id ?? 10,
    email: "user@example.com",
    name: "Test User",
    status: overrides.status ?? "active",
    shopId,
    roleId: 2,
    role: {
      id: 2,
      name: overrides.roleName ?? "salesman",
      displayName: "Salesman",
      permissions: overrides.permissions ?? { orders: ["read"] },
    },
    shop:
      shopId === null
        ? null
        : {
            id: shopId,
            name: "Shop 42",
            slug: "shop-42",
            status: overrides.shopStatus ?? "active",
          },
  };
}

describe("Auth, RBAC & Multi-tenant isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation((arg: unknown) =>
      Array.isArray(arg)
        ? Promise.all(arg)
        : typeof arg === "function"
          ? (arg as (tx: typeof prismaMock) => unknown)(prismaMock)
          : Promise.resolve(arg),
    );
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await request(app).get("/api/shop/orders");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("rejects inactive shop users with 403", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ shopStatus: "inactive" }),
    );
    const res = await request(app)
      .get("/api/shop/orders")
      .set("Cookie", authCookie(10));
    expect(res.status).toBe(403);
  });

  it("blocks shop users from super admin routes (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ roleName: "shop_admin", permissions: { "*": ["*"] } }),
    );
    const res = await request(app)
      .get("/api/admin/super/shops")
      .set("Cookie", authCookie(10));
    expect(res.status).toBe(403);
  });

  it("blocks super_admin without shopId from shop-scoped endpoints (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({
        shopId: null,
        roleName: "super_admin",
        permissions: { "*": ["*"] },
      }),
    );
    const res = await request(app)
      .get("/api/shop/orders")
      .set("Cookie", authCookie(10));
    expect(res.status).toBe(403);
  });

  it("enforces dynamic RBAC permission checks (403 when missing coupons:delete)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ roleName: "salesman", permissions: { orders: ["read"] } }),
    );
    const res = await request(app)
      .delete("/api/shop/coupons/5")
      .set("Cookie", authCookie(10));
    expect(res.status).toBe(403);
  });

  it("scopes shop order queries strictly to authenticated user's shopId", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ shopId: 42, permissions: { orders: ["read"] } }),
    );
    prismaMock.order.findMany.mockResolvedValue([]);
    prismaMock.order.count.mockResolvedValue(0);
    prismaMock.order.groupBy.mockResolvedValue([]);

    const res = await request(app)
      .get("/api/shop/orders")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(200);
    expect(prismaMock.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ shopId: 42 }),
      }),
    );
  });

  it("returns 404 when requesting an order from another shop", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ shopId: 42, permissions: { orders: ["read"] } }),
    );
    prismaMock.order.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .get("/api/shop/orders/999")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(404);
    expect(prismaMock.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 999, shopId: 42 }),
      }),
    );
  });
});
