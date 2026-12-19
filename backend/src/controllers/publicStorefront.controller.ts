import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";

const MAX_SLUG_LENGTH = 120;
const DEFAULT_PRIMARY_COLOR = "#0D9488";
const DEFAULT_BACKGROUND_COLOR = "#FAF8FF";

type ActiveShop = {
  id: number;
  name: string;
  slug: string;
  mobile: string | null;
  address: string | null;
};

type PublicStore = {
  name: string;
  tagline: string;
  description: string;
  logo: string | null;
  contact: {
    phone: string;
    phone_2: string;
    whatsapp: string;
    whatsapp_2: string;
    email: string;
    address: string;
    google_maps_url: string;
  };
  social: {
    facebook: string;
    instagram: string;
    youtube: string;
    tiktok: string;
  };
};

type PublicStorefront = {
  announcement: {
    enabled: boolean;
    marquee_text: string;
    order_note: string;
  };
  banners: Array<{
    id: number;
    imageUrl: string;
    altText: string;
    linkUrl: string;
  }>;
  brand_colors: {
    primary: string;
    background: string;
  };
};

type PublicDelivery = {
  insideDhakaFee: number;
  subDhakaFee: number;
  outsideDhakaFee: number;
  freeDeliveryAbove: number;
};

type PublicMarketing = {
  fbPixelId: string | null;
  ttPixelId: string | null;
  gtmContainerId: string | null;
};

type PublicPageLink = { id: number; title: string; slug: string };

type ShopShell = {
  store: PublicStore;
  storefront: PublicStorefront;
  delivery: PublicDelivery;
  marketing: PublicMarketing;
  pages: PublicPageLink[];
};

type StoreSettingsRow = NonNullable<
  Awaited<ReturnType<typeof prisma.storeSettings.findUnique>>
>;
type StorefrontSettingsRow = NonNullable<
  Awaited<ReturnType<typeof prisma.storefrontSettings.findUnique>>
>;
type PublicBannerRow = {
  id: number;
  imageUrl: string;
  altText: string | null;
  linkUrl: string | null;
};
type CourierSettingsRow = NonNullable<
  Awaited<ReturnType<typeof prisma.courierSettings.findUnique>>
>;
type OrderSettingsRow = NonNullable<
  Awaited<ReturnType<typeof prisma.orderSettings.findUnique>>
>;

/* ================================================================
   Slug + response helpers
   ================================================================ */

function normalizeSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized.length === 0 || normalized.length > MAX_SLUG_LENGTH) return null;
  return normalized;
}

function notFound(res: Response, message: string) {
  return res.status(404).json({ success: false, message });
}

function serverError(res: Response, context: string, error: unknown) {
  console.error(context, error);
  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
}

async function resolveActiveShop(shopSlug: string): Promise<ActiveShop | null> {
  return prisma.shop.findFirst({
    where: { slug: shopSlug, status: "active" },
    select: {
      id: true,
      name: true,
      slug: true,
      mobile: true,
      address: true,
    },
  });
}

/* ================================================================
   Shell mapping — public, shop-scoped, no private settings
   ================================================================ */

function toPublicStore(row: StoreSettingsRow | null, shop: ActiveShop): PublicStore {
  if (!row) {
    const phone = shop.mobile ?? "";
    return {
      name: shop.name,
      tagline: "",
      description: "",
      logo: null,
      contact: {
        phone,
        phone_2: "",
        whatsapp: phone,
        whatsapp_2: "",
        email: "",
        address: shop.address ?? "",
        google_maps_url: "",
      },
      social: {
        facebook: "",
        instagram: "",
        youtube: "",
        tiktok: "",
      },
    };
  }

  return {
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    logo: row.logo,
    contact: {
      phone: row.phone,
      phone_2: row.phone2 ?? "",
      whatsapp: row.whatsapp,
      whatsapp_2: row.whatsapp2 ?? "",
      email: row.email,
      address: row.address,
      google_maps_url: row.googleMapsUrl ?? "",
    },
    social: {
      facebook: row.facebook ?? "",
      instagram: row.instagram ?? "",
      youtube: row.youtube ?? "",
      tiktok: row.tiktok ?? "",
    },
  };
}

