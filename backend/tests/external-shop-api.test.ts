import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

type SelectMap = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Simulate Prisma's `select` projection so private columns cannot leak. */
function applySelect(row: object, select: SelectMap): Record<string, unknown> {
  const source = row as Record<string, unknown>;
  const output: Record<string, unknown> = {};

  for (const [key, mode] of Object.entries(select)) {
    if (mode === false || mode === null || mode === undefined) continue;
    const value = source[key];

    if (isRecord(mode) && "select" in mode && isRecord(mode.select)) {
      const nested = mode.select;
      if (Array.isArray(value)) {
        output[key] = value.map((item: unknown) =>
          isRecord(item) ? applySelect(item, nested) : item,
        );
      } else if (isRecord(value)) {
        output[key] = applySelect(value, nested);
      } else {
        output[key] = value;
      }
    } else {
      output[key] = value;
    }
  }

  return output;
}

type ProductSeo = {
  metaTitle?: string;
  metaDescription?: string;
  keywords?: string;
};

type ProductRow = {
  id: number;
  shopId: number;
  name: string;
  slug: string;
  sku: string | null;
  badge: string | null;
  category: string;
  subcategory: string | null;
  brandName: string;
  section: string | null;
  shortDescription: string | null;
  description: string | null;
  currentPrice: number;
  regularPrice: number;
  discountPercent: number;
  inStock: boolean;
  stockQuantity: number;
  productType: string;
  sizeOptions: string[] | null;
  colorOptions: string[] | null;
  isFeatured: boolean;
  isFreeShipping: boolean;
  maxOrderQty: number | null;
  rank: number | null;
  images: string[];
  specifications: Array<{ key: string; value: string }> | null;
  seo: ProductSeo | null;
  createdAt: Date;
  updatedAt: Date;
  /**
   * Owner-only cost/stock-alert columns — projected only by the shop API key
   * authenticated listing, never by the public storefront.
   */
  buyingPrice: number;
  enableStockAlert: boolean;
  stockAlertQty: number | null;
  /** Internal / private columns — must never be projected externally. */
  isActive: boolean;
  isBlocked: boolean;
  orderFormConfig: { fields: string[] } | null;
  variants: Array<{
    id: number;
    size: string | null;
    color: string | null;
    sku: string | null;
    price: number;
    stock: number;
  }>;
};

const products: ProductRow[] = [
  {
    id: 101,
    shopId: 7,
    name: "Product A",
    slug: "product-a",
    sku: "SKU-A",
    badge: "Best Seller",
    category: "General",
    subcategory: "T-Shirts",
    brandName: "Brand A",
    section: "New Arrivals",
    shortDescription: "Soft cotton premium t-shirt.",
    description: "Long description for Product A with fabric and fit details.",
    currentPrice: 500,
    regularPrice: 600,
    discountPercent: 17,
    inStock: true,
    stockQuantity: 10,
    productType: "variant",
    sizeOptions: ["M", "L"],
    colorOptions: ["Red", "Blue"],
    isFeatured: true,
    isFreeShipping: false,
    maxOrderQty: null,
    rank: 1,
    images: ["/uploads/products/a-front.webp", "/uploads/products/a-back.webp"],
    specifications: [
      { key: "Material", value: "100% Cotton" },
      { key: "Wash Care", value: "Machine wash cold" },
    ],
    seo: {
      metaTitle: "Product A — Premium T-Shirt",
      metaDescription: "Buy Product A premium cotton t-shirt online.",
      keywords: "t-shirt, cotton, premium",
    },
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    updatedAt: new Date("2026-12-10T12:30:00.000Z"),
    buyingPrice: 250,
    enableStockAlert: true,
    stockAlertQty: 3,
    isActive: true,
    isBlocked: false,
    orderFormConfig: { fields: ["name", "phone", "address"] },
    variants: [
      { id: 1, size: "M", color: "Red", sku: "A-M-R", price: 0, stock: 4 },
      { id: 2, size: "L", color: "Blue", sku: "A-L-B", price: 550, stock: 6 },
    ],
  },
  {
    id: 102,
    shopId: 7,
    name: "Product B",
    slug: "product-b",
    sku: "SKU-B",
    badge: null,
    category: "General",
    subcategory: null,
    brandName: "Brand B",
    section: "Clearance",
    shortDescription: "Everyday basic tee.",
    description: "Long description for Product B.",
    currentPrice: 300,
    regularPrice: 300,
    discountPercent: 0,
    inStock: true,
    stockQuantity: 5,
    productType: "single",
    sizeOptions: null,
    colorOptions: null,
    isFeatured: false,
    isFreeShipping: true,
    maxOrderQty: 3,
    rank: 2,
    images: ["/uploads/products/b-front.webp"],
    specifications: null,
    seo: null,
    createdAt: new Date("2026-12-02T09:00:00.000Z"),
    updatedAt: new Date("2026-12-11T08:15:00.000Z"),
    buyingPrice: 150,
    enableStockAlert: false,
    stockAlertQty: null,
    isActive: true,
    isBlocked: false,
    orderFormConfig: null,
    variants: [],
  },
  {
    id: 999,
    shopId: 8,
    name: "Other Shop Product",
    slug: "other-shop-product",
    sku: "SKU-X",
    badge: null,
    category: "General",
    subcategory: null,
    brandName: "Brand X",
    section: null,
    shortDescription: null,
    description: null,
    currentPrice: 100,
    regularPrice: 100,
    discountPercent: 0,
    inStock: true,
    stockQuantity: 5,
    productType: "single",
    sizeOptions: null,
    colorOptions: null,
    isFeatured: false,
    isFreeShipping: false,
    maxOrderQty: null,
    rank: null,
    images: [],
    specifications: null,
    seo: null,
    createdAt: new Date("2026-12-03T09:00:00.000Z"),
    updatedAt: new Date("2026-12-11T09:00:00.000Z"),
    buyingPrice: 50,
    enableStockAlert: false,
    stockAlertQty: null,
    isActive: true,
    isBlocked: false,
    orderFormConfig: null,
    variants: [
      { id: 900, size: "M", color: "Red", sku: "X-M-R", price: 100, stock: 3 },
    ],
  },
];

