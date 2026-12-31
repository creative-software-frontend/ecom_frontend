import type { Prisma } from "../../generated/prisma/client.js";
import {
  DEFAULT_LANDING_PAGE_CONFIG,
  landingPageConfigSchema,
  landingSeoSchema,
  resolveLandingSections,
  type LandingPageConfig,
  type LandingSectionItem,
} from "../schemas/landingPage.schema.js";
import { prisma } from "./prisma.js";
import { normalizeProductImages } from "./productImages.js";

export type LandingSeo = {
  metaTitle: string;
  metaDescription: string;
  ogImageUrl: string | null;
};

function defineProductSelect<T extends Prisma.ProductSelect>(select: T): T {
  return select;
}

/** Public product projection — never includes buyingPrice. */
export const publicProductSelect = defineProductSelect({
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
  mainImage: true,
  galleryImages: true,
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

export const publicProductDetailSelect = defineProductSelect({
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

export const publicLandingProductSelect = defineProductSelect({
  ...publicProductDetailSelect,
});

export const headlessLandingPageSelect = {
  id: true,
  slug: true,
  productId: true,
  productIdsJson: true,
  seoJson: true,
  title: true,
  template: true,
  status: true,
  isPrimary: true,
  config: true,
  updatedAt: true,
} satisfies Prisma.LandingPageSelect;

export type HeadlessLandingPageRow = {
  id: number;
  slug: string | null;
  productId: number | null;
  productIdsJson: Prisma.JsonValue | null;
  seoJson: Prisma.JsonValue | null;
  title: string;
  template: string;
  status: string;
  isPrimary: boolean;
  config: Prisma.JsonValue;
  updatedAt: Date;
};

export function parseLandingSeo(value: unknown): LandingSeo {
  const parsed = landingSeoSchema.safeParse(value ?? {});
  if (!parsed.success) {
    return { metaTitle: "", metaDescription: "", ogImageUrl: null };
  }
  return {
    metaTitle: parsed.data.metaTitle,
    metaDescription: parsed.data.metaDescription,
    ogImageUrl: parsed.data.ogImageUrl ?? null,
  };
}

export function parseLandingConfig(
  value: Prisma.JsonValue | null | undefined,
): LandingPageConfig {
  const parsed = landingPageConfigSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_LANDING_PAGE_CONFIG;
}

export function parseLandingProductIds(page: {
  productId: number | null;
  productIdsJson: Prisma.JsonValue | null | undefined;
}): number[] {
  const raw = page.productIdsJson;
  if (Array.isArray(raw)) {
    const ids = Array.from(
      new Set(
        raw
          .map((value) =>
            typeof value === "number" ? Math.trunc(value) : Number(value),
          )
          .filter((value) => Number.isSafeInteger(value) && value > 0),
      ),
    ).slice(0, 20);
    if (ids.length > 0) return ids;
  }
  return page.productId !== null && page.productId > 0 ? [page.productId] : [];
}

function sectionData(
  section: LandingSectionItem,
  config: LandingPageConfig,
): unknown {
  switch (section.type) {
    case "hero":
      return config.hero;
    case "benefits":
      return config.benefits;
    case "why_us":
      return config.whyUs;
    case "gallery":
      return config.gallery;
    case "reviews":
      return config.reviews;
    case "faq":
      return config.faq;
    case "order_form":
      return {
        orderSection: config.orderSection,
        contactBar: config.contactBar,
      };
  }
}

export function toHeadlessLandingPage(
  page: HeadlessLandingPageRow,
  productIds: number[],
): {
  id: number;
  slug: string | null;
  title: string;
  template: string;
  status: string;
  isPrimary: boolean;
  productId: number | null;
  productIds: number[];
  seo: LandingSeo;
  design: LandingPageConfig["design"];
  sections: Array<{
    id: string;
    type: LandingSectionItem["type"];
    label: string | null;
    visible: boolean;
    data: unknown;
  }>;
  config: LandingPageConfig;
  updatedAt: Date;
} {
  const config = parseLandingConfig(page.config);
  const sections = resolveLandingSections(config).map((section) => ({
    id: section.id,
    type: section.type,
    label: section.label ?? null,
    visible: section.visible,
    data: sectionData(section, config),
  }));

  return {
    id: page.id,
    slug: page.slug,
    title: page.title,
    template: page.template,
    status: page.status,
    isPrimary: page.isPrimary,
    productId: page.productId,
    productIds,
    seo: parseLandingSeo(page.seoJson),
    design: config.design,
    sections,
    config,
    updatedAt: page.updatedAt,
  };
}

export type PublicLandingProduct = Omit<
  Prisma.ProductGetPayload<{
    select: typeof publicLandingProductSelect;
  }>,
  "images" | "mainImage" | "galleryImages"
> & {
  images: string[];
  mainImage: string | null;
  galleryImages: string[];
};

function isPublicLandingProduct(value: unknown): value is PublicLandingProduct {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    "isActive" in value &&
    value.isActive === true &&
    "isBlocked" in value &&
    value.isBlocked === false
  );
}

export async function loadLandingProducts(
  shopId: number,
  productIds: readonly number[],
  legacyProduct?: unknown,
): Promise<PublicLandingProduct[]> {
  if (productIds.length === 0) return [];
  const rows = await prisma.product.findMany({
    where: {
      shopId,
      id: { in: [...productIds] },
      isActive: true,
      isBlocked: false,
    },
    select: publicLandingProductSelect,
  });
  const found = Array.isArray(rows) ? rows : [];
  const byId = new Map(found.map((product) => [product.id, product]));
  const ordered: PublicLandingProduct[] = [];
  for (const id of productIds) {
    const product = byId.get(id);
    if (product) ordered.push(normalizeProductImages(product));
  }
  if (ordered.length === 0 && isPublicLandingProduct(legacyProduct)) {
    ordered.push(normalizeProductImages(legacyProduct));
  }
  return ordered;
}

/**
 * Builds the shared headless landing payload for public storefront and
 * API-key authenticated external consumers. Returns null when no active,
 * non-blocked product is linked to the published page.
 */
export async function buildHeadlessLandingPayload<TShell extends object>(
  shop: { id: number; name: string; slug: string },
  shell: TShell,
  page: HeadlessLandingPageRow & { product?: unknown },
) {
  const productIds = parseLandingProductIds(page);
  const products = await loadLandingProducts(shop.id, productIds, page.product);
  if (products.length === 0) return null;

  return {
    shop: { id: shop.id, name: shop.name, slug: shop.slug },
    ...shell,
    landingPage: toHeadlessLandingPage(page, productIds),
    products,
    product: products[0] ?? null,
  };
}
