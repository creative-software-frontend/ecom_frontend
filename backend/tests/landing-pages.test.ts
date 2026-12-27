import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

type LandingRow = {
  id: number;
  shopId: number;
  productId: number | null;
  title: string;
  template: string;
  status: string;
  isPrimary: boolean;
  config: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
  product: {
    id: number;
    name: string;
    slug: string;
    currentPrice: number;
    regularPrice: number;
    inStock: boolean;
    isActive: boolean;
    isBlocked: boolean;
    images: string[];
  } | null;
};

const txMock = {
  shop: { create: vi.fn() },
  user: { create: vi.fn() },
  landingPage: {
    create: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    update: vi.fn(),
  },
  productSection: { createMany: vi.fn().mockResolvedValue({ count: 4 }) },
  variantOption: { createMany: vi.fn().mockResolvedValue({ count: 8 }) },
  expenseHead: { createMany: vi.fn().mockResolvedValue({ count: 3 }) },
};

const prismaMock = {
  user: { findUnique: vi.fn(), findFirst: vi.fn() },
  role: { findUnique: vi.fn() },
  shop: { create: vi.fn(), update: vi.fn() },
  platformSmsConfig: { findUnique: vi.fn().mockResolvedValue(null) },
  landingPage: {
    create: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  product: { findFirst: vi.fn(), findMany: vi.fn() },
  order: { groupBy: vi.fn(), findFirst: vi.fn() },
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
      permissions: overrides?.permissions ?? { pages: ["read", "create", "update", "delete"] },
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
    role: { id: 1, name: "super_admin", displayName: "Super Admin", permissions: { "*": ["*"] } },
    shop: null,
  };
}

const sampleProduct = {
  id: 55,
  name: "Herbal Oil",
  slug: "herbal-oil",
  currentPrice: 900,
  regularPrice: 1200,
  inStock: true,
  isActive: true,
  isBlocked: false,
  images: ["/uploads/products/a.webp"],
};

function makeLandingRow(overrides: Partial<LandingRow> = {}): LandingRow {
  return {
    id: 101,
    shopId: 7,
    productId: 55,
    title: "Landing A",
    template: "classic-cod",
    status: "published",
    isPrimary: true,
    config: {
      accentColor: null,
      hero: { badge: "", headline: "H", subheadline: "S", ctaText: "অর্ডার করুন", heroImageUrl: null },
      benefits: { enabled: true, title: "কেন আমাদের পণ্যটি সেরা?", items: [] },
      gallery: { enabled: true, title: "পণ্যের ছবি", images: [] },
      reviews: { enabled: true, title: "ক্রেতাদের মতামত", items: [] },
      faq: { enabled: true, title: "সাধারণ জিজ্ঞাসা", items: [] },
      orderSection: { title: "", subtitle: "", orderNote: "", ctaLabel: "অর্ডার নিশ্চিত করুন" },
      contactBar: { showCallButton: true, showWhatsappButton: true },
    },
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    product: sampleProduct,
    ...overrides,
  };
}

function mockAuthed(user: ReturnType<typeof makeShopUser> | ReturnType<typeof makeSuperAdmin>) {
  prismaMock.user.findUnique.mockResolvedValue(user);
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation(async (arg: unknown) => {
    if (typeof arg === "function") return (arg as (tx: typeof txMock) => unknown)(txMock);
    return Promise.all(arg as Promise<unknown>[]);
  });
  txMock.landingPage.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    ...makeLandingRow(),
    ...data,
    id: 201,
    product: sampleProduct,
  }));
  txMock.landingPage.findFirst.mockResolvedValue(null);
  txMock.landingPage.updateMany.mockResolvedValue({ count: 1 });
  txMock.landingPage.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    ...makeLandingRow(),
    ...data,
  }));
});

