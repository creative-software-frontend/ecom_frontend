import type { Request, Response } from "express";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";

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

async function findPublicProduct(slug: string, filter: ShopFilter) {
  if (filter.shopId !== undefined) {
    return prisma.product.findFirst({
      where: { slug, shopId: filter.shopId, isActive: true, isBlocked: false },
      include: { reviews: true },
    });
  }

  if (filter.shop !== undefined) {
    return prisma.product.findFirst({
      where: {
        slug,
        shop: { slug: filter.shop, status: "active" },
        isActive: true,
        isBlocked: false,
      },
      include: { reviews: true },
    });
  }

  // Single-shop compatibility fallback: oldest matching row wins.
  return prisma.product.findFirst({
    where: { slug, isActive: true, isBlocked: false },
    orderBy: { id: "asc" },
    include: { reviews: true },
  });
}

export async function getProducts(req: Request, res: Response) {
  const filter = readShopFilter(req);
  if (filter === null) return invalidShopId(res);

  try {
    const products = await prisma.product.findMany({
      where: {
        isActive: true,
        isBlocked: false,
        ...(filter.shopId !== undefined && { shopId: filter.shopId }),
        ...(filter.shop !== undefined && {
          shop: { slug: filter.shop, status: "active" },
        }),
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json({ success: true, data: products });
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

    return res.json({ success: true, data: product });
  } catch (error) {
    console.error("Error fetching product:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch product" });
  }
}
