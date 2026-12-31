import type { Request, Response } from "express";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { normalizeProductImages } from "../lib/productImages.js";

interface ShopFilter {
  shopId?: number;
  shop?: string;
}

/** Returns null only when shopId was explicitly provided but is invalid. */
function readShopFilter(req: Request): ShopFilter | null {
  const rawShopId = req.query.shopId;
  const shopId = rawShopId === undefined ? undefined : parseId(rawShopId);
  if (shopId === null) return null;

  const rawShop = req.query.shop;
  const shop =
    typeof rawShop === "string" && rawShop.trim() !== ""
      ? rawShop.trim()
      : undefined;

  return { shopId, shop };
}

function invalidShopId(res: Response) {
  return res.status(400).json({
    success: false,
    message: "Invalid shopId",
  });
}

function missingShopScope(res: Response) {
  return res.status(400).json({
    success: false,
    errors: { shopId: "shopId or shop is required" },
  });
}

const publicProductSelect = {
  id: true,
  slug: true,
  name: true,
  brandName: true,
  category: true,
  subcategory: true,
  section: true,
  currentPrice: true,
  regularPrice: true,
  discountPercent: true,
  inStock: true,
  stockQuantity: true,
  maxOrderQty: true,
  images: true,
  mainImage: true,
  galleryImages: true,
  productType: true,
  sizeOptions: true,
  colorOptions: true,
  badge: true,
  shortDescription: true,
  description: true,
  seo: true,
  specifications: true,
  isFeatured: true,
  isFreeShipping: true,
  rank: true,
  createdAt: true,
  updatedAt: true,
  shop: { select: { id: true, name: true, slug: true } },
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
} as const;

const publicDetailSelect = {
  ...publicProductSelect,
  orderFormConfig: true,
  reviews: {
    where: { status: "approved" },
    select: {
      id: true,
      name: true,
      location: true,
      rating: true,
      comment: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  },
} as const;

const publicWhere = {
  isPublic: true,
  isActive: true,
  isBlocked: false,
  shop: { status: "active" },
} as const;

async function findPublicProduct(slug: string, filter: ShopFilter) {
  const where = {
    ...publicWhere,
    slug,
    ...(filter.shopId !== undefined && { shopId: filter.shopId }),
    ...(filter.shop !== undefined && {
      shop: { ...publicWhere.shop, slug: filter.shop },
    }),
  };

  return prisma.product.findFirst({
    where,
    orderBy: { id: "asc" },
    select: publicDetailSelect,
  });
}

export async function getProducts(req: Request, res: Response) {
  const filter = readShopFilter(req);
  if (filter === null) return invalidShopId(res);
  if (filter.shopId === undefined && filter.shop === undefined) {
    return missingShopScope(res);
  }

  try {
    const products = await prisma.product.findMany({
      where: {
        ...publicWhere,
        ...(filter.shopId !== undefined && { shopId: filter.shopId }),
        ...(filter.shop !== undefined && {
          shop: { ...publicWhere.shop, slug: filter.shop },
        }),
      },
      orderBy: { createdAt: "desc" },
      select: publicProductSelect,
    });
    return res.json({
      success: true,
      data: products.map(normalizeProductImages),
    });
  } catch (error) {
    console.error("Error fetching products:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch products" });
  }
}

export async function getProductBySlug(req: Request, res: Response) {
  const { slug } = req.params;
  if (!slug || typeof slug !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Invalid product slug" });
  }

  const filter = readShopFilter(req);
  if (filter === null) return invalidShopId(res);

  try {
    const product = await findPublicProduct(slug, filter);
    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }

    return res.json({ success: true, data: normalizeProductImages(product) });
  } catch (error) {
    console.error("Error fetching product:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch product" });
  }
}