describe("Default landing page creation", () => {
  it("creates a default draft landing page when super admin creates a shop", async () => {
    mockAuthed(makeSuperAdmin());
    (prismaMock as Record<string, unknown>).shop = {
      ...(prismaMock.shop as object),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
    };
    txMock.shop.create = vi.fn().mockResolvedValue({
      id: 77,
      name: "New Shop",
      slug: "new-shop",
      status: "active",
      division: "Chattogram",
      ownerName: null,
      mobile: null,
      address: null,
      trialEndsAt: null,
      expiryDate: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      accountBalance: 0,
      smsBalance: 0,
      orderFee: 2,
    });
    txMock.landingPage.create = vi.fn().mockResolvedValue({ id: 501 });

    const res = await request(app)
      .post("/api/admin/super/shops")
      .set("Cookie", authCookie(1))
      .send({ name: "New Shop", status: "active", division: "Chattogram" });

    expect(res.status).toBe(201);
    expect(txMock.landingPage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: 77,
          title: "Default Landing Page",
          template: "classic-cod",
          status: "draft",
          isPrimary: false,
          productId: null,
        }),
      }),
    );
  });

  it("creates a default draft landing page during self-registration", async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);
    prismaMock.role.findUnique.mockResolvedValue({ id: 2, name: "shop_admin", scope: "shop" });
    (prismaMock as Record<string, unknown>).shop = {
      ...(prismaMock.shop as object),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
    };
    txMock.shop.create = vi.fn().mockResolvedValue({ id: 88, name: "Reg Shop" });
    txMock.user.create = vi.fn().mockResolvedValue({
      id: 44,
      email: "owner@example.com",
      name: "Owner",
      status: "inactive",
      shopId: 88,
      roleId: 2,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      role: { id: 2, name: "shop_admin", displayName: "Shop Admin", permissions: {} },
      shop: { id: 88, name: "Reg Shop", slug: "reg-shop", status: "inactive", accountBalance: 0, smsBalance: 0, orderFee: 2 },
    });
    txMock.landingPage.create = vi.fn().mockResolvedValue({ id: 502 });

    const res = await request(app).post("/api/auth/register").send({
      shopName: "Reg Shop",
      name: "Owner",
      email: "owner@example.com",
      mobile: "01712345678",
      password: "password123",
    });

    expect(res.status).toBe(201);
    expect(txMock.landingPage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: 88,
          status: "draft",
          isPrimary: false,
          productId: null,
        }),
      }),
    );
  });
});

