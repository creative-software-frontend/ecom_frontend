import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SelectMap = Record<string, unknown>;

type ShopQueryArgs = {
  where: { slug: string; status: string };
  select: SelectMap;
};

type BannerQueryArgs = {
  where: { shopId: number; isActive: boolean };
  orderBy: { position: string };
  select: SelectMap;
};

type ProductListArgs = {
  where: {
    shopId: number;
    isActive: boolean;
    isBlocked: boolean;
    isPublic: boolean;
  };
  orderBy: unknown;
  select: SelectMap;
};

type ProductDetailArgs = {
  where: {
    shopId: number;
    slug: string;
    isActive: boolean;
    isBlocked: boolean;
    isPublic: boolean;
  };
  select: SelectMap;
};

type MarketingQueryArgs = {
  where: { shopId: number };
  select: SelectMap;
};

type PageListArgs = {
  where: { shopId: number; status: string };
  orderBy: { id: string };
  select: SelectMap;
};

type PageDetailArgs = {
  where: { shopId: number; slug: string; status: string };
  select: SelectMap;
};

const prismaMock = {
  shop: { findFirst: vi.fn() },
  storeSettings: { findUnique: vi.fn() },
  storefrontSettings: { findUnique: vi.fn() },
  banner: { findMany: vi.fn() },
  courierSettings: { findUnique: vi.fn() },
  orderSettings: { findUnique: vi.fn() },
  marketingSettings: { findUnique: vi.fn() },
  page: { findMany: vi.fn(), findFirst: vi.fn() },
  product: { findMany: vi.fn(), findFirst: vi.fn() },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");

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
        const items = value as readonly unknown[];
        output[key] = items.map((item: unknown) =>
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

const shopRow = {
  id: 7,
  name: "Herb Shop",
  slug: "herb-shop",
  mobile: "01710000000",
  address: "Dhaka",
  status: "active",
  ownerName: "Secret Owner",
};

const storeSettingsRow = {
  id: 11,
  shopId: 7,
  name: "Herb Shop",
  tagline: "Natural care",
  description: "Shop description",
  logo: "/logo.png",
  phone: "01711111111",
  phone2: null,
  whatsapp: "01722222222",
  whatsapp2: null,
  email: "hello@example.com",
  address: "Dhaka",
  googleMapsUrl: null,
  facebook: null,
  instagram: null,
  youtube: null,
  tiktok: null,
};

const storefrontSettingsRow = {
  id: 12,
  shopId: 7,
  announcementEnabled: true,
  announcementText: "Sale today",
  orderNote: "Call first",
  primaryColor: "#123456",
  backgroundColor: "#F0F0F0",
};

const bannerRows = [
  {
    id: 1,
    shopId: 7,
    imageUrl: "/b1.jpg",
    altText: "Banner one",
    linkUrl: "/promo",
    isActive: true,
    position: 0,
  },
  {
    id: 2,
    shopId: 7,
    imageUrl: "/b2.jpg",
    altText: null,
    linkUrl: null,
    isActive: true,
    position: 1,
  },
  {
    id: 3,
    shopId: 7,
    imageUrl: "/hidden.jpg",
    altText: "Hidden",
    linkUrl: null,
    isActive: false,
    position: 2,
  },
];

const courierSettingsRow = {
  id: 13,
  shopId: 7,
  enabled: true,
  flatFeeEnabled: true,
  insideDhakaFee: 60,
  subDhakaFee: 100,
  outsideDhakaFee: 130,
  freeDeliveryAbove: 2000,
};

const orderSettingsRow = {
  id: 14,
  shopId: 7,
  duplicateBlockEnabled: true,
  duplicateBlockMinutes: 15,
  locationFieldsEnabled: true,
  deliveryInsideDhaka: 70,
  deliveryOutsideDhaka: 120,
  freeDeliveryAbove: 3000,
};

const marketingSettingsRow = {
  id: 15,
  shopId: 7,
  isLocked: false,
  facebookEnabled: true,
  facebookPixelId: " 1234567890 ",
  facebookTestEventCode: "TEST-EVENT-SECRET",
  facebookTokenEncrypted: "v1:fb-iv:fb-tag:fb-cipher",
  tiktokEnabled: true,
  tiktokPixelId: " TT-PIXEL-01 ",
  tiktokTokenEncrypted: "v1:tt-iv:tt-tag:tt-cipher",
  gtmEnabled: true,
  gtmContainerId: " GTM-ABC123 ",
};

const publishedPageRows = [
  { id: 3, shopId: 7, title: "About us", slug: "about", status: "published" },
  { id: 4, shopId: 7, title: "Contact", slug: "contact", status: "published" },
];

type DbProduct = {
  id: number;
  slug: string;
  shopId: number;
  name: string;
  brandName: string;
  category: string;
  subcategory: string | null;
  badge: string | null;
  shortDescription: string | null;
  description: string | null;
  currentPrice: number;
  regularPrice: number;
  discountPercent: number;
  inStock: boolean;
  stockQuantity: number;
  productType: string;
  sizeOptions: unknown;
  colorOptions: unknown;
  isFeatured: boolean;
  isFreeShipping: boolean;
  maxOrderQty: number | null;
  images: unknown;
  orderFormConfig: unknown;
  seo: unknown;
  specifications: unknown;
  buyingPrice: number;
  adminNote: string;
  isActive: boolean;
  isBlocked: boolean;
  isPublic: boolean;
  rank: number | null;
  variants: Array<{
    id: number;
    size: string | null;
    color: string | null;
    price: number;
    stock: number;
  }>;
  reviews: Array<{
    id: number;
    name: string;
    location: string | null;
    rating: number;
    comment: string;
    status: string;
    createdAt: Date;
  }>;
};

function createProduct(): DbProduct {
  return {
    id: 101,
    slug: "ashwagandha",
    shopId: 7,
    name: "Ashwagandha",
    brandName: "Herb Co",
    category: "Supplement",
    subcategory: "Stress",
    badge: "Bestseller",
    shortDescription: "Short description",
    description: "Full description",
    currentPrice: 500,
    regularPrice: 700,
    discountPercent: 28,
    inStock: true,
    stockQuantity: 12,
    productType: "single",
    sizeOptions: ["60 capsules"],
    colorOptions: null,
    isFeatured: true,
    isFreeShipping: false,
    maxOrderQty: 5,
    images: ["/product.jpg"],
    orderFormConfig: null,
    seo: null,
    specifications: [{ key: "Origin", value: "BD" }],
    buyingPrice: 120,
    adminNote: "internal only",
    isActive: true,
    isBlocked: false,
    isPublic: true,
    rank: 1,
    variants: [
      { id: 9, size: "60", color: null, price: 500, stock: 4 },
    ],
    reviews: [
      {
        id: 77,
        name: "Rahim",
        location: "Dhaka",
        rating: 5,
        comment: "Great product",
        status: "approved",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
      },
      {
        id: 78,
        name: "Hidden",
        location: null,
        rating: 1,
        comment: "Rejected review",
        status: "pending",
        createdAt: new Date("2026-01-03T00:00:00.000Z"),
      },
    ],
  };
}

type DbPage = {
  id: number;
  shopId: number;
  title: string;
  slug: string;
  contentHtml: string;
  language: string;
  status: string;
  updatedAt: Date;
};

function createPage(status: "published" | "draft" = "published"): DbPage {
  return {
    id: 3,
    shopId: 7,
    title: "About us",
    slug: "about",
    contentHtml: "<p>About our shop</p>",
    language: "EN",
    status,
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

let productFixture: DbProduct;
let pageFixture: DbPage;
let capturedShopArgs: ShopQueryArgs | null;
let capturedBannerArgs: BannerQueryArgs | null;
let capturedMarketingArgs: MarketingQueryArgs | null;
let capturedProductListArgs: ProductListArgs | null;
let capturedProductDetailArgs: ProductDetailArgs | null;
let capturedPageListArgs: PageListArgs | null;
let capturedPageDetailArgs: PageDetailArgs | null;

beforeEach(() => {
  vi.resetAllMocks();

  productFixture = createProduct();
  pageFixture = createPage();
  capturedShopArgs = null;
  capturedBannerArgs = null;
  capturedMarketingArgs = null;
  capturedProductListArgs = null;
  capturedProductDetailArgs = null;
  capturedPageListArgs = null;
  capturedPageDetailArgs = null;

  prismaMock.shop.findFirst.mockImplementation(async (args: ShopQueryArgs) => {
    capturedShopArgs = args;
    return args.where.slug === shopRow.slug && args.where.status === "active"
      ? shopRow
      : null;
  });
  prismaMock.storeSettings.findUnique.mockResolvedValue(storeSettingsRow);
  prismaMock.storefrontSettings.findUnique.mockResolvedValue(
    storefrontSettingsRow,
  );
  prismaMock.banner.findMany.mockImplementation(
    async (args: BannerQueryArgs) => {
      capturedBannerArgs = args;
      return bannerRows
        .filter(
          (banner) =>
            banner.shopId === args.where.shopId &&
            (!args.where.isActive || banner.isActive),
        )
        .sort((a, b) => a.position - b.position)
        .map((banner) => applySelect(banner, args.select));
    },
  );
  prismaMock.courierSettings.findUnique.mockResolvedValue(courierSettingsRow);
  prismaMock.orderSettings.findUnique.mockResolvedValue(orderSettingsRow);
  prismaMock.marketingSettings.findUnique.mockImplementation(
    async (args: MarketingQueryArgs) => {
      capturedMarketingArgs = args;
      return applySelect(marketingSettingsRow, args.select);
    },
  );
  prismaMock.page.findMany.mockImplementation(async (args: PageListArgs) => {
    capturedPageListArgs = args;
    return publishedPageRows
      .filter(
        (page) =>
          page.shopId === args.where.shopId &&
          page.status === args.where.status,
      )
      .map((page) => applySelect(page, args.select));
  });
  prismaMock.page.findFirst.mockImplementation(async (args: PageDetailArgs) => {
    capturedPageDetailArgs = args;
    return pageFixture.shopId === args.where.shopId &&
      pageFixture.slug === args.where.slug &&
      pageFixture.status === args.where.status
      ? applySelect(pageFixture, args.select)
      : null;
  });
  prismaMock.product.findMany.mockImplementation(
    async (args: ProductListArgs) => {
      capturedProductListArgs = args;
      return productFixture.shopId === args.where.shopId &&
        productFixture.isActive === args.where.isActive &&
        productFixture.isBlocked === args.where.isBlocked &&
        productFixture.isPublic === args.where.isPublic
        ? [applySelect(productFixture, args.select)]
        : [];
    },
  );
  prismaMock.product.findFirst.mockImplementation(
    async (args: ProductDetailArgs) => {
      capturedProductDetailArgs = args;
      if (
        productFixture.shopId !== args.where.shopId ||
        productFixture.slug !== args.where.slug ||
        productFixture.isActive !== args.where.isActive ||
        productFixture.isBlocked !== args.where.isBlocked ||
        productFixture.isPublic !== args.where.isPublic
      ) {
        return null;
      }

      const projected: DbProduct = {
        ...productFixture,
        reviews: productFixture.reviews
          .filter((review) => review.status === "approved")
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
      };
      return applySelect(projected, args.select);
    },
  );
});

describe("Public storefront — inactive/nonexistent shops", () => {
  it("404 on all three endpoints when the shop is missing or inactive", async () => {
    prismaMock.shop.findFirst.mockImplementation(
      async (args: ShopQueryArgs) => {
        capturedShopArgs = args;
        return null;
      },
    );

    const paths = [
      "/api/storefront/no-such-shop",
      "/api/storefront/no-such-shop/products/ashwagandha",
      "/api/storefront/no-such-shop/pages/about",
    ];

    for (const path of paths) {
      const res = await request(app).get(path);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ success: false, message: "Store not found" });
    }

    expect(capturedShopArgs).toEqual({
      where: { slug: "no-such-shop", status: "active" },
      select: {
        id: true,
        name: true,
        slug: true,
        mobile: true,
        address: true,
      },
    });
    expect(prismaMock.storeSettings.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.storefrontSettings.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.marketingSettings.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.banner.findMany).not.toHaveBeenCalled();
    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
    expect(prismaMock.product.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.page.findFirst).not.toHaveBeenCalled();
  });

  it("404 for blank/unknown shop slugs (no numeric ID fallback) and blank product/page slugs", async () => {
    prismaMock.shop.findFirst.mockResolvedValue(null);

    const blankShop = await request(app).get("/api/storefront/%20%20");
    const numericShop = await request(app).get("/api/storefront/7");
    const zeroShop = await request(app).get("/api/storefront/0");
    const negativeShop = await request(app).get("/api/storefront/-5");

    for (const res of [blankShop, numericShop, zeroShop, negativeShop]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ success: false, message: "Store not found" });
    }

    // Numeric IDs are treated as literal slugs (no parseId fallback). Since no
    // shop has slug "7"/"0"/"-5", lookup runs and returns not-found.
    expect(prismaMock.shop.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: "7", status: "active" } }),
    );
    expect(prismaMock.shop.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: "0", status: "active" } }),
    );
    expect(prismaMock.shop.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: "-5", status: "active" } }),
    );

    const blankProduct = await request(app).get(
      "/api/storefront/herb-shop/products/%20",
    );
    const blankPage = await request(app).get("/api/storefront/herb-shop/pages/%20");

    expect(blankProduct.status).toBe(404);
    expect(blankProduct.body.message).toBe("Product not found");
    expect(blankPage.status).toBe(404);
    expect(blankPage.body.message).toBe("Page not found");
  });
});

