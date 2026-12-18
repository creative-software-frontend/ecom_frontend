import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  brand: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  category: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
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

const readOnlyUser = {
  ...shopAdmin,
  id: 11,
  role: {
    id: 4,
    name: "viewer",
    displayName: "Viewer",
    permissions: { products: ["read"] },
  },
};

describe("Shop Brands & Categories CRUD, slug locks & hierarchy rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
  });

  it("enforces RBAC on brand creation and returns 409 on duplicate shop slug", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(readOnlyUser);
    const forbidden = await request(app)
      .post("/api/shop/brands")
      .set("Cookie", authCookie(11))
      .send({ name: "Nike" });
    expect(forbidden.status).toBe(403);

    prismaMock.brand.findFirst.mockResolvedValueOnce({ id: 5 });
    const dup = await request(app)
      .post("/api/shop/brands")
      .set("Cookie", authCookie(10))
      .send({ name: "Nike" });
    expect(dup.status).toBe(409);
    expect(prismaMock.brand.create).not.toHaveBeenCalled();
  });

  it("keeps brand slug locked on update and returns 404 for cross-shop brand", async () => {
    prismaMock.brand.findFirst.mockResolvedValueOnce({ id: 5 });
    prismaMock.brand.update.mockResolvedValueOnce({
      id: 5,
      shopId: 42,
      name: "Nike BD",
      slug: "nike",
      logoUrl: null,
      description: null,
      isActive: true,
    });

    const updated = await request(app)
      .put("/api/shop/brands/5")
      .set("Cookie", authCookie(10))
      .send({ name: "Nike BD", slug: "hacked-slug" });

    expect(updated.status).toBe(200);
    const updateArg = prismaMock.brand.update.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };
    expect(updateArg.data.slug).toBeUndefined();

    prismaMock.brand.findFirst.mockResolvedValueOnce(null);
    const crossShop = await request(app)
      .delete("/api/shop/brands/999")
      .set("Cookie", authCookie(10));
    expect(crossShop.status).toBe(404);
  });

  it("prevents 3rd-level category nesting and blocks deleting categories with children", async () => {
    // Parent is already a subcategory -> 422
    prismaMock.category.findFirst.mockResolvedValueOnce({
      id: 20,
      parentId: 10,
    });
    const deepNest = await request(app)
      .post("/api/shop/categories")
      .set("Cookie", authCookie(10))
      .send({ name: "Grandchild", parentId: 20 });
    expect(deepNest.status).toBe(422);
    expect(deepNest.body.errors?.parentId).toMatch(/top-level/i);

    // Self-parent on update -> 422
    prismaMock.category.findFirst.mockResolvedValueOnce({
      id: 10,
      shopId: 42,
      _count: { children: 0 },
    });
    const selfParent = await request(app)
      .put("/api/shop/categories/10")
      .set("Cookie", authCookie(10))
      .send({ parentId: 10 });
    expect(selfParent.status).toBe(422);

    // Deleting a parent with children -> 409
    prismaMock.category.findFirst.mockResolvedValueOnce({
      id: 10,
      name: "Electronics",
      slug: "electronics",
      _count: { children: 2 },
    });
    const delParent = await request(app)
      .delete("/api/shop/categories/10")
      .set("Cookie", authCookie(10));
    expect(delParent.status).toBe(409);
    expect(prismaMock.category.delete).not.toHaveBeenCalled();
  });
});
