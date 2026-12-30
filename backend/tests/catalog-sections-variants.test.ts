import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const txMock = {
  shop: { create: vi.fn() },
  user: { create: vi.fn() },
  landingPage: { create: vi.fn() },
  productSection: { createMany: vi.fn() },
  variantOption: { createMany: vi.fn() },
  expenseHead: { createMany: vi.fn() },
  mobileVerification: {
    deleteMany: vi.fn(),
    updateMany: vi.fn(),
    create: vi.fn(),
    findFirst: vi.fn(),
  },
};

const prismaMock = {
  user: { findUnique: vi.fn(), findFirst: vi.fn() },
  role: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn(), findFirst: vi.fn() },
  platformSmsConfig: { findUnique: vi.fn().mockResolvedValue(null) },
  globalProductSection: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  variantOption: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  product: { groupBy: vi.fn() },
  productVariant: { findMany: vi.fn() },
  globalBrand: { findMany: vi.fn() },
  globalCategory: { findMany: vi.fn() },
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

function makeShopUser(overrides?: {
  id?: number;
  shopId?: number | null;
  roleName?: string;
  permissions?: Record<string, string[]>;
}) {
  const shopId = overrides?.shopId === undefined ? 7 : overrides.shopId;
  return {
    id: overrides?.id ?? 10,
    email: "owner@shop.com",
    name: "Shop Owner",
    status: "active",
    shopId,
    roleId: 2,
    role: {
      id: 2,
      name: overrides?.roleName ?? "shop_admin",
      displayName: "Shop Admin",
      permissions: overrides?.permissions ?? {
        products: ["read", "create", "update", "delete"],
      },
    },
    shop:
      shopId === null
        ? null
        : { id: shopId, name: "Shop 7", slug: "shop-7", status: "active" },
  };
}

function makeSuperAdmin() {
  return {
    id: 1,
    email: "super@example.com",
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
}

function mockAuthed(
  user: ReturnType<typeof makeShopUser> | ReturnType<typeof makeSuperAdmin>,
) {
  prismaMock.user.findUnique.mockResolvedValue(user);
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation(async (arg: unknown) => {
    if (typeof arg === "function")
      return (arg as (tx: typeof txMock) => unknown)(txMock);
    return Promise.all(arg as Promise<unknown>[]);
  });
  txMock.productSection.createMany.mockResolvedValue({ count: 4 });
  txMock.variantOption.createMany.mockResolvedValue({ count: 8 });
  txMock.expenseHead.createMany.mockResolvedValue({ count: 3 });
  txMock.landingPage.create.mockResolvedValue({ id: 1 });
  txMock.shop.create.mockResolvedValue({
    id: 77,
    name: "New Shop",
    slug: "new-shop",
  });
  txMock.user.create.mockResolvedValue({
    id: 99,
    email: "new@shop.com",
    name: "Owner",
    status: "inactive",
    shopId: 77,
    roleId: 2,
    role: {
      id: 2,
      name: "shop_admin",
      displayName: "Shop Admin",
      permissions: {},
    },
    shop: {
      id: 77,
      name: "New Shop",
      slug: "new-shop",
      status: "inactive",
      accountBalance: 0,
      smsBalance: 0,
      orderFee: 2,
    },
    createdAt: new Date(),
    updatedAt: new Date(),
  });
});

