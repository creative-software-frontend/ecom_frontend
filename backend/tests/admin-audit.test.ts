import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn(), findMany: vi.fn() },
  shop: { findMany: vi.fn() },
  auditLog: {
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
  },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { SHOP_AUDIT_ACTIONS, USER_AUDIT_ACTIONS } = await import(
  "../src/lib/auditLog.js"
);

function cookieFor(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const superAdmin = {
  id: 1,
  email: "super@dzkom.com",
  name: "Super Admin",
  status: "active",
  shopId: null,
  roleId: 1,
  role: {
    id: 1,
    name: "super_admin",
    displayName: "Super Admin",
    permissions: { "*": ["*"] },
  },
  shop: null,
};

const shopAdmin = {
  id: 11,
  email: "owner@shop.com",
  name: "Owner",
  status: "active",
  shopId: 7,
  roleId: 3,
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { "*": ["*"] },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

describe("super admin audit log filters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.findMany.mockResolvedValue([]);
    prismaMock.auditLog.count.mockResolvedValue(0);
  });

  it("rejects unauthenticated and non-super-admin requests", async () => {
    const unauthList = await request(app).get("/api/admin/super/audit");
    expect(unauthList.status).toBe(401);

    const unauthOptions = await request(app).get(
      "/api/admin/super/audit/options",
    );
    expect(unauthOptions.status).toBe(401);

    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const forbiddenList = await request(app)
      .get("/api/admin/super/audit")
      .set("Cookie", cookieFor(shopAdmin.id));
    expect(forbiddenList.status).toBe(403);

    const forbiddenOptions = await request(app)
      .get("/api/admin/super/audit/options")
      .set("Cookie", cookieFor(shopAdmin.id));
    expect(forbiddenOptions.status).toBe(403);
  });

  it("filters by category and intersects an explicit action filter", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    await request(app)
      .get("/api/admin/super/audit?category=shop")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(prismaMock.auditLog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          action: { in: [...SHOP_AUDIT_ACTIONS] },
        }),
      }),
    );

    await request(app)
      .get("/api/admin/super/audit?category=user")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(prismaMock.auditLog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          action: { in: [...USER_AUDIT_ACTIONS] },
        }),
      }),
    );

    // Combining category + action must not broaden to the whole category.
    await request(app)
      .get("/api/admin/super/audit?category=shop&action=order.create")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(prismaMock.auditLog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          action: { in: ["order.create"] },
        }),
      }),
    );

    // A user-category action inside the shop tab yields zero rows.
    await request(app)
      .get("/api/admin/super/audit?category=shop&action=user.create")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(prismaMock.auditLog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ action: { in: [] } }),
      }),
    );

    // Without a category, an action filter passes through unchanged.
    await request(app)
      .get("/api/admin/super/audit?action=user.create")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(prismaMock.auditLog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ action: "user.create" }),
      }),
    );
  });

  it("validates category and filters by user and shop", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const invalid = await request(app)
      .get("/api/admin/super/audit?category=unknown")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(invalid.status).toBe(422);
    expect(invalid.body.message).toBe("Invalid activity category");

    const res = await request(app)
      .get("/api/admin/super/audit?userId=11&shopId=7")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(res.status).toBe(200);
    expect(prismaMock.auditLog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 11, shopId: 7 }),
      }),
    );
  });

  it("expands date-only filters to Dhaka day boundaries", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const res = await request(app)
      .get(
        "/api/admin/super/audit?dateFrom=2026-01-05&dateTo=2026-01-06",
      )
      .set("Cookie", cookieFor(superAdmin.id));
    expect(res.status).toBe(200);

    const where = prismaMock.auditLog.findMany.mock.calls[0][0].where;
    const createdAt = where.createdAt as { gte: Date; lte: Date };
    expect(createdAt.gte.getTime()).toBe(
      new Date("2026-01-05T00:00:00.000+06:00").getTime(),
    );
    // Logs recorded at 23:59 on the selected To Date stay included.
    expect(createdAt.lte.getTime()).toBe(
      new Date("2026-01-06T23:59:59.999+06:00").getTime(),
    );

    const invalid = await request(app)
      .get("/api/admin/super/audit?dateFrom=not-a-date")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(invalid.status).toBe(422);
    expect(invalid.body.message).toBe("Invalid date filter");

    const reversed = await request(app)
      .get("/api/admin/super/audit?dateFrom=2026-02-01&dateTo=2026-01-01")
      .set("Cookie", cookieFor(superAdmin.id));
    expect(reversed.status).toBe(422);
    expect(reversed.body.message).toBe("Invalid date range");
  });

  it("returns tab counts alongside the selected category page", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.auditLog.count
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(7);

    const res = await request(app)
      .get("/api/admin/super/audit?category=shop&page=1&limit=20")
      .set("Cookie", cookieFor(superAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(5);
    expect(res.body.data.tabCounts).toEqual({ all: 12, shop: 5, user: 7 });
  });

  it("returns every user and shop option without sensitive fields", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.user.findMany.mockResolvedValue([
      {
        id: 1,
        name: "Super Admin",
        email: "super@dzkom.com",
        shopId: null,
        role: { name: "super_admin" },
        shop: null,
      },
      {
        id: 11,
        name: "Owner",
        email: "owner@shop.com",
        shopId: 7,
        role: { name: "shop_admin" },
        shop: { name: "Shop 7" },
      },
    ]);
    prismaMock.shop.findMany.mockResolvedValue([{ id: 7, name: "Shop 7" }]);

    const res = await request(app)
      .get("/api/admin/super/audit/options")
      .set("Cookie", cookieFor(superAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data.users).toEqual([
      {
        id: 1,
        name: "Super Admin",
        email: "super@dzkom.com",
        roleName: "super_admin",
        shopId: null,
        shopName: null,
      },
      {
        id: 11,
        name: "Owner",
        email: "owner@shop.com",
        roleName: "shop_admin",
        shopId: 7,
        shopName: "Shop 7",
      },
    ]);
    expect(res.body.data.shops).toEqual([{ id: 7, name: "Shop 7" }]);
    expect(res.body.data.actions).toEqual(
      [...USER_AUDIT_ACTIONS, ...SHOP_AUDIT_ACTIONS].sort(),
    );
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");

    const selectArg = prismaMock.user.findMany.mock.calls[0][0].select;
    expect(selectArg).not.toHaveProperty("passwordHash");
  });
});