describe("GET /api/storefront/:shopSlug", () => {
  it("200 with shop-scoped shell, active banners, CourierSettings delivery and safe products (accepts mixed-case slug)", async () => {
    const res = await request(app).get("/api/storefront/ Herb-Shop ");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.shop).toEqual({
      id: 7,
      name: "Herb Shop",
      slug: "herb-shop",
    });
    expect(res.body.data.store).toMatchObject({
      name: "Herb Shop",
      tagline: "Natural care",
      description: "Shop description",
      logo: "/logo.png",
      contact: {
        phone: "01711111111",
        phone_2: "",
        whatsapp: "01722222222",
        whatsapp_2: "",
        email: "hello@example.com",
        address: "Dhaka",
        google_maps_url: "",
      },
      social: {
        facebook: "",
        instagram: "",
        youtube: "",
        tiktok: "",
      },
    });
    expect(res.body.data.storefront).toEqual({
      announcement: {
        enabled: true,
        marquee_text: "Sale today",
        order_note: "Call first",
      },
      banners: [
        {
          id: 1,
          imageUrl: "/b1.jpg",
          altText: "Banner one",
          linkUrl: "/promo",
        },
        { id: 2, imageUrl: "/b2.jpg", altText: "", linkUrl: "" },
      ],
      brand_colors: { primary: "#123456", background: "#F0F0F0" },
    });
    expect(res.body.data.delivery).toEqual({
      insideDhakaFee: 60,
      subDhakaFee: 100,
      outsideDhakaFee: 130,
      freeDeliveryAbove: 2000,
    });
    expect(res.body.data.pages).toEqual([
      { id: 3, title: "About us", slug: "about" },
      { id: 4, title: "Contact", slug: "contact" },
    ]);
    expect(res.body.data.marketing).toEqual({
      fbPixelId: "1234567890",
      ttPixelId: "TT-PIXEL-01",
      gtmContainerId: "GTM-ABC123",
    });
    expect(capturedMarketingArgs).toEqual({
      where: { shopId: 7 },
      select: {
        facebookEnabled: true,
        facebookPixelId: true,
        tiktokEnabled: true,
        tiktokPixelId: true,
        gtmEnabled: true,
        gtmContainerId: true,
      },
    });
    expect(res.body.data.products).toHaveLength(1);
    expect(res.body.data.products[0]).toMatchObject({
      id: 101,
      slug: "ashwagandha",
      name: "Ashwagandha",
      currentPrice: 500,
      regularPrice: 700,
      variants: [{ id: 9, size: "60", color: null, price: 500, stock: 4 }],
    });

    expect(capturedShopArgs?.where).toEqual({
      slug: "herb-shop",
      status: "active",
    });
    expect(capturedProductListArgs?.where).toEqual({
      shopId: 7,
      isActive: true,
      isBlocked: false,
      isPublic: true,
    });
    expect(capturedProductListArgs?.orderBy).toEqual([
      { rank: "asc" },
      { createdAt: "desc" },
    ]);
    expect(capturedProductListArgs?.select).not.toHaveProperty("buyingPrice");
    expect(capturedProductListArgs?.select).not.toHaveProperty("adminNote");
    expect(Object.keys(capturedProductListArgs?.select ?? {})).toEqual(
      expect.arrayContaining([
        "id",
        "slug",
        "name",
        "brandName",
        "category",
        "subcategory",
        "badge",
        "shortDescription",
        "currentPrice",
        "regularPrice",
        "discountPercent",
        "inStock",
        "stockQuantity",
        "productType",
        "sizeOptions",
        "colorOptions",
        "isFeatured",
        "isFreeShipping",
        "maxOrderQty",
        "images",
        "orderFormConfig",
        "seo",
        "specifications",
        "variants",
      ]),
    );
    expect(capturedBannerArgs).toEqual({
      where: { shopId: 7, isActive: true },
      orderBy: { position: "asc" },
      select: { id: true, imageUrl: true, altText: true, linkUrl: true },
    });
    expect(prismaMock.storeSettings.findUnique).toHaveBeenCalledWith({
      where: { shopId: 7 },
    });
    expect(prismaMock.storefrontSettings.findUnique).toHaveBeenCalledWith({
      where: { shopId: 7 },
    });
    expect(prismaMock.courierSettings.findUnique).toHaveBeenCalledWith({
      where: { shopId: 7 },
    });
    expect(prismaMock.orderSettings.findUnique).toHaveBeenCalledWith({
      where: { shopId: 7 },
    });
    expect(capturedPageListArgs).toEqual({
      where: { shopId: 7, status: "published" },
      select: { id: true, title: true, slug: true },
      orderBy: { id: "asc" },
    });

    const payload = JSON.stringify(res.body);
    for (const forbidden of [
      "buyingPrice",
      "adminNote",
      "courierAccounts",
      "marketingSettings",
      "ownerName",
      "facebookTokenEncrypted",
      "tiktokTokenEncrypted",
      "facebookTestEventCode",
      "TEST-EVENT-SECRET",
      "fb-cipher",
      "tt-cipher",
    ]) {
      expect(payload).not.toContain(forbidden);
    }
  });

  it("falls back to shop fields, storefront defaults and legacy delivery fees", async () => {
    prismaMock.storeSettings.findUnique.mockResolvedValue(null);
    prismaMock.storefrontSettings.findUnique.mockResolvedValue(null);
    prismaMock.courierSettings.findUnique.mockResolvedValue(null);
    prismaMock.orderSettings.findUnique.mockResolvedValue(null);

    const res = await request(app).get("/api/storefront/herb-shop");

    expect(res.status).toBe(200);
    expect(res.body.data.store).toEqual({
      name: "Herb Shop",
      tagline: "",
      description: "",
      logo: null,
      contact: {
        phone: "01710000000",
        phone_2: "",
        whatsapp: "01710000000",
        whatsapp_2: "",
        email: "",
        address: "Dhaka",
        google_maps_url: "",
      },
      social: {
        facebook: "",
        instagram: "",
        youtube: "",
        tiktok: "",
      },
    });
    expect(res.body.data.storefront).toEqual({
      announcement: { enabled: false, marquee_text: "", order_note: "" },
      banners: [
        {
          id: 1,
          imageUrl: "/b1.jpg",
          altText: "Banner one",
          linkUrl: "/promo",
        },
        { id: 2, imageUrl: "/b2.jpg", altText: "", linkUrl: "" },
      ],
      brand_colors: { primary: "#0D9488", background: "#FAF8FF" },
    });
    expect(res.body.data.delivery).toEqual({
      insideDhakaFee: 70,
      subDhakaFee: 120,
      outsideDhakaFee: 120,
      freeDeliveryAbove: 2000,
    });
  });

  it("returns null public marketing IDs when tracking is disabled or missing", async () => {
    prismaMock.marketingSettings.findUnique.mockImplementation(
      async (args: MarketingQueryArgs) => {
        capturedMarketingArgs = args;
        return applySelect(
          {
            ...marketingSettingsRow,
            facebookEnabled: false,
            tiktokEnabled: false,
            gtmEnabled: false,
          },
          args.select,
        );
      },
    );

    const res = await request(app).get("/api/storefront/herb-shop");

    expect(res.status).toBe(200);
    expect(res.body.data.marketing).toEqual({
      fbPixelId: null,
      ttPixelId: null,
      gtmContainerId: null,
    });

    prismaMock.marketingSettings.findUnique.mockResolvedValueOnce(null);
    const missing = await request(app).get("/api/storefront/herb-shop");
    expect(missing.status).toBe(200);
    expect(missing.body.data.marketing).toEqual({
      fbPixelId: null,
      ttPixelId: null,
      gtmContainerId: null,
    });
  });

  it("uses OrderSettings fees when CourierSettings is disabled", async () => {
    prismaMock.courierSettings.findUnique.mockResolvedValue({
      ...courierSettingsRow,
      enabled: false,
    });
    prismaMock.orderSettings.findUnique.mockResolvedValue({
      ...orderSettingsRow,
      deliveryInsideDhaka: 80,
      deliveryOutsideDhaka: 140,
      freeDeliveryAbove: 3500,
    });

    const res = await request(app).get("/api/storefront/herb-shop");

    expect(res.status).toBe(200);
    expect(res.body.data.delivery).toEqual({
      insideDhakaFee: 80,
      subDhakaFee: 140,
      outsideDhakaFee: 140,
      freeDeliveryAbove: 3500,
    });
  });
});