describe("Landing page admin API", () => {
  it("rejects unauthenticated and super-admin access (shop-scoped only)", async () => {
    const unauth = await request(app).get("/api/shop/landing-pages");
    expect(unauth.status).toBe(401);

    mockAuthed(makeSuperAdmin());
    const superRes = await request(app)
      .get("/api/shop/landing-pages")
      .set("Cookie", authCookie(1));
    expect(superRes.status).toBe(403);
  });

  it("enforces pages permission and tenant isolation", async () => {
    mockAuthed(makeShopUser({ permissions: { orders: ["read"] } }));
    const forbidden = await request(app)
      .get("/api/shop/landing-pages")
      .set("Cookie", authCookie(10));
    expect(forbidden.status).toBe(403);

    mockAuthed(makeShopUser({ shopId: 7 }));
    prismaMock.landingPage.findFirst.mockResolvedValue(null);
    const otherShop = await request(app)
      .get("/api/shop/landing-pages/999")
      .set("Cookie", authCookie(10));
    expect(otherShop.status).toBe(404);
    expect(prismaMock.landingPage.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 999, shopId: 7 } }),
    );
  });

  it("validates publish/product/image rules", async () => {
    mockAuthed(makeShopUser({ shopId: 7 }));
    prismaMock.product.findFirst.mockResolvedValue(null);

    const noProduct = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie(10))
      .send({ title: "Test", status: "published", productId: null, config: {} });
    expect(noProduct.status).toBe(422);
    expect(noProduct.body.errors.productId).toMatch(/product/i);

    const crossShop = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie(10))
      .send({ title: "Test", status: "draft", productId: 55, config: {} });
    expect(crossShop.status).toBe(422);
    expect(prismaMock.product.findFirst).toHaveBeenCalledWith({
      where: { id: 55, shopId: 7, isActive: true, isBlocked: false },
      select: { id: true },
    });

    const badImage = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie(10))
      .send({
        title: "Test",
        status: "draft",
        productId: null,
        config: { hero: { heroImageUrl: "https://evil.com/a.webp" } },
      });
    expect(badImage.status).toBe(422);

    prismaMock.product.findFirst.mockResolvedValue({ id: 55 });
    const okLocal = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie(10))
      .send({
        title: "Test",
        status: "draft",
        productId: 55,
        config: { hero: { heroImageUrl: "/uploads/landing/test.webp" } },
      });
    expect(okLocal.status).toBe(201);
  });

  it("sets primary on publish and supports explicit primary switch", async () => {
    mockAuthed(makeShopUser({ shopId: 7 }));
    prismaMock.product.findFirst.mockResolvedValue({ id: 55 });
    txMock.landingPage.findFirst.mockResolvedValueOnce(null);

    const created = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie(10))
      .send({ title: "Primary", status: "published", productId: 55, isPrimary: true, config: {} });
    expect(created.status).toBe(201);
    expect(txMock.landingPage.updateMany).toHaveBeenCalled();

    mockAuthed(makeShopUser({ shopId: 7 }));
    prismaMock.landingPage.findFirst.mockResolvedValue(makeLandingRow({ id: 101, status: "published", isPrimary: false }));
    prismaMock.product.findFirst.mockResolvedValue({ id: 55 });
    prismaMock.order.groupBy.mockResolvedValue([]);
    const primary = await request(app)
      .patch("/api/shop/landing-pages/101/primary")
      .set("Cookie", authCookie(10));
    expect(primary.status).toBe(200);
    expect(prismaMock.$transaction).toHaveBeenCalled();
  });
});

