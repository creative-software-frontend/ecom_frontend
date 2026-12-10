import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { buildCatalogSlug } from "../lib/catalogSlug.js";
import { parseId } from "../lib/parseId.js";
import { sendPrismaError } from "../lib/prismaError.js";
import { prisma } from "../lib/prisma.js";
import {
  formatCatalogValidationErrors,
  productVariantsListQuerySchema,
  variantOptionInputSchema,
  variantOptionListQuerySchema,
  variantOptionUpdateInputSchema,
} from "../schemas/catalog.schema.js";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop variants here.",
    });
    return null;
  }
  return shopId;
}

function handleVariantPrismaError(
  error: unknown,
  res: Response,
): Response | null {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return res.status(409).json({
      success: false,
      message: "This option already exists for this attribute.",
      errors: { name: "This option already exists for this attribute." },
    });
  }
  return sendPrismaError(error, res);
}

function notFound(res: Response) {
  return res
    .status(404)
    .json({ success: false, message: "Variant option not found" });
}

export async function listVariantOptions(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = variantOptionListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  const { q, status, attribute } = parsed.data;
  const where: Prisma.VariantOptionWhereInput = {
    shopId,
    ...(attribute !== "all" ? { attribute } : {}),
    ...(status !== "all" ? { isActive: status === "active" } : {}),
    ...(q
      ? {
          OR: [{ name: { contains: q } }, { slug: { contains: q } }],
        }
      : {}),
  };

  try {
    const [all, items] = await Promise.all([
      prisma.variantOption.findMany({
        where: { shopId },
        select: { id: true, attribute: true, isActive: true },
      }),
      prisma.variantOption.findMany({
        where,
        orderBy: [{ attribute: "asc" }, { name: "asc" }],
      }),
    ]);

    const counts = {
      total: all.length,
      sizes: all.filter((option) => option.attribute === "size").length,
      colors: all.filter((option) => option.attribute === "color").length,
      active: all.filter((option) => option.isActive).length,
      inactive: all.filter((option) => !option.isActive).length,
    };

    return res.status(200).json({ success: true, data: { items, counts } });
  } catch (error) {
    console.error("Error fetching variant options:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function createVariantOption(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = variantOptionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  try {
    const input = parsed.data;
    const slug = buildCatalogSlug(input.name, "variant");

    const existing = await prisma.variantOption.findFirst({
      where: { shopId, attribute: input.attribute, slug },
      select: { id: true },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "This option already exists for this attribute.",
        errors: { name: "This option already exists for this attribute." },
      });
    }

    const option = await prisma.variantOption.create({
      data: {
        shopId,
        attribute: input.attribute,
        name: input.name,
        slug,
        isActive: input.isActive,
      },
    });

    void logAudit({
      req,
      action: "variant_option.create",
      entityType: "variant_option",
      entityId: option.id,
      targetShopId: shopId,
      metadata: {
        attribute: option.attribute,
        name: option.name,
        slug: option.slug,
      },
    });

    return res.status(201).json({ success: true, data: option });
  } catch (error) {
    const handled = handleVariantPrismaError(error, res);
    if (handled) return handled;
    console.error("Error creating variant option:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateVariantOption(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  const parsed = variantOptionUpdateInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  try {
    const existing = await prisma.variantOption.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res);

    const input = parsed.data;
    const data: Prisma.VariantOptionUpdateInput = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };
    if (Object.keys(data).length === 0) {
      const option = await prisma.variantOption.findUnique({ where: { id } });
      return res.status(200).json({ success: true, data: option });
    }
    const option = await prisma.variantOption.update({ where: { id }, data });

    void logAudit({
      req,
      action: "variant_option.update",
      entityType: "variant_option",
      entityId: option.id,
      targetShopId: shopId,
      metadata: {
        attribute: option.attribute,
        name: option.name,
        slug: option.slug,
      },
    });

    return res.status(200).json({ success: true, data: option });
  } catch (error) {
    const handled = handleVariantPrismaError(error, res);
    if (handled) return handled;
    console.error("Error updating variant option:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteVariantOption(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  try {
    const existing = await prisma.variantOption.findFirst({
      where: { id, shopId },
      select: { id: true, name: true, slug: true, attribute: true },
    });
    if (!existing) return notFound(res);

    await prisma.variantOption.delete({ where: { id } });

    void logAudit({
      req,
      action: "variant_option.delete",
      entityType: "variant_option",
      entityId: existing.id,
      targetShopId: shopId,
      metadata: {
        attribute: existing.attribute,
        name: existing.name,
        slug: existing.slug,
      },
    });

    return res
      .status(200)
      .json({ success: true, message: "Variant option deleted" });
  } catch (error) {
    const handled = handleVariantPrismaError(error, res);
    if (handled) return handled;
    console.error("Error deleting variant option:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function listProductVariants(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = productVariantsListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  const { q, productId } = parsed.data;
  const where: Prisma.ProductVariantWhereInput = {
    product: { shopId },
    ...(productId ? { productId } : {}),
    ...(q
      ? {
          OR: [
            { sku: { contains: q } },
            { size: { contains: q } },
            { color: { contains: q } },
            { product: { name: { contains: q } } },
          ],
        }
      : {}),
  };

  try {
    const [items, all] = await Promise.all([
      prisma.productVariant.findMany({
        where,
        orderBy: [{ product: { name: "asc" } }, { id: "asc" }],
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              isActive: true,
              isBlocked: true,
              currentPrice: true,
            },
          },
        },
      }),
      prisma.productVariant.findMany({
        where: { product: { shopId } },
        select: { productId: true, stock: true },
      }),
    ]);

    const counts = {
      totalVariants: all.length,
      variantProducts: new Set(all.map((variant) => variant.productId)).size,
      outOfStockVariants: all.filter((variant) => variant.stock <= 0).length,
      totalVariantStock: all.reduce((sum, variant) => sum + variant.stock, 0),
    };

    return res.status(200).json({
      success: true,
      data: {
        items: items.map((variant) => ({
          id: variant.id,
          productId: variant.productId,
          productName: variant.product.name,
          productSlug: variant.product.slug,
          productIsActive: variant.product.isActive,
          productIsBlocked: variant.product.isBlocked,
          parentPrice: variant.product.currentPrice,
          size: variant.size,
          color: variant.color,
          sku: variant.sku,
          price: variant.price,
          stock: variant.stock,
          updatedAt: variant.updatedAt,
        })),
        counts,
      },
    });
  } catch (error) {
    console.error("Error fetching product variants:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