const txMock = {
  product: { updateMany: vi.fn() },
  productVariant: { updateMany: vi.fn() },
  shop: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  order: { findUnique: vi.fn(), create: vi.fn() },
};

const prismaMock = {
  user: { findUnique: vi.fn(), findFirst: vi.fn() },
  shop: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  auditLog: { create: vi.fn() },
  product: { findMany: vi.fn(), count: vi.fn() },
  courierSettings: { findUnique: vi.fn() },
  orderSettings: { findUnique: vi.fn() },
  order: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
  },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

app.set("trust proxy", true);

const SHOP_ID = 7;
const OTHER_SHOP_ID = 8;
const SHOP_KEY = "dzk_live_shop7_secret_key_123456";
const OTHER_SHOP_KEY = "dzk_live_shop8_secret_key_654321";

const shop7 = {
  id: SHOP_ID,
  name: "Shop 7",
  slug: "shop-7",
  status: "active",
  apiKeyHash: hashKey(SHOP_KEY),
  apiKeyPreview: `dzk_live_••••${SHOP_KEY.slice(-6)}`,
  apiKeyUpdatedAt: new Date("2026-12-12T10:00:00.000Z"),
};

const shop8 = {
  ...shop7,
  id: OTHER_SHOP_ID,
  name: "Shop 8",
  slug: "shop-8",
  apiKeyHash: hashKey(OTHER_SHOP_KEY),
};

const courierSettings = {
  enabled: true,
  flatFeeEnabled: true,
  insideDhakaFee: 60,
  subDhakaFee: 100,
  outsideDhakaFee: 130,
  freeDeliveryAbove: 2000,
};

const orderSettings = {
  duplicateBlockEnabled: true,
  duplicateBlockMinutes: 15,
  deliveryInsideDhaka: 70,
  deliveryOutsideDhaka: 120,
  freeDeliveryAbove: 2000,
};

function authCookie(userId = 10): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeUser(overrides: {
  shopId?: number | null;
  roleName?: string;
  permissions?: Record<string, string[]>;
} = {}) {
  const shopId = overrides.shopId === undefined ? SHOP_ID : overrides.shopId;
  return {
    id: 10,
    email: "user@example.com",
    name: "Test User",
    status: "active",
    shopId,
    roleId: 3,
    role: {
      id: 3,
      name: overrides.roleName ?? "shop_admin",
      displayName: "Shop Admin",
      permissions: overrides.permissions ?? { settings: ["read", "update"] },
    },
    shop:
      shopId === null
        ? null
        : { id: shopId, name: `Shop ${shopId}`, slug: `shop-${shopId}`, status: "active" },
  };
}

function shopLookup(args: { where: { slug?: string; id?: number } }) {
  const slug = args.where.slug;
  if (slug === shop7.slug || args.where.id === SHOP_ID) return shop7;
  if (slug === shop8.slug || args.where.id === OTHER_SHOP_ID) return shop8;
  return null;
}

function productFilter(args: {
  where?: {
    id?: { in?: number[] };
    shopId?: number;
    isActive?: boolean;
    isBlocked?: boolean;
  };
  select: SelectMap;
}) {
  const where = args.where ?? {};
  return products
    .filter((product) => {
      if (where.shopId !== undefined && product.shopId !== where.shopId) return false;
      if (where.isActive === true && !product.isActive) return false;
      if (where.isBlocked === false && product.isBlocked) return false;
      if (where.id?.in && !where.id.in.includes(product.id)) return false;
      return true;
    })
    .map((product) => applySelect(product, args.select));
}

let orderIdCounter = 0;

