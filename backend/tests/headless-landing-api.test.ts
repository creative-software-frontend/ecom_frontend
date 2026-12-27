import { createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../generated/prisma/client.js";

type SelectMap = Record<string, unknown>;
type JsonObject = Record<string, unknown>;

type LandingSeoRow = {
  metaTitle: string;
  metaDescription: string;
  ogImageUrl: string | null;
};

type LandingRow = {
  id: number;
  shopId: number;
  productId: number | null;
  slug: string | null;
  productIdsJson: number[] | null;
  seoJson: LandingSeoRow | null;
  title: string;
  template: string;
  status: string;
  isPrimary: boolean;
  config: JsonObject;
  createdAt: Date;
  updatedAt: Date;
};

type ProductRow = {
  id: number;
  shopId: number;
  name: string;
  slug: string;
  currentPrice: number;
  regularPrice: number;
  buyingPrice: number;
  inStock: boolean;
  isActive: boolean;
  isBlocked: boolean;
  isPublic: boolean;
  stockQuantity: number;
  images: string[];
  variants: Array<{
    id: number;
    size: string | null;
    color: string | null;
    price: number;
    stock: number;
  }>;
};

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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

const SHOP_ID = 7;
const OTHER_SHOP_ID = 8;
const SHOP_KEY = "dzk_live_headless_shop7_key_123456";
const OTHER_SHOP_KEY = "dzk_live_headless_shop8_key_654321";

const shop7 = {
  id: SHOP_ID,
  name: "Shop 7",
  slug: "shop-7",
  status: "active",
  mobile: "01710000000",
  address: "Dhaka",
  apiKeyHash: hashKey(SHOP_KEY),
  lastOrderSeq: 0,
  orderFee: "2.00",
  accountBalance: 5000,
};

const shop8 = {
  ...shop7,
  id: OTHER_SHOP_ID,
  name: "Shop 8",
  slug: "shop-8",
  apiKeyHash: hashKey(OTHER_SHOP_KEY),
  lastOrderSeq: 0,
};

const products: ProductRow[] = [
  {
    id: 55,
    shopId: SHOP_ID,
    name: "Herbal Oil",
    slug: "herbal-oil",
    currentPrice: 900,
    regularPrice: 1200,
    buyingPrice: 400,
    inStock: true,
    isActive: true,
    isBlocked: false,
    isPublic: true,
    stockQuantity: 20,
    images: ["/uploads/products/oil.webp"],
    variants: [{ id: 551, size: "100ml", color: null, price: 900, stock: 10 }],
  },
  {
    id: 56,
    shopId: SHOP_ID,
    name: "Herbal Soap",
    slug: "herbal-soap",
    currentPrice: 250,
    regularPrice: 300,
    buyingPrice: 100,
    inStock: true,
    isActive: true,
    isBlocked: false,
    isPublic: true,
    stockQuantity: 30,
    images: ["/uploads/products/soap.webp"],
    variants: [],
  },
  {
    id: 57,
    shopId: SHOP_ID,
    name: "Blocked Item",
    slug: "blocked-item",
    currentPrice: 100,
    regularPrice: 100,
    buyingPrice: 20,
    inStock: true,
    isActive: true,
    isBlocked: true,
    isPublic: true,
    stockQuantity: 5,
    images: [],
    variants: [],
  },
  {
    id: 99,
    shopId: OTHER_SHOP_ID,
    name: "Other Shop Item",
    slug: "other-shop-item",
    currentPrice: 500,
    regularPrice: 500,
    buyingPrice: 200,
    inStock: true,
    isActive: true,
    isBlocked: false,
    isPublic: true,
    stockQuantity: 5,
    images: [],
    variants: [],
  },
];

const defaultConfig: JsonObject = {
  accentColor: null,
  hero: {
    badge: "",
    headline: "Default Hero",
    subheadline: "",
    ctaText: "অর্ডার করুন",
    heroImageUrl: null,
  },
  benefits: {
    enabled: true,
    title: "কেন আমাদের পণ্যটি সেরা?",
    items: [{ title: "Natural", description: "Pure" }],
  },
  gallery: { enabled: false, title: "পণ্যের ছবি", images: [] },
  reviews: { enabled: true, title: "ক্রেতাদের মতামত", items: [] },
  faq: { enabled: true, title: "সাধারণ জিজ্ঞাসা", items: [] },
  orderSection: {
    title: "",
    subtitle: "",
    orderNote: "",
    ctaLabel: "অর্ডার নিশ্চিত করুন",
  },
  contactBar: { showCallButton: true, showWhatsappButton: true },
};

let landingRows: LandingRow[] = [];
let placedOrders: Array<{
  id: number;
  shopId: number;
  landingPageId: number | null;
  status: string;
}> = [];
let nextLandingId = 1000;
let nextOrderId = 1;

function makeLanding(overrides: Partial<LandingRow> = {}): LandingRow {
  return {
    id: nextLandingId++,
    shopId: SHOP_ID,
    productId: 55,
    slug: null,
    productIdsJson: null,
    seoJson: null,
    title: "Legacy Landing",
    template: "classic-cod",
    status: "published",
    isPrimary: true,
    config: structuredClone(defaultConfig),
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

const txMock = {
  landingPage: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  product: { updateMany: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  productVariant: { updateMany: vi.fn() },
  shop: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  user: { create: vi.fn() },
  productSection: { createMany: vi.fn() },
  variantOption: { createMany: vi.fn() },
  expenseHead: { createMany: vi.fn() },
  order: { findUnique: vi.fn(), create: vi.fn() },
};

const prismaMock = {
  user: { findUnique: vi.fn(), findFirst: vi.fn() },
  role: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  auditLog: { create: vi.fn() },
  landingPage: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  product: { findMany: vi.fn(), findFirst: vi.fn() },
  storeSettings: { findUnique: vi.fn() },
  storefrontSettings: { findUnique: vi.fn() },
  banner: { findMany: vi.fn() },
  courierSettings: { findUnique: vi.fn() },
  orderSettings: { findUnique: vi.fn() },
  marketingSettings: { findUnique: vi.fn() },
  page: { findMany: vi.fn() },
  order: { groupBy: vi.fn(), create: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

function authCookie(): string {
  const token = jwt.sign({ id: 10 }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const adminUser = {
  id: 10,
  email: "owner@shop-7.com",
  name: "Owner",
  status: "active",
  shopId: SHOP_ID,
  roleId: 2,
  role: {
    id: 2,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { pages: ["read", "create", "update", "delete"] },
  },
  shop: { id: SHOP_ID, name: "Shop 7", slug: "shop-7", status: "active" },
};

function matchesId(value: unknown, id: number): boolean {
  if (typeof value === "number") return value === id;
  if (isRecord(value) && "not" in value) return id !== value.not;
  return true;
}

function filterLandings(where: Record<string, unknown> = {}): LandingRow[] {
  return landingRows.filter((row) => {
    if (where.shopId !== undefined && row.shopId !== where.shopId) return false;
    if (where.status !== undefined && row.status !== where.status) return false;
    if (where.isPrimary !== undefined && row.isPrimary !== where.isPrimary) return false;
    if (where.id !== undefined && !matchesId(where.id, row.id)) return false;
    if (where.slug !== undefined && row.slug !== where.slug) return false;
    return true;
  });
}

function sortLandings(rows: LandingRow[], orderBy?: unknown): LandingRow[] {
  if (!Array.isArray(orderBy)) return rows;
  return [...rows].sort((a, b) => {
    for (const clause of orderBy) {
      if (!isRecord(clause)) continue;
      const hasPrimary = clause.isPrimary === "desc";
      const hasUpdated = clause.updatedAt === "desc";
      if (hasPrimary && a.isPrimary !== b.isPrimary) {
        return a.isPrimary ? -1 : 1;
      }
      if (hasUpdated && a.updatedAt.getTime() !== b.updatedAt.getTime()) {
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      }
    }
    return 0;
  });
}

function filterProducts(where: Record<string, unknown> = {}): ProductRow[] {
  return products.filter((product) => {
    if (where.shopId !== undefined && product.shopId !== where.shopId) return false;
    if (where.isActive === true && !product.isActive) return false;
    if (where.isBlocked === false && product.isBlocked) return false;
    if (where.isPublic === true && !product.isPublic) return false;
    if (isRecord(where.id) && Array.isArray(where.id.in)) {
      if (!where.id.in.includes(product.id)) return false;
    } else if (typeof where.id === "number" && product.id !== where.id) {
      return false;
    }
    return true;
  });
}

function projectLanding(row: LandingRow, select?: SelectMap): Record<string, unknown> {
  const withProduct = {
    ...row,
    product:
      products.find(
        (product) => product.id === row.productId && product.shopId === row.shopId,
      ) ?? null,
  };
  return select ? applySelect(withProduct, select) : withProduct;
}

beforeEach(() => {
  vi.clearAllMocks();
  nextLandingId = 1000;
  nextOrderId = 1;
  landingRows = [makeLanding()];
  placedOrders = [];

  prismaMock.user.findUnique.mockResolvedValue(adminUser);
  prismaMock.user.findFirst.mockResolvedValue({ id: 1 });
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  prismaMock.shop.findUnique.mockImplementation((args: { where: { slug: string } }) =>
    args.where.slug === shop7.slug ? shop7 : args.where.slug === shop8.slug ? shop8 : null,
  );
  prismaMock.shop.findFirst.mockImplementation((args: { where: { slug: string } }) =>
    args.where.slug === shop7.slug ? shop7 : args.where.slug === shop8.slug ? shop8 : null,
  );
  prismaMock.shop.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.shop.update.mockResolvedValue({ lastOrderSeq: 1 });

  prismaMock.product.findFirst.mockImplementation((args: { where: Record<string, unknown> }) =>
    filterProducts(args.where)[0] ?? null,
  );
  prismaMock.product.findMany.mockImplementation((args: { where?: Record<string, unknown>; select: SelectMap }) =>
    filterProducts(args.where ?? {}).map((product) => applySelect(product, args.select)),
  );

  prismaMock.landingPage.findFirst.mockImplementation(
    (args: { where?: Record<string, unknown>; select: SelectMap; orderBy?: unknown }) =>
      sortLandings(filterLandings(args.where ?? {}), args.orderBy)[0]
        ? projectLanding(
            sortLandings(filterLandings(args.where ?? {}), args.orderBy)[0] as LandingRow,
            args.select,
          )
        : null,
  );
  prismaMock.landingPage.findMany.mockImplementation(
    (args: { where?: Record<string, unknown>; select: SelectMap; orderBy?: unknown }) =>
      sortLandings(filterLandings(args.where ?? {}), args.orderBy).map((row) =>
        projectLanding(row, args.select),
      ),
  );
  prismaMock.landingPage.create.mockImplementation(
    (args: { data: Record<string, unknown>; select: SelectMap }) => {
      const data = args.data;
      const row = makeLanding({
        shopId: data.shopId as number,
        productId: (data.productId as number | null) ?? null,
        slug: (data.slug as string | null) ?? null,
        productIdsJson: (data.productIdsJson as number[] | null) ?? null,
        seoJson: (data.seoJson as LandingSeoRow | null) ?? null,
        title: data.title as string,
        template: data.template as string,
        status: data.status as string,
        isPrimary: (data.isPrimary as boolean) ?? false,
        config: (data.config as JsonObject) ?? {},
      });
      landingRows.push(row);
      return projectLanding(row, args.select);
    },
  );
  prismaMock.landingPage.update.mockImplementation(
    (args: { where: { id: number }; data: Record<string, unknown>; select: SelectMap }) => {
      const row = landingRows.find((item) => item.id === args.where.id);
      if (!row) throw new Prisma.PrismaClientKnownRequestError("Not found", { code: "P2025", clientVersion: "7.10.1" });
      Object.assign(row, args.data, { updatedAt: new Date("2026-12-27T00:00:00.000Z") });
      return projectLanding(row, args.select);
    },
  );
  prismaMock.landingPage.updateMany.mockResolvedValue({ count: 1 });

  prismaMock.storeSettings.findUnique.mockResolvedValue(null);
  prismaMock.storefrontSettings.findUnique.mockResolvedValue(null);
  prismaMock.banner.findMany.mockResolvedValue([]);
  prismaMock.courierSettings.findUnique.mockResolvedValue({ enabled: false });
  prismaMock.orderSettings.findUnique.mockResolvedValue({
    deliveryInsideDhaka: 70,
    deliveryOutsideDhaka: 120,
    freeDeliveryAbove: 2000,
    statusSms: null,
  });
  prismaMock.marketingSettings.findUnique.mockResolvedValue(null);
  prismaMock.page.findMany.mockResolvedValue([]);

  prismaMock.order.groupBy.mockImplementation((args: {
    where: { shopId: number; landingPageId: { in: number[] }; status?: { not?: string } };
  }) => {
    const counts = new Map<number, number>();
    for (const order of placedOrders) {
      if (order.shopId !== args.where.shopId) continue;
      if (!args.where.landingPageId.in.includes(order.landingPageId ?? -1)) continue;
      if (args.where.status?.not && order.status === args.where.status.not) continue;
      if (order.landingPageId !== null) {
        counts.set(order.landingPageId, (counts.get(order.landingPageId) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).map(([landingPageId, count]) => ({
      landingPageId,
      _count: { _all: count },
    }));
  });

  txMock.landingPage.create.mockImplementation((args: { data: Record<string, unknown>; select: SelectMap }) =>
    prismaMock.landingPage.create(args),
  );
  txMock.landingPage.findFirst.mockImplementation((args: { where?: Record<string, unknown>; select: SelectMap }) =>
    prismaMock.landingPage.findFirst(args),
  );
  txMock.landingPage.update.mockImplementation((args: { where: { id: number }; data: Record<string, unknown>; select: SelectMap }) =>
    prismaMock.landingPage.update(args),
  );
  txMock.landingPage.updateMany.mockResolvedValue({ count: 1 });
  txMock.product.findMany.mockImplementation((args: { where?: Record<string, unknown>; select: SelectMap }) =>
    filterProducts(args.where ?? {}).map((product) => applySelect(product, args.select)),
  );
  txMock.product.updateMany.mockResolvedValue({ count: 1 });
  txMock.productVariant.updateMany.mockResolvedValue({ count: 1 });
  txMock.shop.findUnique.mockResolvedValue({ orderFee: "2.00" });
  txMock.shop.updateMany.mockResolvedValue({ count: 1 });
  txMock.shop.update.mockResolvedValue({ lastOrderSeq: nextOrderId });
  txMock.order.findUnique.mockResolvedValue(null);
  txMock.order.create.mockImplementation((args: { data: Record<string, unknown> }) => {
    const order = {
      id: nextOrderId++,
      orderNumber: `70000${nextOrderId}`,
      customerName: args.data.customerName,
      customerPhone: args.data.customerPhone,
      customerAddress: args.data.customerAddress,
      notes: args.data.notes,
      deliveryArea: args.data.deliveryArea,
      deliveryCharge: args.data.deliveryCharge,
      subtotal: args.data.subtotal,
      discount: args.data.discount,
      advance: args.data.advance,
      total: args.data.total,
      orderFee: args.data.orderFee,
      paymentMethod: args.data.paymentMethod,
      paymentStatus: args.data.paymentStatus,
      status: args.data.status,
      source: args.data.source,
      externalOrderId: args.data.externalOrderId,
      externalRemark: args.data.externalRemark,
      landingPageId: args.data.landingPageId,
      shopId: args.data.shopId,
      createdAt: new Date("2026-12-27T00:00:00.000Z"),
      items: (args.data.items as { create: unknown[] }).create,
    };
    placedOrders.push({
      id: order.id,
      shopId: order.shopId as number,
      landingPageId: order.landingPageId as number | null,
      status: order.status as string,
    });
    return order;
  });

  prismaMock.$transaction.mockImplementation((arg: unknown) => {
    if (Array.isArray(arg)) return Promise.all(arg);
    if (typeof arg === "function") return (arg as (tx: typeof txMock) => unknown)(txMock);
    return Promise.resolve(arg);
  });
});

const customSections = [
  { id: "hero", type: "hero", visible: true, label: "Hero" },
  { id: "why-us", type: "why_us", visible: true, label: "Why us" },
  { id: "gallery", type: "gallery", visible: false },
  { id: "order", type: "order_form", visible: true },
];

const customConfig = {
  design: { showHeader: false, showFooter: true, buttonStyle: "pill" },
  sections: customSections,
  whyUs: {
    enabled: true,
    title: "কেন আমরা?",
    items: [{ title: "Trusted", description: "Since 2020" }],
  },
};

const customSeo = {
  metaTitle: "Summer Offer | Shop 7",
  metaDescription: "Order herbal oil and soap",
  ogImageUrl: "/uploads/landing/offer.webp",
};

/* ================================================================
   Admin headless landing management
   ================================================================ */

describe("Admin headless landing page API", () => {
  it("creates and reads a landing with slug, seo, multiple productIds and custom ordered sections", async () => {
    const created = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie())
      .send({
        title: "Summer Offer",
        status: "published",
        slug: "Summer-Offer",
        productIds: [56, 55],
        productId: 56,
        seo: customSeo,
        config: customConfig,
      });

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      slug: "summer-offer",
      productId: 56,
      productIds: [56, 55],
      seo: customSeo,
      orderCount: 0,
    });
    expect(created.body.data.products.map((p: { id: number }) => p.id)).toEqual([56, 55]);
    expect(created.body.data.product.id).toBe(56);
    expect(created.body.data.config.design).toEqual(customConfig.design);
    expect(created.body.data.config.sections).toEqual(customSections);
    expect(created.body.data.config.whyUs.items).toHaveLength(1);

    const id = created.body.data.id as number;
    const detail = await request(app)
      .get(`/api/shop/landing-pages/${id}`)
      .set("Cookie", authCookie());
    expect(detail.status).toBe(200);
    expect(detail.body.data.slug).toBe("summer-offer");
    expect(detail.body.data.productIds).toEqual([56, 55]);
    expect(detail.body.data.seo).toEqual(customSeo);

    const list = await request(app)
      .get("/api/shop/landing-pages")
      .set("Cookie", authCookie());
    expect(list.status).toBe(200);
    const item = list.body.data.items.find((row: { id: number }) => row.id === id);
    expect(item).toMatchObject({ slug: "summer-offer", productIds: [56, 55], seo: customSeo });
    expect(item.products.map((p: { id: number }) => p.id)).toEqual([56, 55]);
  });

  it("updates slug/seo/productIds/sections and preserves headless fields on legacy updates", async () => {
    const created = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie())
      .send({
        title: "Headless Page",
        status: "published",
        slug: "headless-page",
        productIds: [55, 56],
        seo: customSeo,
        config: customConfig,
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id as number;

    const updated = await request(app)
      .put(`/api/shop/landing-pages/${id}`)
      .set("Cookie", authCookie())
      .send({
        title: "Headless Page v2",
        template: "minimal-offer",
        status: "published",
        isPrimary: true,
        productIds: [55],
        productId: 55,
        slug: "headless-v2",
        seo: { metaTitle: "Updated Title", metaDescription: "", ogImageUrl: "" },
        config: {
          ...customConfig,
          sections: [
            { id: "why", type: "why_us", visible: true },
            { id: "hero", type: "hero", visible: true },
          ],
        },
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      slug: "headless-v2",
      productIds: [55],
      productId: 55,
      seo: { metaTitle: "Updated Title", metaDescription: "", ogImageUrl: null },
    });
    expect(updated.body.data.products.map((p: { id: number }) => p.id)).toEqual([55]);
    expect(updated.body.data.config.sections.map((s: { id: string }) => s.id)).toEqual([
      "why",
      "hero",
    ]);

    // Legacy admin form sends only productId and a config without headless blocks.
    const legacy = await request(app)
      .put(`/api/shop/landing-pages/${id}`)
      .set("Cookie", authCookie())
      .send({
        title: "Headless Page v3",
        template: "minimal-offer",
        status: "published",
        isPrimary: true,
        productId: 56,
        config: {},
      });
    expect(legacy.status, JSON.stringify(legacy.body)).toBe(200);
    expect(legacy.body.data.slug).toBe("headless-v2");
    expect(legacy.body.data.seo.metaTitle).toBe("Updated Title");
    expect(legacy.body.data.productIds).toEqual([56]);
    expect(legacy.body.data.config.sections.map((s: { id: string }) => s.id)).toEqual([
      "why",
      "hero",
    ]);
    expect(legacy.body.data.config.design).toEqual(customConfig.design);
  });

  it("preserves multi-product selection when a legacy update omits product fields", async () => {
    const created = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie())
      .send({
        title: "Multi Product",
        status: "published",
        productIds: [55, 56],
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id as number;

    const res = await request(app)
      .put(`/api/shop/landing-pages/${id}`)
      .set("Cookie", authCookie())
      .send({
        title: "Multi Product Renamed",
        template: "classic-cod",
        status: "published",
        isPrimary: true,
        config: {},
      });
    expect(res.status).toBe(200);
    expect(res.body.data.productIds).toEqual([55, 56]);
    expect(res.body.data.products.map((p: { id: number }) => p.id)).toEqual([55, 56]);
    expect(res.body.data.product.id).toBe(55);
  });

  it("rejects cross-shop, blocked, duplicate-slug and no-product publish with 422", async () => {
    const auth = (r: request.Test) => r.set("Cookie", authCookie());

    const crossShop = await auth(
      request(app).post("/api/shop/landing-pages").send({
        title: "Cross Shop",
        status: "draft",
        productIds: [55, 99],
      }),
    );
    expect(crossShop.status).toBe(422);
    expect(crossShop.body.errors.productId).toMatch(/active products from this shop/i);

    const blocked = await auth(
      request(app).post("/api/shop/landing-pages").send({
        title: "Blocked Product",
        status: "draft",
        productIds: [57],
      }),
    );
    expect(blocked.status).toBe(422);
    expect(blocked.body.errors.productId).toBeDefined();

    const noProduct = await auth(
      request(app).post("/api/shop/landing-pages").send({
        title: "No Product",
        status: "published",
        productIds: [],
      }),
    );
    expect(noProduct.status).toBe(422);
    expect(noProduct.body.errors.productId).toMatch(/select a product/i);

    const first = await auth(
      request(app).post("/api/shop/landing-pages").send({
        title: "First Slug",
        status: "draft",
        slug: "summer-offer",
      }),
    );
    expect(first.status).toBe(201);

    const duplicate = await auth(
      request(app).post("/api/shop/landing-pages").send({
        title: "Duplicate Slug",
        status: "draft",
        slug: "summer-offer",
      }),
    );
    expect(duplicate.status, JSON.stringify(duplicate.body)).toBe(422);
    expect(duplicate.body.errors.slug).toBe("This URL slug is already in use.");

    const badSlug = await auth(
      request(app).post("/api/shop/landing-pages").send({
        title: "Bad Slug",
        slug: "Not_A_Slug!",
      }),
    );
    expect(badSlug.status).toBe(422);
    expect(badSlug.body.errors.slug).toBeDefined();
  });

  it("maps a Prisma P2002 slug conflict on create to 422", async () => {
    prismaMock.landingPage.findFirst.mockResolvedValueOnce(null);
    prismaMock.landingPage.create.mockImplementationOnce(() => {
      throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.1",
        meta: { target: ["shop_id", "slug"] },
      });
    });

    const res = await request(app)
      .post("/api/shop/landing-pages")
      .set("Cookie", authCookie())
      .send({ title: "Race Slug", status: "published", slug: "race-slug", productIds: [55] });

    expect(res.status).toBe(422);
    expect(res.body.errors.slug).toBe("This URL slug is already in use.");
  });

  it("blocks publish/status change when linked products became inactive or blocked", async () => {
    landingRows.push(
      makeLanding({
        id: 777,
        productId: 55,
        productIdsJson: [55, 57],
        status: "draft",
        isPrimary: false,
      }),
    );

    const status = await request(app)
      .patch("/api/shop/landing-pages/777/status")
      .set("Cookie", authCookie())
      .send({ status: "published" });
    expect(status.status).toBe(422);
    expect(status.body.errors.productId).toBeDefined();

    prismaMock.landingPage.findFirst.mockImplementationOnce(() =>
      projectLanding(
        landingRows.find((row) => row.id === 777) as LandingRow,
        {
          id: true,
          shopId: true,
          productId: true,
          slug: true,
          productIdsJson: true,
          seoJson: true,
          title: true,
          template: true,
          status: true,
          isPrimary: true,
          config: true,
          createdAt: true,
          updatedAt: true,
        },
      ),
    );
    const primary = await request(app)
      .patch("/api/shop/landing-pages/777/primary")
      .set("Cookie", authCookie());
    expect(primary.status).toBe(422);
  });
});

/* ================================================================
   Public storefront headless landing
   ================================================================ */

describe("Public headless storefront landing API", () => {
  beforeEach(() => {
    landingRows = [
      makeLanding({
        id: 101,
        slug: "summer-offer",
        productId: 55,
        productIdsJson: [56, 55],
        seoJson: customSeo,
        title: "Summer Offer",
        config: { ...customConfig, ...structuredClone(defaultConfig) },
      }),
    ];
  });

  it("resolves by slug and numeric id, returns ordered products/sections/seo without buyingPrice", async () => {
    const bySlug = await request(app).get("/api/storefront/shop-7/landing/summer-offer");
    expect(bySlug.status).toBe(200);
    expect(bySlug.body.data.landingPage).toMatchObject({
      id: 101,
      slug: "summer-offer",
      productId: 55,
      productIds: [56, 55],
      seo: customSeo,
      design: customConfig.design,
    });
    expect(bySlug.body.data.products.map((p: { id: number }) => p.id)).toEqual([56, 55]);
    expect(bySlug.body.data.product.id).toBe(56);
    expect(bySlug.body.data.landingPage.sections.map((s: { type: string }) => s.type)).toEqual([
      "hero",
      "why_us",
      "gallery",
      "order_form",
    ]);
    expect(bySlug.body.data.landingPage.sections[2]).toMatchObject({
      type: "gallery",
      visible: false,
      label: null,
    });
    expect(bySlug.body.data.landingPage.sections[1].data).toEqual(customConfig.whyUs);
    expect(bySlug.body.data.landingPage.sections[3].data).toHaveProperty("orderSection");
    expect(bySlug.body.data.landingPage.sections[3].data).toHaveProperty("contactBar");

    for (const product of bySlug.body.data.products) {
      expect(product).not.toHaveProperty("buyingPrice");
      expect(product).toHaveProperty("variants");
    }
    expect(bySlug.body.data).not.toHaveProperty("apiKeyHash");
    expect(bySlug.body.data.store).toBeDefined();
    expect(bySlug.body.data.delivery).toBeDefined();

    const byId = await request(app).get("/api/storefront/shop-7/landing/101");
    expect(byId.status).toBe(200);
    expect(byId.body.data.landingPage.slug).toBe("summer-offer");

    const primary = await request(app).get("/api/storefront/shop-7/landing");
    expect(primary.status).toBe(200);
    expect(primary.body.data.products.map((p: { id: number }) => p.id)).toEqual([56, 55]);
  });

  it("derives default ordered sections from legacy config enabled flags", async () => {
    landingRows = [
      makeLanding({
        id: 202,
        slug: "legacy-page",
        productIdsJson: null,
        productId: 55,
        config: structuredClone(defaultConfig),
      }),
    ];
    const res = await request(app).get("/api/storefront/shop-7/landing/legacy-page");
    expect(res.status).toBe(200);
    expect(res.body.data.products.map((p: { id: number }) => p.id)).toEqual([55]);
    expect(
      res.body.data.landingPage.sections.map((s: { type: string; visible: boolean }) => ({
        type: s.type,
        visible: s.visible,
      })),
    ).toEqual([
      { type: "hero", visible: true },
      { type: "benefits", visible: true },
      { type: "why_us", visible: false },
      { type: "gallery", visible: false },
      { type: "reviews", visible: true },
      { type: "faq", visible: true },
      { type: "order_form", visible: true },
    ]);
  });

  it("returns 404 for unpublished pages and cross-shop slugs", async () => {
    if (landingRows[0]) landingRows[0].status = "draft";
    const unpublished = await request(app).get("/api/storefront/shop-7/landing/summer-offer");
    expect(unpublished.status).toBe(404);

    const crossShop = await request(app).get("/api/storefront/shop-8/landing/summer-offer");
    expect(crossShop.status).toBe(404);
  });
});

/* ================================================================
   External Shop API — headless landing endpoints
   ================================================================ */

describe("External headless landing API", () => {
  beforeEach(() => {
    landingRows = [
      makeLanding({
        id: 301,
        slug: "summer-offer",
        productId: 55,
        productIdsJson: [56, 55],
        seoJson: customSeo,
        title: "Summer Offer",
        isPrimary: false,
        config: { ...customConfig, ...structuredClone(defaultConfig) },
      }),
      makeLanding({
        id: 302,
        slug: "primary-offer",
        productId: 55,
        productIdsJson: [55],
        title: "Primary Offer",
        isPrimary: true,
        config: structuredClone(defaultConfig),
      }),
      makeLanding({
        id: 303,
        shopId: OTHER_SHOP_ID,
        slug: "other-shop-offer",
        productId: 99,
        productIdsJson: [99],
        title: "Other Shop Offer",
        isPrimary: true,
        config: structuredClone(defaultConfig),
      }),
    ];
  });

  function getWithKey(path: string, key = SHOP_KEY) {
    return request(app).get(path).set("api-key", key);
  }

  it("enforces 401 without a valid API key", async () => {
    expect((await request(app).get("/s/shop-7/api/landing-pages")).status).toBe(401);
    expect((await getWithKey("/s/shop-7/api/landing-pages", "wrong-key")).status).toBe(401);
    expect((await getWithKey("/s/shop-8/api/landing-pages", SHOP_KEY)).status).toBe(401);
  });

  it("lists published landing pages for the authenticated shop only", async () => {
    const plural = await getWithKey("/s/shop-7/api/landing-pages");
    expect(plural.status).toBe(200);
    expect(plural.body.data.items.map((item: { slug: string }) => item.slug)).toEqual([
      "primary-offer",
      "summer-offer",
    ]);
    expect(plural.body.data.items[1]).toMatchObject({
      id: 301,
      title: "Summer Offer",
      template: "classic-cod",
      isPrimary: false,
      productIds: [56, 55],
      seo: customSeo,
    });
    expect(plural.body.data.items[1].updatedAt).toBeDefined();

    const singular = await getWithKey("/s/shop-7/api/landing-page");
    expect(singular.status).toBe(200);
    expect(singular.body.data.items).toHaveLength(2);
  });

  it("returns the full headless payload by slug, numeric id and primary ref", async () => {
    const bySlug = await getWithKey("/s/shop-7/api/landing-pages/summer-offer");
    expect(bySlug.status).toBe(200);
    const data = bySlug.body.data;
    expect(data.checkoutEndpoint).toBe("/s/shop-7/api/orders");
    expect(data.landingPage).toMatchObject({
      id: 301,
      slug: "summer-offer",
      productIds: [56, 55],
      seo: customSeo,
      design: customConfig.design,
    });
    expect(data.landingPage.sections.map((s: { type: string }) => s.type)).toEqual([
      "hero",
      "why_us",
      "gallery",
      "order_form",
    ]);
    expect(data.products.map((p: { id: number }) => p.id)).toEqual([56, 55]);
    expect(data.product.id).toBe(56);
    for (const product of data.products) {
      expect(product).not.toHaveProperty("buyingPrice");
      expect(product).toHaveProperty("variants");
    }
    expect(data.store).toBeDefined();
    expect(data.delivery).toBeDefined();
    expect(data).not.toHaveProperty("apiKeyHash");

    const byId = await getWithKey("/s/shop-7/api/landing-page/301");
    expect(byId.status).toBe(200);
    expect(byId.body.data.landingPage.slug).toBe("summer-offer");

    const primary = await getWithKey("/s/shop-7/api/landing-pages/primary");
    expect(primary.status).toBe(200);
    expect(primary.body.data.landingPage.slug).toBe("primary-offer");
  });

  it("returns 404 across shops and for unknown landing refs", async () => {
    expect((await getWithKey("/s/shop-7/api/landing-pages/other-shop-offer")).status).toBe(404);
    expect((await getWithKey("/s/shop-7/api/landing-pages/303")).status).toBe(404);
    expect((await getWithKey("/s/shop-7/api/landing-pages/does-not-exist")).status).toBe(404);
    expect(
      (await getWithKey("/s/shop-8/api/landing-pages/summer-offer", OTHER_SHOP_KEY)).status,
    ).toBe(404);
  });
});

/* ================================================================
   External order attribution to a landing page
   ================================================================ */

describe("External order landingPageId attribution", () => {
  beforeEach(() => {
    landingRows = [makeLanding({ id: 401, slug: "attributed", productId: 55, productIdsJson: [55] })];
  });

  const orderBody = (overrides: Record<string, unknown> = {}) => ({
    customerName: "Rahim",
    customerPhone: "01712345678",
    customerAddress: "12 Main Road, Dhaka",
    items: [{ productId: 55, quantity: 1 }],
    ...overrides,
  });

  it("links the order to landingPageId and increments admin orderCount", async () => {
    const res = await request(app)
      .post("/s/shop-7/api/orders")
      .set("api-key", SHOP_KEY)
      .send(orderBody({ landingPageId: 401 }));

    expect(res.status).toBe(201);
    expect(res.body.data.landingPageId).toBe(401);
    const createArg = txMock.order.create.mock.calls[0]?.[0] as {
      data: { landingPageId: number | null; shopId: number };
    };
    expect(createArg.data).toMatchObject({ landingPageId: 401, shopId: SHOP_ID });

    const admin = await request(app)
      .get("/api/shop/landing-pages/401")
      .set("Cookie", authCookie());
    expect(admin.status).toBe(200);
    expect(admin.body.data.orderCount).toBe(1);
  });

  it("rejects another shop's landingPageId with 422", async () => {
    landingRows.push(
      makeLanding({ id: 402, shopId: OTHER_SHOP_ID, productId: 99, productIdsJson: [99] }),
    );
    const res = await request(app)
      .post("/s/shop-7/api/orders")
      .set("api-key", SHOP_KEY)
      .send(orderBody({ landingPageId: 402 }));

    expect(res.status).toBe(422);
    expect(res.body.errors.landingPageId).toBe("Invalid landing page for this shop.");
    expect(txMock.order.create).not.toHaveBeenCalled();
  });
});