describe("GET /api/storefront/:shopSlug/products/:productSlug", () => {
  it("200 for an active public product with approved reviews and shop shell", async () => {
    const res = await request(app).get(
      "/api/storefront/herb-shop/products/ashwagandha",
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.shop).toEqual({
      id: 7,
      name: "Herb Shop",
      slug: "herb-shop",
    });
    expect(res.body.data.product).toMatchObject({
      id: 101,
      slug: "ashwagandha",
      name: "Ashwagandha",
      description: "Full description",
      currentPrice: 500,
      variants: [{ id: 9, size: "60", color: null, price: 500, stock: 4 }],
      reviews: [
        {
          id: 77,
          name: "Rahim",
          location: "Dhaka",
          rating: 5,
          comment: "Great product",
        },
      ],
    });
    expect(res.body.data.product.reviews).toHaveLength(1);
    expect(res.body.data.product).not.toHaveProperty("buyingPrice");
    expect(res.body.data.product).not.toHaveProperty("adminNote");
    expect(res.body.data.storefront.banners).toHaveLength(2);
    expect(res.body.data.delivery.insideDhakaFee).toBe(60);
    expect(res.body.data.marketing).toEqual({
      fbPixelId: "1234567890",
      ttPixelId: "TT-PIXEL-01",
      gtmContainerId: "GTM-ABC123",
    });

    expect(capturedProductDetailArgs?.where).toEqual({
      shopId: 7,
      slug: "ashwagandha",
      isActive: true,
      isBlocked: false,
      isPublic: true,
    });
    expect(capturedProductDetailArgs?.select).toMatchObject({
      description: true,
      variants: {
        select: { id: true, size: true, color: true, price: true, stock: true },
      },
      reviews: {
        where: { status: "approved" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          location: true,
          rating: true,
          comment: true,
          createdAt: true,
        },
      },
    });
    expect(capturedProductDetailArgs?.select).not.toHaveProperty("buyingPrice");
  });

  it("404 when the product is blocked, non-public or missing", async () => {
    productFixture.isBlocked = true;
    const blocked = await request(app).get(
      "/api/storefront/herb-shop/products/ashwagandha",
    );
    expect(blocked.status).toBe(404);
    expect(blocked.body).toEqual({
      success: false,
      message: "Product not found",
    });

    productFixture.isBlocked = false;
    productFixture.isPublic = false;
    const nonPublic = await request(app).get(
      "/api/storefront/herb-shop/products/ashwagandha",
    );
    expect(nonPublic.status).toBe(404);

    productFixture.isPublic = true;
    prismaMock.product.findFirst.mockImplementationOnce(
      async (args: ProductDetailArgs) => {
        capturedProductDetailArgs = args;
        return null;
      },
    );
    const missing = await request(app).get(
      "/api/storefront/herb-shop/products/no-such-product",
    );
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe("Product not found");
    expect(capturedProductDetailArgs?.where).toEqual({
      shopId: 7,
      slug: "no-such-product",
      isActive: true,
      isBlocked: false,
      isPublic: true,
    });
  });
});