function createdOrderFromData(args: { data: Record<string, unknown> }) {
  const data = args.data;
  orderIdCounter += 1;
  const itemLines = data.items as {
    create: Array<{
      productId: number;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
      variantId?: number | null;
      variantSize?: string | null;
      variantColor?: string | null;
      variantSku?: string | null;
    }>;
  };
  return {
    id: orderIdCounter,
    orderNumber: data.orderNumber,
    status: data.status,
    paymentStatus: data.paymentStatus,
    subtotal: data.subtotal,
    deliveryCharge: data.deliveryCharge,
    discount: data.discount,
    advance: data.advance,
    total: data.total,
    deliveryArea: data.deliveryArea,
    source: data.source,
    externalOrderId: data.externalOrderId,
    externalRemark: data.externalRemark,
    createdAt: new Date("2026-12-12T11:00:00.000Z"),
    items: itemLines.create.map((item, index) => ({ id: index + 1, ...item })),
  };
}

function primeDefaults() {
  orderIdCounter = 0;

  prismaMock.user.findUnique.mockResolvedValue(makeUser());
  prismaMock.user.findFirst.mockResolvedValue({ id: 1 });
  prismaMock.shop.findUnique.mockImplementation(shopLookup);
  prismaMock.shop.update.mockResolvedValue({ id: SHOP_ID });
  prismaMock.shop.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });

  prismaMock.product.findMany.mockImplementation(productFilter);
  prismaMock.product.count.mockResolvedValue(2);

  prismaMock.courierSettings.findUnique.mockResolvedValue(courierSettings);
  prismaMock.orderSettings.findUnique.mockResolvedValue(orderSettings);

  prismaMock.order.findFirst.mockResolvedValue(null);
  prismaMock.order.findUnique.mockResolvedValue(null);
  prismaMock.order.findMany.mockResolvedValue([]);
  prismaMock.order.count.mockResolvedValue(0);
  prismaMock.order.groupBy.mockResolvedValue([]);

  txMock.product.updateMany.mockResolvedValue({ count: 1 });
  txMock.productVariant.updateMany.mockResolvedValue({ count: 1 });
  txMock.shop.findUnique.mockResolvedValue({ orderFee: "2.50" });
  txMock.shop.updateMany.mockResolvedValue({ count: 1 });
  let seq = 0;
  txMock.shop.update.mockImplementation(async () => {
    seq += 1;
    return { lastOrderSeq: seq };
  });
  txMock.order.findUnique.mockResolvedValue(null);
  txMock.order.create.mockImplementation(createdOrderFromData);

  prismaMock.$transaction.mockImplementation((arg: unknown) => {
    if (Array.isArray(arg)) return Promise.all(arg);
    if (typeof arg === "function") {
      return (arg as (tx: typeof txMock) => unknown)(txMock);
    }
    return Promise.resolve(arg);
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  primeDefaults();
});

function orderRequestBody(overrides: Record<string, unknown> = {}) {
  return {
    customerName: "Rahim Ahmed",
    customerPhone: "01712345678",
    customerAddress: "12 Main Road, Dhaka",
    items: [{ productId: 101, quantity: 2, variantId: 2 }],
    externalOrderId: "WP-1001",
    remark: "Call before delivery",
    ...overrides,
  };
}

function postExternalOrder(
  body: Record<string, unknown>,
  path = `/s/${shop7.slug}/api/orders`,
) {
  return request(app).post(path).set("api-key", SHOP_KEY).send(body);
}

/* ================================================================
   Shop API key management
   ================================================================ */

describe("Shop API key management", () => {
  it("GET returns configured state without exposing the raw key", async () => {
    const res = await request(app)
      .get("/api/shop/settings/api-key")
      .set("Cookie", authCookie());

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      configured: true,
      preview: shop7.apiKeyPreview,
      updatedAt: shop7.apiKeyUpdatedAt.toISOString(),
    });
    expect(res.body.data).not.toHaveProperty("apiKey");
  });

  it("POST generates a hashed key, returns it once and audits generation", async () => {
    const res = await request(app)
      .post("/api/shop/settings/api-key")
      .set("Cookie", authCookie());

    expect(res.status).toBe(201);
    const { apiKey, preview } = res.body.data as {
      apiKey: string;
      preview: string;
    };

    expect(apiKey).toMatch(/^dzk_live_[0-9a-f]{48}$/);
    expect(preview).toBe(`dzk_live_••••${apiKey.slice(-6)}`);
    expect(preview).not.toContain(apiKey);

    expect(prismaMock.shop.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SHOP_ID },
        data: expect.objectContaining({
          apiKeyHash: hashKey(apiKey),
          apiKeyPreview: preview,
          apiKeyUpdatedAt: expect.any(Date),
        }),
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: SHOP_ID,
          action: "settings.api_key_generate",
        }),
      }),
    );
  });

  it("DELETE revokes the key and audits the revoke", async () => {
    const res = await request(app)
      .delete("/api/shop/settings/api-key")
      .set("Cookie", authCookie());

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ configured: false, preview: null });
    expect(prismaMock.shop.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SHOP_ID },
        data: expect.objectContaining({
          apiKeyHash: null,
          apiKeyPreview: null,
        }),
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: SHOP_ID,
          action: "settings.api_key_revoke",
        }),
      }),
    );
  });

  it("forbids super admins and users without settings:update", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ shopId: null, roleName: "super_admin", permissions: { "*": ["*"] } }),
    );
    const superRes = await request(app)
      .get("/api/shop/settings/api-key")
      .set("Cookie", authCookie());
    expect(superRes.status).toBe(403);

    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ permissions: { settings: ["read"] } }),
    );
    const readOnlyRes = await request(app)
      .post("/api/shop/settings/api-key")
      .set("Cookie", authCookie());
    expect(readOnlyRes.status).toBe(403);
    expect(prismaMock.shop.update).not.toHaveBeenCalled();
  });
});