function toPublicStorefront(
  row: StorefrontSettingsRow | null,
  banners: PublicBannerRow[],
): PublicStorefront {
  return {
    announcement: {
      enabled: row?.announcementEnabled ?? false,
      marquee_text: row?.announcementText ?? "",
      order_note: row?.orderNote ?? "",
    },
    banners: banners.map((banner) => ({
      id: banner.id,
      imageUrl: banner.imageUrl,
      altText: banner.altText ?? "",
      linkUrl: banner.linkUrl ?? "",
    })),
    brand_colors: {
      primary: row?.primaryColor ?? DEFAULT_PRIMARY_COLOR,
      background: row?.backgroundColor ?? DEFAULT_BACKGROUND_COLOR,
    },
  };
}

/**
 * Same priority as publicCheckout.ts: enabled CourierSettings wins.
 * OrderSettings supplies the legacy zone fees when CourierSettings is
 * missing or disabled (Sub-Dhaka uses the legacy outside-Dhaka fee).
 */
function toPublicDelivery(
  courierSettings: CourierSettingsRow | null,
  orderSettings: OrderSettingsRow | null,
): PublicDelivery {
  if (courierSettings?.enabled === true) {
    return {
      insideDhakaFee: courierSettings.insideDhakaFee,
      subDhakaFee: courierSettings.subDhakaFee,
      outsideDhakaFee: courierSettings.outsideDhakaFee,
      freeDeliveryAbove: courierSettings.freeDeliveryAbove,
    };
  }

  return {
    insideDhakaFee: orderSettings?.deliveryInsideDhaka ?? 70,
    subDhakaFee: orderSettings?.deliveryOutsideDhaka ?? 120,
    outsideDhakaFee: orderSettings?.deliveryOutsideDhaka ?? 120,
    freeDeliveryAbove: orderSettings?.freeDeliveryAbove ?? 2000,
  };
}

async function loadShopShell(shop: ActiveShop): Promise<ShopShell> {
  const [
    storeSettings,
    storefrontSettings,
    banners,
    courierSettings,
    orderSettings,
    marketingSettings,
    pages,
  ] = await Promise.all([
    prisma.storeSettings.findUnique({ where: { shopId: shop.id } }),
    prisma.storefrontSettings.findUnique({ where: { shopId: shop.id } }),
    prisma.banner.findMany({
      where: { shopId: shop.id, isActive: true },
      orderBy: { position: "asc" },
      select: {
        id: true,
        imageUrl: true,
        altText: true,
        linkUrl: true,
      },
    }),
    prisma.courierSettings.findUnique({ where: { shopId: shop.id } }),
    prisma.orderSettings.findUnique({ where: { shopId: shop.id } }),
    prisma.marketingSettings.findUnique({
      where: { shopId: shop.id },
      select: {
        facebookEnabled: true,
        facebookPixelId: true,
        tiktokEnabled: true,
        tiktokPixelId: true,
        gtmEnabled: true,
        gtmContainerId: true,
      },
    }),
    prisma.page.findMany({
      where: { shopId: shop.id, status: "published" },
      select: { id: true, title: true, slug: true },
      orderBy: { id: "asc" },
    }),
  ]);

  const fbPixelId =
    marketingSettings?.facebookEnabled && marketingSettings.facebookPixelId?.trim()
      ? marketingSettings.facebookPixelId.trim()
      : null;
  const ttPixelId =
    marketingSettings?.tiktokEnabled && marketingSettings.tiktokPixelId?.trim()
      ? marketingSettings.tiktokPixelId.trim()
      : null;
  const gtmContainerId =
    marketingSettings?.gtmEnabled && marketingSettings.gtmContainerId?.trim()
      ? marketingSettings.gtmContainerId.trim()
      : null;

  return {
    store: toPublicStore(storeSettings, shop),
    storefront: toPublicStorefront(storefrontSettings, banners),
    delivery: toPublicDelivery(courierSettings, orderSettings),
    marketing: { fbPixelId, ttPixelId, gtmContainerId },
    pages,
  };
}

