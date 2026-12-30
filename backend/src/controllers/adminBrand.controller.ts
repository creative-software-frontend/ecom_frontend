import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  brandListQuerySchema,
  formatCatalogValidationErrors,
} from "../schemas/catalog.schema.js";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins manage global brands under /api/admin/super/brands.",
    });
    return null;
  }
  return shopId;
}

function managedByPlatformAdmin(res: Response) {
  return res.status(403).json({
    success: false,
    message:
      "Brands are managed by the platform administrator. Shops can only view and select them.",
  });
}

export async function listBrands(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = brandListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  const { q, status } = parsed.data;
  const where: Prisma.GlobalBrandWhereInput = {
    ...(status !== "all" ? { isActive: status === "active" } : {}),
    ...(q
      ? {
          OR: [{ name: { contains: q } }, { slug: { contains: q } }],
        }
      : {}),
  };

  try {
    const [brands, filtered, groups] = await Promise.all([
      prisma.globalBrand.findMany({
        select: { id: true, name: true, isActive: true },
      }),
      prisma.globalBrand.findMany({ where, orderBy: { name: "asc" } }),
      prisma.product.groupBy({
        by: ["brandName"],
        where: { shopId },
        _count: { _all: true },
      }),
    ]);

    const productCounts = new Map<string, number>();
    for (const group of groups) {
      const key = group.brandName.trim().toLowerCase();
      productCounts.set(key, (productCounts.get(key) ?? 0) + group._count._all);
    }
    const countFor = (name: string) =>
      productCounts.get(name.trim().toLowerCase()) ?? 0;

    const counts = {
      total: brands.length,
      active: brands.filter((brand) => brand.isActive).length,
      inactive: brands.filter((brand) => !brand.isActive).length,
      linkedProducts: brands.reduce(
        (sum, brand) => sum + countFor(brand.name),
        0,
      ),
      empty: brands.filter((brand) => countFor(brand.name) === 0).length,
    };

    const items = filtered.map((brand) => ({
      ...brand,
      productCount: countFor(brand.name),
    }));

    return res.status(200).json({ success: true, data: { items, counts } });
  } catch (error) {
    console.error("Error fetching brands:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export function createBrand(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}

export function updateBrand(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}

export function deleteBrand(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}