/* ================================================================
   External product listing
   ================================================================ */

describe("External shop product API", () => {
  it("401 without a key, with a wrong key and with a cross-shop key", async () => {
    const missing = await request(app).get(`/s/${shop7.slug}/api/products`);
    expect(missing.status).toBe(401);
    expect(missing.body.message).toBe("Unauthorized");
    expect(prismaMock.shop.findUnique).not.toHaveBeenCalled();

    const wrong = await request(app)
      .get(`/s/${shop7.slug}/api/products`)
      .set("api-key", "dzk_live_wrong");
    expect(wrong.status).toBe(401);
    expect(wrong.body.message).toBe("Invalid API key.");

    const crossShop = await request(app)
      .get(`/s/${shop8.slug}/api/products`)
      .set("api-key", SHOP_KEY);
    expect(crossShop.status).toBe(401);
    expect(crossShop.body.message).toBe("Invalid API key.");

    // Hard cutover: numeric ID is treated as a slug literal, so /s/7/... does
    // NOT resolve shop #7 (slug "shop-7"). Unknown slug => same 401 as before.
    const numericId = await request(app)
      .get(`/s/${SHOP_ID}/api/products`)
      .set("api-key", SHOP_KEY);
    expect(numericId.status).toBe(401);
    expect(numericId.body.message).toBe("Invalid API key.");
    expect(prismaMock.shop.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: String(SHOP_ID) } }),
    );
  });

  it("rejects unsupported header names (x-api-key, client-api) with 401", async () => {
    const xApiKey = await request(app)
      .get(`/s/${shop7.slug}/api/products`)
      .set("x-api-key", SHOP_KEY);
    expect(xApiKey.status).toBe(401);
    expect(xApiKey.body.message).toBe("Unauthorized");

    const clientApi = await request(app)
      .get(`/s/${shop7.slug}/api/products`)
      .set("client-api", SHOP_KEY);
    expect(clientApi.status).toBe(401);
    expect(clientApi.body.message).toBe("Unauthorized");
  });

  it("403 for an inactive shop with a valid key", async () => {
    prismaMock.shop.findUnique.mockResolvedValue({
      ...shop7,
      status: "inactive",
    });

    const res = await request(app)
      .get(`/s/${shop7.slug}/api/products`)
      .set("api-key", SHOP_KEY);

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("This shop is currently inactive.");
  });

  it("normalizes shop slug (trim + lowercase) for external API auth", async () => {
    const res = await request(app)
      .get("/s/%20Shop-7%20/api/products")
      .set("api-key", SHOP_KEY);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(prismaMock.shop.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: "shop-7" } }),
    );
  });

  it("supports /products and /product, scopes to the shop and returns import fields", async () => {
    const plural = await request(app)
      .get(`/s/${shop7.slug}/api/products`)
      .set("api-key", SHOP_KEY);

    expect(plural.status).toBe(200);
    expect(plural.body.data).toMatchObject({ page: 1, limit: 50, total: 2 });
    expect(plural.body.data.items).toHaveLength(2);

    const [first, second] = plural.body.data.items as Array<
      Record<string, unknown>
    >;

    expect(first).toMatchObject({
      id: 101,
      name: "Product A",
      slug: "product-a",
      sku: "SKU-A",
      badge: "Best Seller",
      category: "General",
      subcategory: "T-Shirts",
      brandName: "Brand A",
      section: "New Arrivals",
      shortDescription: "Soft cotton premium t-shirt.",
      description:
        "Long description for Product A with fabric and fit details.",
      currentPrice: 500,
      regularPrice: 600,
      buyingPrice: 250,
      discountPercent: 17,
      inStock: true,
      stockQuantity: 10,
      enableStockAlert: true,
      stockAlertQty: 3,
      productType: "variant",
      sizeOptions: ["M", "L"],
      colorOptions: ["Red", "Blue"],
      isFeatured: true,
      isFreeShipping: false,
      maxOrderQty: null,
      rank: 1,
      images: [
        "/uploads/products/a-front.webp",
        "/uploads/products/a-back.webp",
      ],
      specifications: [
        { key: "Material", value: "100% Cotton" },
        { key: "Wash Care", value: "Machine wash cold" },
      ],
      seo: {
        metaTitle: "Product A — Premium T-Shirt",
        metaDescription: "Buy Product A premium cotton t-shirt online.",
        keywords: "t-shirt, cotton, premium",
      },
      createdAt: "2026-12-01T09:00:00.000Z",
      updatedAt: "2026-12-10T12:30:00.000Z",
      variants: [
        { id: 1, size: "M", color: "Red", sku: "A-M-R", price: 0, stock: 4 },
        { id: 2, size: "L", color: "Blue", sku: "A-L-B", price: 550, stock: 6 },
      ],
    });

    expect(second).toMatchObject({
      id: 102,
      badge: null,
      section: "Clearance",
      shortDescription: "Everyday basic tee.",
      currentPrice: 300,
      regularPrice: 300,
      buyingPrice: 150,
      inStock: true,
      stockQuantity: 5,
      enableStockAlert: false,
      stockAlertQty: null,
      productType: "single",
      sizeOptions: null,
      colorOptions: null,
      isFeatured: false,
      isFreeShipping: true,
      maxOrderQty: 3,
      rank: 2,
      specifications: null,
      seo: null,
      variants: [],
    });

    // The shop's own API key may see cost/stock-alert fields for its own import…
    for (const item of [first, second]) {
      expect(item).toHaveProperty("buyingPrice");
      expect(item).toHaveProperty("enableStockAlert");
      expect(item).toHaveProperty("stockAlertQty");
    }

    // …but internal flags must never leak.
    for (const item of [first, second]) {
      expect(item).not.toHaveProperty("isBlocked");
      expect(item).not.toHaveProperty("orderFormConfig");
      expect(item).not.toHaveProperty("isActive");
      expect(item).not.toHaveProperty("shopId");
    }

    const selectArg = prismaMock.product.findMany.mock.calls[0]?.[0] as {
      where: { shopId: number; isActive: boolean; isBlocked: boolean };
      select: SelectMap;
    };
    expect(selectArg.where).toMatchObject({
      shopId: SHOP_ID,
      isActive: true,
      isBlocked: false,
    });
    expect(selectArg.select).toMatchObject({
      id: true,
      name: true,
      slug: true,
      sku: true,
      badge: true,
      section: true,
      shortDescription: true,
      description: true,
      currentPrice: true,
      regularPrice: true,
      buyingPrice: true,
      stockQuantity: true,
      enableStockAlert: true,
      stockAlertQty: true,
      sizeOptions: true,
      colorOptions: true,
      isFeatured: true,
      isFreeShipping: true,
      maxOrderQty: true,
      rank: true,
      specifications: true,
      seo: true,
      createdAt: true,
      updatedAt: true,
      variants: {
        select: {
          id: true,
          size: true,
          color: true,
          sku: true,
          price: true,
          stock: true,
        },
      },
    });
    for (const omitted of [
      "isBlocked",
      "isActive",
      "shopId",
      "orderFormConfig",
    ]) {
      expect(selectArg.select).not.toHaveProperty(omitted);
    }

    const singular = await request(app)
      .get(`/s/${shop7.slug}/api/product`)
      .set("api-key", SHOP_KEY);
    expect(singular.status).toBe(200);
    expect(singular.body.data.items).toHaveLength(2);
    expect(singular.body.data.items[0]).toMatchObject({
      shortDescription: "Soft cotton premium t-shirt.",
      buyingPrice: 250,
      enableStockAlert: true,
      stockAlertQty: 3,
      specifications: [
        { key: "Material", value: "100% Cotton" },
        { key: "Wash Care", value: "Machine wash cold" },
      ],
    });
    expect(singular.body.data.items[0]).not.toHaveProperty("isBlocked");
    expect(singular.body.data.items[0]).not.toHaveProperty("orderFormConfig");
    expect(singular.body.data.items[0]).not.toHaveProperty("isActive");
    expect(singular.body.data.items[0]).not.toHaveProperty("shopId");
  });

  it("accepts a Bearer token and applies the search filter", async () => {
    const res = await request(app)
      .get(`/s/${shop7.slug}/api/products?q=SKU-A&limit=10`)
      .set("Authorization", `Bearer ${SHOP_KEY}`);

    expect(res.status).toBe(200);
    const args = prismaMock.product.findMany.mock.calls[0]?.[0] as {
      where: { OR?: unknown[] };
      take: number;
    };
    expect(args.take).toBe(10);
    expect(args.where.OR).toContainEqual({ name: { contains: "SKU-A" } });
    expect(args.where.OR).toContainEqual({ sku: { contains: "SKU-A" } });
    expect(args.where.OR).toContainEqual({ slug: { contains: "SKU-A" } });
  });
});

