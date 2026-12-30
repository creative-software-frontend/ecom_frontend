import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  categoryListQuerySchema,
  formatCatalogValidationErrors,
} from "../schemas/catalog.schema.js";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins manage global categories under /api/admin/super/categories.",
    });
    return null;
  }
  return shopId;
}

function managedByPlatformAdmin(res: Response) {
  return res.status(403).json({
    success: false,
    message:
      "Categories are managed by the platform administrator. Shops can only view and select them.",
  });
}

function countMap(rows: Array<{ name: string | null; count: number }>) {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (!row.name || !row.name.trim()) continue;
    const key = row.name.trim().toLowerCase();
    map.set(key, (map.get(key) ?? 0) + row.count);
  }
  return map;
}

export async function listCategories(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = categoryListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  const { q, status, level } = parsed.data;
  const where: Prisma.GlobalCategoryWhereInput = {
    ...(status !== "all" ? { isActive: status === "active" } : {}),
    ...(level === "parent"
      ? { parentId: null }
      : level === "subcategory"
        ? { parentId: { not: null } }
        : {}),
    ...(q
      ? {
          OR: [{ name: { contains: q } }, { slug: { contains: q } }],
        }
      : {}),
  };

  try {
    const [all, filtered, categoryGroups, subcategoryGroups] =
      await Promise.all([
        prisma.globalCategory.findMany({
          select: { id: true, name: true, parentId: true, isActive: true },
        }),
        prisma.globalCategory.findMany({
          where,
          orderBy: [{ parentId: "asc" }, { name: "asc" }],
          include: {
            parent: { select: { id: true, name: true } },
            _count: { select: { children: true } },
          },
        }),
        prisma.product.groupBy({
          by: ["category"],
          where: { shopId },
          _count: { _all: true },
        }),
        prisma.product.groupBy({
          by: ["subcategory"],
          where: { shopId, subcategory: { not: null } },
          _count: { _all: true },
        }),
      ]);

    const categoryCounts = countMap(
      categoryGroups.map((group) => ({
        name: group.category,
        count: group._count._all,
      })),
    );
    const subcategoryCounts = countMap(
      subcategoryGroups.map((group) => ({
        name: group.subcategory,
        count: group._count._all,
      })),
    );
    const countFor = (category: { name: string; parentId: number | null }) =>
      (category.parentId === null ? categoryCounts : subcategoryCounts).get(
        category.name.trim().toLowerCase(),
      ) ?? 0;

    const counts = {
      total: all.length,
      parents: all.filter((category) => category.parentId === null).length,
      subcategories: all.filter((category) => category.parentId !== null)
        .length,
      active: all.filter((category) => category.isActive).length,
      inactive: all.filter((category) => !category.isActive).length,
      linkedProducts: all.reduce(
        (sum, category) => sum + countFor(category),
        0,
      ),
      empty: all.filter((category) => countFor(category) === 0).length,
    };

    const items = filtered.map((category) => ({
      ...category,
      parentName: category.parent?.name ?? null,
      childrenCount: category._count.children,
      productCount: countFor(category),
    }));

    return res.status(200).json({ success: true, data: { items, counts } });
  } catch (error) {
    console.error("Error fetching categories:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export function createCategory(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}

export function updateCategory(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}

export function deleteCategory(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}