describe("GET /api/storefront/:shopSlug/pages/:pageSlug", () => {
  it("200 for a published page with the shared shop shell", async () => {
    const res = await request(app).get("/api/storefront/herb-shop/pages/about");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.shop).toEqual({
      id: 7,
      name: "Herb Shop",
      slug: "herb-shop",
    });
    expect(res.body.data.page).toMatchObject({
      id: 3,
      title: "About us",
      slug: "about",
      contentHtml: "<p>About our shop</p>",
      language: "EN",
    });
    expect(res.body.data.pages).toEqual([
      { id: 3, title: "About us", slug: "about" },
      { id: 4, title: "Contact", slug: "contact" },
    ]);
    expect(res.body.data.marketing).toEqual({
      fbPixelId: "1234567890",
      ttPixelId: "TT-PIXEL-01",
      gtmContainerId: "GTM-ABC123",
    });
    expect(capturedPageDetailArgs).toEqual({
      where: { shopId: 7, slug: "about", status: "published" },
      select: {
        id: true,
        title: true,
        slug: true,
        contentHtml: true,
        language: true,
        updatedAt: true,
      },
    });
  });

  it("404 for a draft or missing page (query enforces published status)", async () => {
    pageFixture.status = "draft";
    const draft = await request(app).get(
      "/api/storefront/herb-shop/pages/about",
    );
    expect(draft.status).toBe(404);
    expect(draft.body).toEqual({ success: false, message: "Page not found" });
    expect(capturedPageDetailArgs?.where).toEqual({
      shopId: 7,
      slug: "about",
      status: "published",
    });

    pageFixture.status = "published";
    prismaMock.page.findFirst.mockResolvedValueOnce(null);
    const missing = await request(app).get(
      "/api/storefront/herb-shop/pages/no-such-page",
    );
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe("Page not found");
  });
});