/* ================================================================
   External order creation
   ================================================================ */

describe("External shop order API", () => {
  it("normalizes +8801, 8801 and 01 mobile numbers", async () => {
    const phones = ["+8801712345678", "8801712345678", "01712345678"];
    for (const customerPhone of phones) {
      const res = await postExternalOrder(orderRequestBody({ customerPhone }));
      expect(res.status).toBe(201);
    }

    for (const call of txMock.order.create.mock.calls) {
      const args = call[0] as { data: { customerPhone: string } };
      expect(args.data.customerPhone).toBe("01712345678");
    }
  });

  it("uses DB prices, computes CourierSettings delivery and ignores spoofed money fields", async () => {
    const res = await postExternalOrder(
      orderRequestBody({
        items: [{ productId: 101, quantity: 2, variantId: 2 }],
        unitPrice: 1,
        price: 1,
        subtotal: 1,
        total: 1,
        shopId: 999,
        status: "paid",
      }),
    );

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      subtotal: 1100,
      deliveryCharge: 60,
      discount: 0,
      advance: 0,
      total: 1160,
      status: "pending",
      paymentStatus: "unpaid",
      source: "wordpress",
      externalOrderId: "WP-1001",
      remark: "Call before delivery",
    });

    const createArg = txMock.order.create.mock.calls[0]?.[0] as {
      data: {
        subtotal: number;
        total: number;
        shopId: number;
        items: {
          create: Array<{ unitPrice: number; quantity: number; lineTotal: number }>;
        };
      };
    };
    expect(createArg.data.shopId).toBe(SHOP_ID);
    expect(createArg.data.subtotal).toBe(1100);
    expect(createArg.data.total).toBe(1160);
    expect(createArg.data.items.create[0]).toMatchObject({
      unitPrice: 550,
      quantity: 2,
      lineTotal: 1100,
    });
  });

  it("atomically decrements variant stock and charges the shop order fee", async () => {
    const res = await postExternalOrder(orderRequestBody());

    expect(res.status).toBe(201);
    expect(txMock.productVariant.updateMany).toHaveBeenCalledWith({
      where: { id: 2, productId: 101, stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });
    expect(txMock.product.updateMany).not.toHaveBeenCalled();
    expect(txMock.shop.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: SHOP_ID }),
        data: { accountBalance: { decrement: expect.anything() } },
      }),
    );

    const createArg = txMock.order.create.mock.calls[0]?.[0] as {
      data: { orderFee: unknown };
    };
    expect(String(createArg.data.orderFee)).toBe("2.5");
  });

  it("saves non-unique externalOrderId/remark and allows repeats + /order singular", async () => {
    const first = await postExternalOrder(orderRequestBody());
    const second = await postExternalOrder(
      orderRequestBody(),
      `/s/${shop7.slug}/api/order`,
    );

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.data.externalOrderId).toBe("WP-1001");
    expect(second.body.data.externalOrderId).toBe("WP-1001");

    for (const call of txMock.order.create.mock.calls) {
      const args = call[0] as {
        data: { externalOrderId: string; externalRemark: string };
      };
      expect(args.data.externalOrderId).toBe("WP-1001");
      expect(args.data.externalRemark).toBe("Call before delivery");
    }
  });

  it("keeps external_order_id non-unique in the Prisma schema", () => {
    const schema = readFileSync(
      new URL("../prisma/schema.prisma", import.meta.url),
      "utf8",
    );
    const orderBlock = schema.slice(
      schema.indexOf("model Order {"),
      schema.indexOf("model LandingPage {"),
    );
    const externalIdLine = orderBlock
      .split("\n")
      .find((line) => line.trim().startsWith("externalOrderId "));

    expect(externalIdLine).toBeDefined();
    expect(externalIdLine).not.toContain("@unique");
    expect(orderBlock).toContain("@@index([shopId, externalOrderId])");
  });

  it("auto-suspends the shop and returns 422 on insufficient balance", async () => {
    txMock.shop.updateMany.mockResolvedValue({ count: 0 });
    txMock.shop.findUnique.mockResolvedValue({ orderFee: "2.00" });
    prismaMock.shop.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.user.findFirst.mockResolvedValue({ id: 1 });

    const res = await postExternalOrder(orderRequestBody());

    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      success: false,
      message: "Insufficient shop balance.",
    });
    expect(txMock.order.create).not.toHaveBeenCalled();
    expect(prismaMock.shop.updateMany).toHaveBeenCalledWith({
      where: { id: SHOP_ID, status: "active" },
      data: { status: "inactive" },
    });
  });

  it("rejects a productId that belongs to another shop with 422", async () => {
    const res = await postExternalOrder(
      orderRequestBody({
        items: [
          { productId: 101, quantity: 1 },
          { productId: 999, quantity: 1 },
        ],
      }),
    );

    expect(res.status).toBe(422);
    expect(res.body.errors.items).toBe(
      "One or more products are unavailable for this shop.",
    );
    expect(txMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects discount/advance above the computed amount and enforces maxOrderQty", async () => {
    const bigDiscount = await postExternalOrder(
      orderRequestBody({ discount: 5000 }),
    );
    expect(bigDiscount.status).toBe(422);
    expect(bigDiscount.body.errors.discount).toMatch(/cannot exceed/i);

    const bigAdvance = await postExternalOrder(
      orderRequestBody({ advance: 9999 }),
    );
    expect(bigAdvance.status).toBe(422);
    expect(bigAdvance.body.errors.advance).toMatch(/cannot exceed/i);

    const overMax = await postExternalOrder(
      orderRequestBody({ items: [{ productId: 102, quantity: 4 }] }),
    );
    expect(overMax.status).toBe(422);
    expect(overMax.body.errors.items).toMatch(/Only 3 units/i);
  });

  it("keeps two distinct variants of the same product as separate lines; variant price 0 falls back to parent currentPrice", async () => {
    const res = await postExternalOrder(
      orderRequestBody({
        items: [
          { productId: 101, quantity: 1, variantId: 1 },
          { productId: 101, quantity: 2, variantId: 2 },
        ],
      }),
    );

    expect(res.status).toBe(201);
    // Variant 1 price is 0 -> falls back to parent product.currentPrice (500). Variant 2 uses its own 550.
    expect(res.body.data).toMatchObject({
      subtotal: 1600,
      deliveryCharge: 60,
      total: 1660,
    });
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.items).toEqual([
      {
        id: 1,
        productId: 101,
        quantity: 1,
        unitPrice: 500,
        lineTotal: 500,
        variantId: 1,
        variantSize: "M",
        variantColor: "Red",
        variantSku: "A-M-R",
      },
      {
        id: 2,
        productId: 101,
        quantity: 2,
        unitPrice: 550,
        lineTotal: 1100,
        variantId: 2,
        variantSize: "L",
        variantColor: "Blue",
        variantSku: "A-L-B",
      },
    ]);

    const findManyArg = prismaMock.product.findMany.mock.calls.find(
      (call) =>
        (call[0] as { select?: SelectMap }).select?.variants !== undefined,
    )?.[0] as { where: { id: { in: number[] } }; select: SelectMap };
    expect(findManyArg.where.id.in).toEqual([101]);
    expect(findManyArg.select).toMatchObject({
      productType: true,
      variants: {
        select: {
          id: true,
          size: true,
          color: true,
          sku: true,
          price: true,
          stock: true,
        },
      },
    });

    expect(txMock.productVariant.updateMany).toHaveBeenCalledTimes(2);
    expect(txMock.productVariant.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 1, productId: 101, stock: { gte: 1 } },
      data: { stock: { decrement: 1 } },
    });
    expect(txMock.productVariant.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 2, productId: 101, stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });
    expect(txMock.product.updateMany).not.toHaveBeenCalled();

    const createArg = txMock.order.create.mock.calls[0]?.[0] as {
      data: { items: { create: Array<Record<string, unknown>> } };
    };
    expect(createArg.data.items.create).toEqual([
      {
        productId: 101,
        quantity: 1,
        unitPrice: 500,
        lineTotal: 500,
        variantId: 1,
        variantSize: "M",
        variantColor: "Red",
        variantSku: "A-M-R",
      },
      {
        productId: 101,
        quantity: 2,
        unitPrice: 550,
        lineTotal: 1100,
        variantId: 2,
        variantSize: "L",
        variantColor: "Blue",
        variantSku: "A-L-B",
      },
    ]);
  });

  it("merges duplicate (productId, variantId) lines into one stock reservation", async () => {
    const res = await postExternalOrder(
      orderRequestBody({
        items: [
          { productId: 101, quantity: 1, variantId: 2 },
          { productId: 101, quantity: 2, variantId: 2 },
        ],
      }),
    );

    expect(res.status).toBe(201);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({
      quantity: 3,
      unitPrice: 550,
      lineTotal: 1650,
      variantId: 2,
    });
    expect(txMock.productVariant.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.productVariant.updateMany).toHaveBeenCalledWith({
      where: { id: 2, productId: 101, stock: { gte: 3 } },
      data: { stock: { decrement: 3 } },
    });
  });

  it("requires variantId for variant products (missing, null or empty)", async () => {
    for (const variantId of [undefined, null, ""]) {
      const item: Record<string, unknown> = { productId: 101, quantity: 1 };
      if (variantId !== undefined) item.variantId = variantId;
      const res = await postExternalOrder(orderRequestBody({ items: [item] }));
      expect(res.status).toBe(422);
      expect(res.body.errors.items).toBe("Select a variant for Product A.");
    }
    expect(txMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects unknown, cross-product and cross-shop variantIds with 422", async () => {
    for (const [productId, variantId, expectedMessage] of [
      [101, 99, "Selected variant is unavailable for Product A."],
      [102, 1, "Product B does not have variants."],
      [101, 900, "Selected variant is unavailable for Product A."],
    ] as const) {
      const res = await postExternalOrder(
        orderRequestBody({
          items: [{ productId, quantity: 1, variantId }],
        }),
      );
      expect(res.status).toBe(422);
      expect(res.body.errors.items).toBe(expectedMessage);
    }
    expect(txMock.productVariant.updateMany).not.toHaveBeenCalled();
    expect(txMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects a variantId on a single product with 422", async () => {
    const res = await postExternalOrder(
      orderRequestBody({ items: [{ productId: 102, quantity: 1, variantId: 1 }] }),
    );

    expect(res.status).toBe(422);
    expect(res.body.errors.items).toBe("Product B does not have variants.");
    expect(txMock.order.create).not.toHaveBeenCalled();
  });

  it("returns 422 when variant stock is insufficient", async () => {
    txMock.productVariant.updateMany.mockResolvedValue({ count: 0 });

    const res = await postExternalOrder(
      orderRequestBody({ items: [{ productId: 101, quantity: 5, variantId: 1 }] }),
    );

    expect(res.status).toBe(422);
    expect(res.body.errors.items).toBe("Insufficient stock for Product A.");
    expect(txMock.order.create).not.toHaveBeenCalled();
  });

  it("enforces maxOrderQty across summed quantities of multiple variants", async () => {
    products[0].maxOrderQty = 3;
    try {
      const res = await postExternalOrder(
        orderRequestBody({
          items: [
            { productId: 101, quantity: 2, variantId: 1 },
            { productId: 101, quantity: 2, variantId: 2 },
          ],
        }),
      );

      expect(res.status).toBe(422);
      expect(res.body.errors.items).toMatch(/Only 3 units/i);
      expect(txMock.order.create).not.toHaveBeenCalled();
    } finally {
      products[0].maxOrderQty = null;
    }
  });

  it("keeps single-product orders reserving product.stockQuantity with null variant snapshot", async () => {
    const res = await postExternalOrder(
      orderRequestBody({ items: [{ productId: 102, quantity: 1 }] }),
    );

    expect(res.status).toBe(201);
    expect(txMock.product.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 102,
          shopId: SHOP_ID,
          stockQuantity: { gte: 1 },
        }),
        data: { stockQuantity: { decrement: 1 } },
      }),
    );
    expect(txMock.productVariant.updateMany).not.toHaveBeenCalled();
    expect(res.body.data.items[0]).toMatchObject({
      productId: 102,
      unitPrice: 300,
      lineTotal: 300,
      variantId: null,
      variantSize: null,
      variantColor: null,
      variantSku: null,
    });
  });
});

