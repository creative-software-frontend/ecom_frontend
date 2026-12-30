import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  formatCatalogValidationErrors,
  sectionListQuerySchema,
} from "../schemas/catalog.schema.js";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins manage global sections under /api/admin/super/sections.",
    });
    return null;
  }
  return shopId;
}

function managedByPlatformAdmin(res: Response) {
  return res.status(403).json({
    success: false,
    message:
      "Sections are managed by the platform administrator. Shops can only view and select them.",
  });
}

export async function listSections(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = sectionListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  const { q, status } = parsed.data;
  const where: Prisma.GlobalProductSectionWhereInput = {
    ...(status !== "all" ? { isActive: status === "active" } : {}),
    ...(q
      ? {
          OR: [{ name: { contains: q } }, { slug: { contains: q } }],
        }
      : {}),
  };

  try {
    const [sections, filtered, productGroups] = await Promise.all([
      prisma.globalProductSection.findMany({
        select: { id: true, name: true, isActive: true },
      }),
      prisma.globalProductSection.findMany({ where, orderBy: { name: "asc" } }),
      prisma.product.groupBy({
        by: ["section"],
        where: { shopId, section: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const productCounts = new Map<string, number>();
    for (const group of productGroups) {
      const key = (group.section ?? "").trim().toLowerCase();
      if (!key) continue;
      productCounts.set(key, (productCounts.get(key) ?? 0) + group._count._all);
    }
    const countFor = (name: string) =>
      productCounts.get(name.trim().toLowerCase()) ?? 0;

    const counts = {
      total: sections.length,
      active: sections.filter((section) => section.isActive).length,
      inactive: sections.filter((section) => !section.isActive).length,
      linkedProducts: sections.reduce(
        (sum, section) => sum + countFor(section.name),
        0,
      ),
      empty: sections.filter((section) => countFor(section.name) === 0).length,
    };

    const items = filtered.map((section) => ({
      ...section,
      productCount: countFor(section.name),
    }));

    return res.status(200).json({ success: true, data: { items, counts } });
  } catch (error) {
    console.error("Error fetching sections:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export function createSection(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}

export function updateSection(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}

export function deleteSection(_req: Request, res: Response) {
  return managedByPlatformAdmin(res);
}
