import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  globalBrand: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  globalCategory: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  product: { groupBy: vi.fn() },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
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
  id: 10,
  email: "owner@shop42.com",
  name: "Owner",
  status: "active",
  shopId: 42,
  roleId: 3,
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { products: ["read", "create", "update", "delete"] },
  },
  shop: { id: 42, name: "Shop 42", slug: "shop-42", status: "active" },
};

const noProductPermUser = {
  ...shopAdmin,
  id: 12,
  role: {
    id: 4,
    name: "staff",
    displayName: "Staff",
    permissions: { orders: ["read"] },
  },
};

describe("Global Brands & Categories (Super Admin CRUD, Shop Admin read-only)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
  });

  it("allows shop admin to read global brands & categories with shop-scoped product counts", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.globalBrand.findMany
      .mockResolvedValueOnce([{ id: 1, name: "Nike", isActive: true }])
      .mockResolvedValueOnce([
        {
          id: 1,
          name: "Nike",
          slug: "nike",
          logoUrl: null,
          description: null,
          isActive: true,
        },
      ]);
    prismaMock.product.groupBy.mockResolvedValueOnce([
      { brandName: "Nike", _count: { _all: 4 } },
    ]);

    const brandRes = await request(app)
      .get("/api/shop/brands")
      .set("Cookie", authCookie(10));

    expect(brandRes.status).toBe(200);
    expect(prismaMock.product.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { shopId: 42 } }),
    );
    expect(brandRes.body.data.items[0]).toMatchObject({
      name: "Nike",
      productCount: 4,
    });

    prismaMock.globalCategory.findMany
      .mockResolvedValueOnce([
        { id: 10, name: "Fashion", parentId: null, isActive: true },
      ])
      .mockResolvedValueOnce([
        {
          id: 10,
          name: "Fashion",
          slug: "fashion",
          parentId: null,
          description: null,
          isActive: true,
          parent: null,
          _count: { children: 0 },
        },
      ]);
    prismaMock.product.groupBy
      .mockResolvedValueOnce([{ category: "Fashion", _count: { _all: 2 } }])
      .mockResolvedValueOnce([]);

    const catRes = await request(app)
      .get("/api/shop/categories")
      .set("Cookie", authCookie(10));

    expect(catRes.status).toBe(200);
    expect(catRes.body.data.items[0]).toMatchObject({
      name: "Fashion",
      productCount: 2,
    });
  });

  it("blocks shop admin writes on brands & categories and blocks missing permission reads", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    for (const [method, url] of [
      ["post", "/api/shop/brands"],
      ["put", "/api/shop/brands/1"],
      ["delete", "/api/shop/brands/1"],
      ["post", "/api/shop/categories"],
      ["put", "/api/shop/categories/1"],
      ["delete", "/api/shop/categories/1"],
      ["get", "/api/admin/super/brands"],
      ["post", "/api/admin/super/brands"],
      ["get", "/api/admin/super/categories"],
      ["post", "/api/admin/super/categories"],
    ] as const) {
      const res = await request(app)
        [method](url)
        .set("Cookie", authCookie(10))
        .send({ name: "Test" });
      expect(res.status, `${method.toUpperCase()} ${url}`).toBe(403);
    }

    prismaMock.user.findUnique.mockResolvedValueOnce(noProductPermUser);
    const forbiddenRead = await request(app)
      .get("/api/shop/brands")
      .set("Cookie", authCookie(12));
    expect(forbiddenRead.status).toBe(403);
  });

  it("enforces unique global brand slug, locks slug on update, and returns 404 when missing", async () => {
    prismaMock.globalBrand.findUnique.mockResolvedValueOnce({ id: 5 });
    const dup = await request(app)
      .post("/api/admin/super/brands")
      .set("Cookie", authCookie(1))
      .send({ name: "Nike" });
    expect(dup.status).toBe(409);
    expect(prismaMock.globalBrand.create).not.toHaveBeenCalled();

    prismaMock.globalBrand.findUnique.mockResolvedValueOnce({ id: 5 });
    prismaMock.globalBrand.update.mockResolvedValueOnce({
      id: 5,
      name: "Nike BD",
      slug: "nike",
      logoUrl: null,
      description: null,
      isActive: true,
    });

    const updated = await request(app)
      .put("/api/admin/super/brands/5")
      .set("Cookie", authCookie(1))
      .send({ name: "Nike BD", slug: "hacked-slug" });

    expect(updated.status).toBe(200);
    const updateArg = prismaMock.globalBrand.update.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };
    expect(updateArg.data.slug).toBeUndefined();

    prismaMock.globalBrand.findUnique.mockResolvedValueOnce(null);
    const missing = await request(app)
      .delete("/api/admin/super/brands/999")
      .set("Cookie", authCookie(1));
    expect(missing.status).toBe(404);
  });

  it("prevents 3rd-level global category nesting and blocks deleting categories with children", async () => {
    prismaMock.globalCategory.findUnique.mockResolvedValueOnce({
      id: 20,
      parentId: 10,
    });
    const deepNest = await request(app)
      .post("/api/admin/super/categories")
      .set("Cookie", authCookie(1))
      .send({ name: "Grandchild", parentId: 20 });
    expect(deepNest.status).toBe(422);
    expect(deepNest.body.errors?.parentId).toMatch(/top-level/i);

    prismaMock.globalCategory.findUnique.mockResolvedValueOnce({
      id: 10,
      _count: { children: 0 },
    });
    const selfParent = await request(app)
      .put("/api/admin/super/categories/10")
      .set("Cookie", authCookie(1))
      .send({ parentId: 10 });
    expect(selfParent.status).toBe(422);

    prismaMock.globalCategory.findUnique.mockResolvedValueOnce({
      id: 10,
      name: "Electronics",
      slug: "electronics",
      _count: { children: 2 },
    });
    const delParent = await request(app)
      .delete("/api/admin/super/categories/10")
      .set("Cookie", authCookie(1));
    expect(delParent.status).toBe(409);
    expect(prismaMock.globalCategory.delete).not.toHaveBeenCalled();
  });
});