/* ================================================================
   Admin order visibility
   ================================================================ */

describe("Admin orders expose external references", () => {
  const listRow = {
    id: 91,
    orderNumber: "700001",
    customerName: "Rahim Ahmed",
    customerPhone: "01712345678",
    deliveryArea: "Inside Dhaka",
    customerAddress: "12 Main Road, Dhaka",
    total: 1060,
    advance: 0,
    status: "pending",
    paymentStatus: "unpaid",
    paymentMethod: "cod",
    source: "wordpress",
    externalOrderId: "WP-1001",
    externalRemark: "Call before delivery",
    shopId: SHOP_ID,
    createdAt: new Date("2026-12-12T11:00:00.000Z"),
    _count: { items: 1 },
    shipments: [],
  };

  it("listOrders returns source/externalOrderId/externalRemark and searches by external fields", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ permissions: { orders: ["read"] } }),
    );
    prismaMock.order.findMany
      .mockResolvedValueOnce([listRow])
      .mockResolvedValueOnce([{ deliveryArea: "Inside Dhaka" }]);
    prismaMock.order.count.mockResolvedValue(1);
    prismaMock.order.groupBy.mockResolvedValue([
      { status: "pending", _count: { _all: 1 }, _sum: { total: 1060 } },
    ]);

    const res = await request(app)
      .get("/api/shop/orders?q=WP-1001")
      .set("Cookie", authCookie());

    expect(res.status).toBe(200);
    expect(res.body.data.items[0]).toMatchObject({
      source: "wordpress",
      externalOrderId: "WP-1001",
      externalRemark: "Call before delivery",
    });

    const args = prismaMock.order.findMany.mock.calls[0]?.[0] as {
      select: SelectMap;
      where: { OR: unknown[] };
    };
    expect(args.select).toMatchObject({
      source: true,
      externalOrderId: true,
      externalRemark: true,
    });
    expect(args.where.OR).toContainEqual({
      externalOrderId: { contains: "WP-1001" },
    });
    expect(args.where.OR).toContainEqual({
      externalRemark: { contains: "WP-1001" },
    });
  });

  it("getOrderById returns externalOrderId and externalRemark", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ permissions: { orders: ["read"] } }),
    );
    prismaMock.order.findFirst.mockResolvedValue({
      ...listRow,
      notes: null,
      deliveryCharge: 60,
      subtotal: 1000,
      discount: 0,
      courier: null,
      courierNote: null,
      assignedToId: null,
      assignedTo: null,
      shop: { id: SHOP_ID, name: "Shop 7", slug: "shop-7" },
      shipments: [],
      items: [
        {
          id: 1,
          productId: 101,
          quantity: 2,
          unitPrice: 500,
          lineTotal: 1000,
          product: { name: "Product A", slug: "product-a", images: ["/a.jpg"] },
        },
      ],
    });

    const res = await request(app)
      .get("/api/shop/orders/91")
      .set("Cookie", authCookie());

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      externalOrderId: "WP-1001",
      externalRemark: "Call before delivery",
      source: "wordpress",
    });
  });
});
