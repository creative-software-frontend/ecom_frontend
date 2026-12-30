import jwt from "jsonwebtoken";
import request from "supertest";
import { Prisma } from "../generated/prisma/client.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  product: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
  },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

interface TestUser {
  id: number;
  email: string;
  name: string;
  status: string;
  shopId: number;
  roleId: number;
  role: {
    id: number;
    name: string;
    displayName: string;
    permissions: Record<string, string[]>;
  };
  shop: { id: number; name: string; slug: string; status: string };
}

function authCookie(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeShopUser(shopId: number): TestUser {
  return {
    id: shopId,
    email: `owner${shopId}@example.com`,
    name: "Shop Owner",
    status: "active",
    shopId,
    roleId: 3,
    role: {
      id: 3,
      name: "shop_admin",
      displayName: "Shop Admin",
      permissions: { products: ["read", "create"], orders: ["read"] },
    },
    shop: {
      id: shopId,
      name: `Shop ${shopId}`,
      slug: `shop-${shopId}`,
      status: "active",
    },
  };
}

const ultrahotInput = {
  name: "Ultrahot",
  category: "Herbal Supplement",
  sellingPrice: 500,
  regularPrice: 600,
  productType: "single",
  inStock: true,
  isPublic: true,
  images: ["/images/ultrahot.jpg"],
};

const conflictBody = {
  success: false,
  message: "A product with a similar name already exists.",
  errors: {
    name: "This name creates a URL that is already taken. Pick a different name.",
  },
};

describe("Product slug uniqueness is per shop", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  it("lets shops 1 and 2 both create 'Ultrahot' with shop-scoped slug lookups", async () => {
    for (const shopId of [1, 2]) {
      prismaMock.user.findUnique.mockResolvedValueOnce(makeShopUser(shopId));
      prismaMock.product.findUnique.mockResolvedValueOnce(null);
      prismaMock.product.create.mockResolvedValueOnce({
        id: shopId,
        name: "Ultrahot",
        slug: "ultrahot",
        shopId,
      });

      const res = await request(app)
        .post("/api/shop/products")
        .set("Cookie", authCookie(shopId))
        .send(ultrahotInput);

      expect(res.status).toBe(201);
      expect(res.body.data.slug).toBe("ultrahot");
      expect(prismaMock.product.findUnique).toHaveBeenCalledWith({
        where: { shopId_slug: { shopId, slug: "ultrahot" } },
        select: { id: true },
      });
    }

    expect(prismaMock.product.findUnique).toHaveBeenCalledTimes(2);
    expect(prismaMock.product.create).toHaveBeenCalledTimes(2);
  });

  it("returns 409 with errors.name for a duplicate name in the same shop", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeShopUser(1));
    prismaMock.product.findUnique.mockResolvedValue({ id: 99 });

    const res = await request(app)
      .post("/api/shop/products")
      .set("Cookie", authCookie(1))
      .send(ultrahotInput);

    expect(res.status).toBe(409);
    expect(res.body).toEqual(conflictBody);
    expect(prismaMock.product.create).not.toHaveBeenCalled();
  });

  it("maps a P2002 create conflict to the same 409 payload", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeShopUser(1));
    prismaMock.product.findUnique.mockResolvedValue(null);
    prismaMock.product.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.1",
      }),
    );

    const res = await request(app)
      .post("/api/shop/products")
      .set("Cookie", authCookie(1))
      .send(ultrahotInput);

    expect(res.status).toBe(409);
    expect(res.body).toEqual(conflictBody);
  });

  it("serves public slug lookups without a shop filter, scopes by shopId, and rejects invalid shopId", async () => {
    prismaMock.product.findFirst.mockResolvedValue({
      id: 5,
      slug: "ultrahot",
      isActive: true,
      isBlocked: false,
      reviews: [],
    });

    const fallback = await request(app).get("/api/products/ultrahot");
    expect(fallback.status).toBe(200);
    expect(prismaMock.product.findFirst).toHaveBeenNthCalledWith(1, {
      where: {
        isPublic: true,
        isActive: true,
        isBlocked: false,
        shop: { status: "active" },
        slug: "ultrahot",
      },
      orderBy: { id: "asc" },
      select: expect.objectContaining({
        reviews: expect.objectContaining({ where: { status: "approved" } }),
      }),
    });

    const scoped = await request(app).get("/api/products/ultrahot?shopId=2");
    expect(scoped.status).toBe(200);
    expect(prismaMock.product.findFirst).toHaveBeenNthCalledWith(2, {
      where: {
        isPublic: true,
        isActive: true,
        isBlocked: false,
        shop: { status: "active" },
        slug: "ultrahot",
        shopId: 2,
      },
      orderBy: { id: "asc" },
      select: expect.objectContaining({
        reviews: expect.objectContaining({ where: { status: "approved" } }),
      }),
    });

    const invalid = await request(app).get("/api/products/ultrahot?shopId=abc");
    expect(invalid.status).toBe(400);
    expect(prismaMock.product.findFirst).toHaveBeenCalledTimes(2);
  });

  it("scopes public slug lookups by an active shop slug", async () => {
    prismaMock.product.findFirst.mockResolvedValue({
      id: 7,
      slug: "ultrahot",
      isActive: true,
      isBlocked: false,
      reviews: [],
    });

    const res = await request(app).get("/api/products/ultrahot?shop=shop-2");

    expect(res.status).toBe(200);
    expect(prismaMock.product.findFirst).toHaveBeenCalledWith({
      where: {
        isPublic: true,
        isActive: true,
        isBlocked: false,
        shop: { status: "active", slug: "shop-2" },
        slug: "ultrahot",
      },
      orderBy: { id: "asc" },
      select: expect.objectContaining({
        reviews: expect.objectContaining({ where: { status: "approved" } }),
      }),
    });
  });
});

describe("Product SKU validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  it("accepts PROD-001 style SKU (uppercase, numbers, hyphen, underscore)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeShopUser(1));
    prismaMock.product.findUnique.mockResolvedValue(null);
    prismaMock.product.create.mockResolvedValue({ id: 10, name: "Ultrahot", slug: "ultrahot", shopId: 1 });

    const res = await request(app)
      .post("/api/shop/products")
      .set("Cookie", authCookie(1))
      .send({ ...ultrahotInput, sku: "PROD-001_A" });

    expect(res.status).toBe(201);
    expect(prismaMock.product.create).toHaveBeenCalled();
  });

  it("rejects invalid SKU with 422", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeShopUser(1));

    const res = await request(app)
      .post("/api/shop/products")
      .set("Cookie", authCookie(1))
      .send({ ...ultrahotInput, sku: "prod 001!" });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.sku).toMatch(/uppercase letters, numbers, hyphens, and underscores/i);
    expect(prismaMock.product.create).not.toHaveBeenCalled();
  });
});