describe("Global sections (Super Admin CRUD, Shop Admin read-only)", () => {
  it("lists global sections for shop with productCount scoped to shop", async () => {
    mockAuthed(makeShopUser());
    prismaMock.globalProductSection.findMany
      .mockResolvedValueOnce([
        { id: 1, name: "Flash Sale", isActive: true },
        { id: 2, name: "Old", isActive: false },
      ])
      .mockResolvedValueOnce([
        {
          id: 1,
          name: "Flash Sale",
          slug: "flash-sale",
          description: null,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
    prismaMock.product.groupBy.mockResolvedValue([
      { section: "Flash Sale", _count: { _all: 3 } },
    ]);

    const res = await request(app)
      .get("/api/shop/sections?q=flash&status=active")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(200);
    expect(prismaMock.product.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { shopId: 7, section: { not: null } } }),
    );
    expect(res.body.data.counts).toEqual({
      total: 2,
      active: 1,
      inactive: 1,
      linkedProducts: 3,
      empty: 1,
    });
    expect(res.body.data.items[0]).toMatchObject({
      name: "Flash Sale",
      productCount: 3,
    });
  });

  it("blocks shop admin writes on sections and blocks shop access to super section routes", async () => {
    mockAuthed(makeShopUser());
    for (const [method, url] of [
      ["post", "/api/shop/sections"],
      ["put", "/api/shop/sections/1"],
      ["delete", "/api/shop/sections/1"],
      ["get", "/api/admin/super/sections"],
      ["post", "/api/admin/super/sections"],
    ] as const) {
      const res = await request(app)
        [method](url)
        .set("Cookie", authCookie(10))
        .send({ name: "Summer Deals" });
      expect(res.status, `${method.toUpperCase()} ${url}`).toBe(403);
    }
  });

  it("allows super admin to create a global section with server slug and audit", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.globalProductSection.findUnique.mockResolvedValue(null);
    prismaMock.globalProductSection.create.mockResolvedValue({
      id: 5,
      name: "Summer Deals",
      slug: "summer-deals",
      description: null,
      isActive: true,
    });

    const res = await request(app)
      .post("/api/admin/super/sections")
      .set("Cookie", authCookie(1))
      .send({ name: "Summer Deals", isActive: true });

    expect(res.status).toBe(201);
    expect(prismaMock.globalProductSection.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          slug: "summer-deals",
          name: "Summer Deals",
        }),
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "section.create",
          entityType: "global_product_section",
          shopId: null,
        }),
      }),
    );
  });

  it("returns 409 for duplicate global section slug", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.globalProductSection.findUnique.mockResolvedValue({ id: 9 });

    const res = await request(app)
      .post("/api/admin/super/sections")
      .set("Cookie", authCookie(1))
      .send({ name: "Flash Sale" });

    expect(res.status).toBe(409);
  });

  it("updates global section without changing slug and returns 404 when missing", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.globalProductSection.findUnique.mockResolvedValue({ id: 5 });
    prismaMock.globalProductSection.update.mockResolvedValue({
      id: 5,
      name: "Renamed",
      slug: "flash-sale",
      isActive: false,
    });

    const res = await request(app)
      .put("/api/admin/super/sections/5")
      .set("Cookie", authCookie(1))
      .send({ name: "Renamed", isActive: false, slug: "hacked" });

    expect(res.status).toBe(200);
    const updateArg = prismaMock.globalProductSection.update.mock.calls[0][0];
    expect(updateArg.where).toEqual({ id: 5 });
    expect(updateArg.data).not.toHaveProperty("slug");

    prismaMock.globalProductSection.findUnique.mockResolvedValue(null);
    const missing = await request(app)
      .delete("/api/admin/super/sections/999")
      .set("Cookie", authCookie(1));
    expect(missing.status).toBe(404);
  });

  it("forbids super admin on shop endpoint and missing permission on shop read", async () => {
    mockAuthed(makeSuperAdmin());
    const superRes = await request(app)
      .get("/api/shop/sections")
      .set("Cookie", authCookie(1));
    expect(superRes.status).toBe(403);

    mockAuthed(makeShopUser({ permissions: { orders: ["read"] } }));
    const permRes = await request(app)
      .get("/api/shop/sections")
      .set("Cookie", authCookie(10));
    expect(permRes.status).toBe(403);
  });
});

