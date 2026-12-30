import type { Request, Response } from "express";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";

/**
 * Catalog options for the super-admin product form.
 * Brands, categories, and sections are global platform records;
 * variant options (size/color) remain shop-scoped.
 */
export async function getShopCatalogOptions(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(404).json({ success: false, message: "Shop not found" });
  }

  try {
    const shop = await prisma.shop.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!shop) {
      return res
        .status(404)
        .json({ success: false, message: "Shop not found" });
    }

    const [brands, categories, sections, sizeOptions, colorOptions] =
      await Promise.all([
        prisma.globalBrand.findMany({
          where: { isActive: true },
          select: { id: true, name: true, slug: true },
          orderBy: { name: "asc" },
        }),
        prisma.globalCategory.findMany({
          where: { isActive: true },
          select: { id: true, name: true, slug: true, parentId: true },
          orderBy: [{ parentId: "asc" }, { name: "asc" }],
        }),
        prisma.globalProductSection.findMany({
          where: { isActive: true },
          select: { id: true, name: true, slug: true },
          orderBy: { name: "asc" },
        }),
        prisma.variantOption.findMany({
          where: { shopId: id, isActive: true, attribute: "size" },
          select: { id: true, name: true, slug: true, attribute: true },
          orderBy: { name: "asc" },
        }),
        prisma.variantOption.findMany({
          where: { shopId: id, isActive: true, attribute: "color" },
          select: { id: true, name: true, slug: true, attribute: true },
          orderBy: { name: "asc" },
        }),
      ]);

    return res.status(200).json({
      success: true,
      data: { brands, categories, sections, sizeOptions, colorOptions },
    });
  } catch (error) {
    console.error("Error fetching shop catalog options:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