describe("Public storefront landing + order landing attribution", () => {
  it("resolves primary published landing and specific landing by id with tenant checks", async () => {
    prismaMock.shop = {
      ...prismaMock.shop,
      findFirst: vi.fn().mockResolvedValue({ id: 7, name: "Shop 7", slug: "shop-7", mobile: null, address: null }),
    } as never;
    (prismaMock as Record<string, unknown>).storeSettings = { findUnique: vi.fn().mockResolvedValue(null) };
    (prismaMock as Record<string, unknown>).storefrontSettings = { findUnique: vi.fn().mockResolvedValue(null) };
    (prismaMock as Record<string, unknown>).banner = { findMany: vi.fn().mockResolvedValue([]) };
    (prismaMock as Record<string, unknown>).courierSettings = { findUnique: vi.fn().mockResolvedValue(null) };
    (prismaMock as Record<string, unknown>).orderSettings = { findUnique: vi.fn().mockResolvedValue(null) };
    (prismaMock as Record<string, unknown>).marketingSettings = { findUnique: vi.fn().mockResolvedValue(null) };
    (prismaMock as Record<string, unknown>).page = { findMany: vi.fn().mockResolvedValue([]) };

    prismaMock.landingPage.findFirst.mockResolvedValueOnce({
      ...makeLandingRow(),
      product: { ...sampleProduct, description: null, reviews: [], variants: [], seo: null, specifications: null, shortDescription: null, badge: null, subcategory: null, productType: "single", sizeOptions: null, colorOptions: null, isFeatured: false, isFreeShipping: false, maxOrderQty: null, stockQuantity: 10, discountPercent: 0, category: "General", brandName: "Brand", orderFormConfig: null },
    });

    const landing = await request(app).get("/api/storefront/shop-7/landing");
    expect(landing.status).toBe(200);
    expect(landing.body.data.landingPage.id).toBe(101);
    expect(landing.body.data.product.buyingPrice).toBeUndefined();

    prismaMock.landingPage.findFirst.mockResolvedValueOnce(null);
    const missing = await request(app).get("/api/storefront/shop-7/landing/999");
    expect(missing.status).toBe(404);
  });

  it("accepts valid same-shop landingPageId and rejects cross-shop landingPageId on public order", async () => {
    // Valid case
    prismaMock.product.findMany.mockResolvedValue([
      { id: 55, name: "Herbal Oil", shopId: 7, currentPrice: 900, stockQuantity: 10, isFreeShipping: false, maxOrderQty: null, isActive: true, isBlocked: false, shop: { id: 7, status: "active" } },
    ]);
    (prismaMock as Record<string, unknown>).courierSettings = { findUnique: vi.fn().mockResolvedValue(null) };
    (prismaMock as Record<string, unknown>).orderSettings = { findUnique: vi.fn().mockResolvedValue({ duplicateBlockEnabled: false, deliveryInsideDhaka: 70, deliveryOutsideDhaka: 120, freeDeliveryAbove: 2000 }) };
    prismaMock.order.findFirst.mockResolvedValue(null);
    (prismaMock as Record<string, unknown>).coupon = { findUnique: vi.fn().mockResolvedValue(null) };
    prismaMock.landingPage.findFirst.mockResolvedValue({ id: 101 });
    txMock.product = { updateMany: vi.fn().mockResolvedValue({ count: 1 }) } as never;
    (txMock as Record<string, unknown>).coupon = { updateMany: vi.fn().mockResolvedValue({ count: 1 }) };
    (txMock as Record<string, unknown>).shop = {
      findUnique: vi.fn().mockResolvedValue({ orderFee: "2.00" }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({ lastOrderSeq: 1 }),
    };
    (txMock as Record<string, unknown>).order = {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        id: 1,
        orderNumber: "700001",
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        deliveryArea: data.deliveryArea,
        subtotal: data.subtotal,
        deliveryCharge: data.deliveryCharge,
        discount: data.discount,
        total: data.total,
        status: data.status,
        paymentStatus: data.paymentStatus,
        paymentMethod: data.paymentMethod,
        source: data.source,
        shopId: data.shopId,
        landingPageId: data.landingPageId,
      })),
    };

    const ok = await request(app).post("/api/orders").set("X-Forwarded-For", "203.0.113.88").send({
      customerName: "Rahim",
      customerPhone: "01712345678",
      customerAddress: "Dhaka address",
      deliveryArea: "Inside Dhaka",
      items: [{ productId: 55, quantity: 1 }],
      landingPageId: 101,
    });
    expect(ok.status).toBe(201);
    expect(prismaMock.landingPage.findFirst).toHaveBeenCalledWith({
      where: { id: 101, shopId: 7, status: "published" },
      select: { id: true },
    });
    const txOrderCreate = (txMock as Record<string, { create: ReturnType<typeof vi.fn> }>).order.create;
    expect(txOrderCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ landingPageId: 101 }),
      }),
    );

    prismaMock.landingPage.findFirst.mockResolvedValueOnce(null);
    const bad = await request(app).post("/api/orders").set("X-Forwarded-For", "203.0.113.89").send({
      customerName: "Rahim",
      customerPhone: "01712345678",
      customerAddress: "Dhaka address",
      deliveryArea: "Inside Dhaka",
      items: [{ productId: 55, quantity: 1 }],
      landingPageId: 999,
    });
    expect(bad.status).toBe(422);
    expect(bad.body.errors.landingPageId).toMatch(/invalid landing page/i);
  });
});

describe("Upload landing folder permission", () => {
  it("rejects landing upload without pages permission and allows with pages permission", async () => {
    mockAuthed(makeShopUser({ permissions: { products: ["create"] } }));
    const forbidden = await request(app)
      .post("/api/uploads?folder=landing")
      .set("Cookie", authCookie(10));
    expect(forbidden.status).toBe(403);

    mockAuthed(makeShopUser({ permissions: { pages: ["create"] } }));
    const allowed = await request(app)
      .post("/api/uploads?folder=landing")
      .set("Cookie", authCookie(10));
    // no file attached, but permission passed to controller which returns 422
    expect(allowed.status).toBe(422);
    expect(allowed.body.message).toMatch(/select an image file/i);
  });
});