describe("Variant options", () => {
  it("lists options with shop-wide counts and filters", async () => {
    mockAuthed(makeShopUser());
    prismaMock.variantOption.findMany
      .mockResolvedValueOnce([
        { id: 1, attribute: "size", isActive: true },
        { id: 2, attribute: "color", isActive: false },
      ])
      .mockResolvedValueOnce([
        {
          id: 1,
          shopId: 7,
          attribute: "size",
          name: "S",
          slug: "s",
          isActive: true,
        },
      ]);

    const res = await request(app)
      .get("/api/shop/variants/options?attribute=size&status=active&q=s")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(200);
    expect(res.body.data.counts).toEqual({
      total: 2,
      sizes: 1,
      colors: 1,
      active: 1,
      inactive: 1,
    });
    expect(prismaMock.variantOption.findMany.mock.calls[1][0].where).toEqual(
      expect.objectContaining({ shopId: 7, attribute: "size", isActive: true }),
    );
  });

  it("creates size and color options and rejects duplicate per attribute", async () => {
    mockAuthed(makeShopUser());
    prismaMock.variantOption.findFirst.mockResolvedValueOnce(null);
    prismaMock.variantOption.create.mockResolvedValue({
      id: 3,
      shopId: 7,
      attribute: "size",
      name: "M",
      slug: "m",
      isActive: true,
    });

    const createRes = await request(app)
      .post("/api/shop/variants/options")
      .set("Cookie", authCookie(10))
      .send({ attribute: "size", name: "M", isActive: true });
    expect(createRes.status).toBe(201);
    expect(prismaMock.variantOption.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: 7,
          attribute: "size",
          slug: "m",
        }),
      }),
    );

    prismaMock.variantOption.findFirst.mockResolvedValueOnce({ id: 3 });
    const dupRes = await request(app)
      .post("/api/shop/variants/options")
      .set("Cookie", authCookie(10))
      .send({ attribute: "size", name: "M" });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.message).toBe(
      "This option already exists for this attribute.",
    );
  });

  it("updates option name/isActive only and enforces tenant scope", async () => {
    mockAuthed(makeShopUser());
    prismaMock.variantOption.findFirst.mockResolvedValue({ id: 2 });
    prismaMock.variantOption.update.mockResolvedValue({
      id: 2,
      shopId: 7,
      attribute: "color",
      name: "Navy",
      slug: "blue",
      isActive: false,
    });

    const res = await request(app)
      .put("/api/shop/variants/options/2")
      .set("Cookie", authCookie(10))
      .send({ name: "Navy", isActive: false, attribute: "size", slug: "hack" });

    expect(res.status).toBe(200);
    const updateArg = prismaMock.variantOption.update.mock.calls[0][0];
    expect(updateArg.data).toEqual({ name: "Navy", isActive: false });
  });

  it("returns 404 for cross-shop option delete and forbids missing permission", async () => {
    mockAuthed(makeShopUser());
    prismaMock.variantOption.findFirst.mockResolvedValue(null);
    const notFound = await request(app)
      .delete("/api/shop/variants/options/99")
      .set("Cookie", authCookie(10));
    expect(notFound.status).toBe(404);

    mockAuthed(makeShopUser({ permissions: { orders: ["read"] } }));
    const forbidden = await request(app)
      .post("/api/shop/variants/options")
      .set("Cookie", authCookie(10))
      .send({ attribute: "color", name: "Red" });
    expect(forbidden.status).toBe(403);
  });
});

describe("Product variants list", () => {
  it("returns scoped variants with counts", async () => {
    mockAuthed(makeShopUser());
    prismaMock.productVariant.findMany
      .mockResolvedValueOnce([
        {
          id: 1,
          productId: 10,
          size: "M",
          color: "Red",
          sku: "P-1",
          price: 100,
          stock: 0,
          updatedAt: new Date("2026-01-01T00:00:00Z"),
          product: {
            id: 10,
            name: "Polo",
            slug: "polo",
            isActive: true,
            isBlocked: false,
            currentPrice: 120,
          },
        },
      ])
      .mockResolvedValueOnce([
        { productId: 10, stock: 0 },
        { productId: 10, stock: 5 },
      ]);

    const res = await request(app)
      .get("/api/shop/variants/products?q=polo&productId=10")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(200);
    expect(prismaMock.productVariant.findMany.mock.calls[0][0].where).toEqual(
      expect.objectContaining({
        product: { shopId: 7 },
        productId: 10,
      }),
    );
    expect(res.body.data.counts).toEqual({
      totalVariants: 2,
      variantProducts: 1,
      outOfStockVariants: 1,
      totalVariantStock: 5,
    });
    expect(res.body.data.items[0]).toMatchObject({
      productName: "Polo",
      parentPrice: 120,
      stock: 0,
    });
  });
});