/* ================================================================
   Explicit public product selects — never include buyingPrice
   ================================================================ */

function defineProductSelect<T extends Prisma.ProductSelect>(select: T): T {
  return select;
}

const publicProductSelect = defineProductSelect({
  id: true,
  slug: true,
  name: true,
  brandName: true,
  category: true,
  subcategory: true,
  badge: true,
  shortDescription: true,
  currentPrice: true,
  regularPrice: true,
  discountPercent: true,
  inStock: true,
  stockQuantity: true,
  productType: true,
  sizeOptions: true,
  colorOptions: true,
  isFeatured: true,
  isFreeShipping: true,
  maxOrderQty: true,
  images: true,
  orderFormConfig: true,
  seo: true,
  specifications: true,
  variants: {
    select: {
      id: true,
      size: true,
      color: true,
      price: true,
      stock: true,
    },
  },
});

const publicProductDetailSelect = defineProductSelect({
  ...publicProductSelect,
  description: true,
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

const publicLandingProductSelect = defineProductSelect({
  ...publicProductDetailSelect,
});

type LandingPagePayload = {
  id: number;
  title: string;
  template: string;
  status: string;
  isPrimary: boolean;
  config: unknown;
  productId: number | null;
};

function toPublicLandingPage(page: LandingPagePayload) {
  return {
    id: page.id,
    title: page.title,
    template: page.template,
    status: page.status,
    isPrimary: page.isPrimary,
    config: page.config,
    productId: page.productId,
  };
}

/* ================================================================
   GET /api/storefront/:shopSlug
   ================================================================ */

export async function getPublicStorefront(req: Request, res: Response) {
  const shopSlug = normalizeSlug(req.params.shopSlug);
  if (shopSlug === null) return notFound(res, "Store not found");

  try {
    const shop = await resolveActiveShop(shopSlug);
    if (!shop) return notFound(res, "Store not found");

    const [shell, products] = await Promise.all([
      loadShopShell(shop),
      prisma.product.findMany({
        where: {
          shopId: shop.id,
          isActive: true,
          isBlocked: false,
          isPublic: true,
        },
        orderBy: [{ rank: "asc" }, { createdAt: "desc" }],
        select: publicProductSelect,
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        shop: { id: shop.id, name: shop.name, slug: shop.slug },
        ...shell,
        products,
      },
    });
  } catch (error) {
    return serverError(res, "Error fetching public storefront:", error);
  }
}

/* ================================================================
   GET /api/storefront/:shopSlug/products/:productSlug
   ================================================================ */

export async function getPublicStorefrontProduct(req: Request, res: Response) {
  const shopSlug = normalizeSlug(req.params.shopSlug);
  if (shopSlug === null) return notFound(res, "Store not found");

  const productSlug = normalizeSlug(req.params.productSlug);
  if (productSlug === null) return notFound(res, "Product not found");

  try {
    const shop = await resolveActiveShop(shopSlug);
    if (!shop) return notFound(res, "Store not found");

    const [shell, product] = await Promise.all([
      loadShopShell(shop),
      prisma.product.findFirst({
        where: {
          shopId: shop.id,
          slug: productSlug,
          isActive: true,
          isBlocked: false,
          isPublic: true,
        },
        select: publicProductDetailSelect,
      }),
    ]);

    if (!product) return notFound(res, "Product not found");

    return res.status(200).json({
      success: true,
      data: {
        shop: { id: shop.id, name: shop.name, slug: shop.slug },
        ...shell,
        product,
      },
    });
  } catch (error) {
    return serverError(res, "Error fetching public product:", error);
  }
}

/* ================================================================
   GET /api/storefront/:shopSlug/pages/:pageSlug
   ================================================================ */

export async function getPublicStorefrontPage(req: Request, res: Response) {
  const shopSlug = normalizeSlug(req.params.shopSlug);
  if (shopSlug === null) return notFound(res, "Store not found");

  const pageSlug = normalizeSlug(req.params.pageSlug);
  if (pageSlug === null) return notFound(res, "Page not found");

  try {
    const shop = await resolveActiveShop(shopSlug);
    if (!shop) return notFound(res, "Store not found");

    const [shell, page] = await Promise.all([
      loadShopShell(shop),
      prisma.page.findFirst({
        where: {
          shopId: shop.id,
          slug: pageSlug,
          status: "published",
        },
        select: {
          id: true,
          title: true,
          slug: true,
          contentHtml: true,
          language: true,
          updatedAt: true,
        },
      }),
    ]);

    if (!page) return notFound(res, "Page not found");

    return res.status(200).json({
      success: true,
      data: {
        shop: { id: shop.id, name: shop.name, slug: shop.slug },
        ...shell,
        page,
      },
    });
  } catch (error) {
    return serverError(res, "Error fetching public page:", error);
  }
}

/* ================================================================
   GET /api/storefront/:shopSlug/landing
   ================================================================ */

export async function getPublicStorefrontLanding(req: Request, res: Response) {
  const shopSlug = normalizeSlug(req.params.shopSlug);
  if (shopSlug === null) return notFound(res, "Store not found");

  try {
    const shop = await resolveActiveShop(shopSlug);
    if (!shop) return notFound(res, "Store not found");

    const landingPage = await prisma.landingPage.findFirst({
      where: {
        shopId: shop.id,
        status: "published",
        product: { isActive: true, isBlocked: false },
      },
      orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
      select: {
        id: true,
        title: true,
        template: true,
        status: true,
        isPrimary: true,
        config: true,
        productId: true,
        product: { select: publicLandingProductSelect },
      },
    });

    if (!landingPage || !landingPage.product) {
      return notFound(res, "Landing page not found");
    }

    const shell = await loadShopShell(shop);
    return res.status(200).json({
      success: true,
      data: {
        shop: { id: shop.id, name: shop.name, slug: shop.slug },
        ...shell,
        landingPage: toPublicLandingPage(landingPage),
        product: landingPage.product,
      },
    });
  } catch (error) {
    return serverError(res, "Error fetching public landing page:", error);
  }
}

/* ================================================================
   GET /api/storefront/:shopSlug/landing/:landingId
   ================================================================ */

export async function getPublicStorefrontLandingById(
  req: Request,
  res: Response,
) {
  const shopSlug = normalizeSlug(req.params.shopSlug);
  if (shopSlug === null) return notFound(res, "Store not found");
  const landingId = parseId(req.params.landingId);
  if (landingId === null) return notFound(res, "Landing page not found");

  try {
    const shop = await resolveActiveShop(shopSlug);
    if (!shop) return notFound(res, "Store not found");

    const landingPage = await prisma.landingPage.findFirst({
      where: {
        id: landingId,
        shopId: shop.id,
        status: "published",
        product: { isActive: true, isBlocked: false },
      },
      select: {
        id: true,
        title: true,
        template: true,
        status: true,
        isPrimary: true,
        config: true,
        productId: true,
        product: { select: publicLandingProductSelect },
      },
    });

    if (!landingPage || !landingPage.product) {
      return notFound(res, "Landing page not found");
    }

    const shell = await loadShopShell(shop);
    return res.status(200).json({
      success: true,
      data: {
        shop: { id: shop.id, name: shop.name, slug: shop.slug },
        ...shell,
        landingPage: toPublicLandingPage(landingPage),
        product: landingPage.product,
      },
    });
  } catch (error) {
    return serverError(res, "Error fetching public landing page:", error);
  }
}