describe("Default catalog seeding and super catalog options", () => {
  it("seeds default sections/options when super admin creates shop", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.shop.findFirst = vi.fn().mockResolvedValue(null);
    prismaMock.shop.findUnique = vi.fn().mockResolvedValue(null);

    const res = await request(app)
      .post("/api/admin/super/shops")
      .set("Cookie", authCookie(1))
      .send({ name: "New Shop", status: "active", division: "Chattogram" });

    expect(res.status).toBe(201);
    expect(txMock.productSection.createMany).not.toHaveBeenCalled();
    expect(txMock.variantOption.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skipDuplicates: true,
        data: expect.arrayContaining([
          expect.objectContaining({ shopId: 77, attribute: "size", slug: "s" }),
          expect.objectContaining({
            shopId: 77,
            attribute: "color",
            slug: "red",
          }),
        ]),
      }),
    );
    expect(txMock.expenseHead.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skipDuplicates: true,
        data: expect.arrayContaining([
          expect.objectContaining({ shopId: 77, title: "Rent" }),
          expect.objectContaining({ shopId: 77, title: "Utilities" }),
          expect.objectContaining({ shopId: 77, title: "Marketing" }),
        ]),
      }),
    );
  });

  it("seeds default sections/options during registration", async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);
    prismaMock.role.findUnique.mockResolvedValue({
      id: 2,
      name: "shop_admin",
      scope: "shop",
    });

    const res = await request(app).post("/api/auth/register").send({
      shopName: "My Shop",
      name: "Owner",
      email: "owner@newshop.com",
      mobile: "01712345678",
      password: "password123",
    });

    expect(res.status).toBe(201);
    expect(txMock.productSection.createMany).not.toHaveBeenCalled();
    expect(txMock.variantOption.createMany).toHaveBeenCalled();
    expect(txMock.expenseHead.createMany).toHaveBeenCalled();
  });

  it("returns global taxonomy and shop variant options in super catalog-options", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.shop.findUnique.mockResolvedValue({ id: 7 });
    prismaMock.globalBrand.findMany.mockResolvedValue([
      { id: 1, name: "B", slug: "b" },
    ]);
    prismaMock.globalCategory.findMany.mockResolvedValue([
      { id: 2, name: "C", slug: "c", parentId: null },
    ]);
    prismaMock.globalProductSection.findMany.mockResolvedValue([
      { id: 3, name: "Flash Sale", slug: "flash-sale" },
    ]);
    prismaMock.variantOption.findMany
      .mockResolvedValueOnce([
        { id: 4, name: "S", slug: "s", attribute: "size" },
      ])
      .mockResolvedValueOnce([
        { id: 5, name: "Red", slug: "red", attribute: "color" },
      ]);

    const res = await request(app)
      .get("/api/admin/super/shops/7/catalog-options")
      .set("Cookie", authCookie(1));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      brands: [{ id: 1, name: "B", slug: "b" }],
      categories: [{ id: 2, name: "C", slug: "c", parentId: null }],
      sections: [{ id: 3, name: "Flash Sale", slug: "flash-sale" }],
      sizeOptions: [{ id: 4, name: "S", slug: "s", attribute: "size" }],
      colorOptions: [{ id: 5, name: "Red", slug: "red", attribute: "color" }],
    });
  });
});
