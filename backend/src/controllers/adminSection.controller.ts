import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { buildCatalogSlug } from "../lib/catalogSlug.js";
import { parseId } from "../lib/parseId.js";
import { sendPrismaError } from "../lib/prismaError.js";
import { prisma } from "../lib/prisma.js";
import {
  formatCatalogValidationErrors,
  sectionInputSchema,
  sectionListQuerySchema,
  sectionUpdateInputSchema,
} from "../schemas/catalog.schema.js";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop sections here.",
    });
    return null;
  }
  return shopId;
}

function handleSectionPrismaError(
  error: unknown,
  res: Response,
): Response | null {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return res.status(409).json({
      success: false,
      message: "A section with a similar name already exists.",
      errors: { name: "This name is already taken in your shop." },
    });
  }
  return sendPrismaError(error, res);
}

function notFound(res: Response) {
  return res
    .status(404)
    .json({ success: false, message: "Section not found" });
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
  const where: Prisma.ProductSectionWhereInput = {
    shopId,
    ...(status !== "all" ? { isActive: status === "active" } : {}),
    ...(q
      ? {
          OR: [{ name: { contains: q } }, { slug: { contains: q } }],
        }
      : {}),
  };

  try {
    const [sections, filtered, productGroups] = await Promise.all([
      prisma.productSection.findMany({
        where: { shopId },
        select: { id: true, name: true, isActive: true },
      }),
      prisma.productSection.findMany({ where, orderBy: { name: "asc" } }),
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

export async function createSection(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = sectionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  try {
    const slug = buildCatalogSlug(parsed.data.name, "section");
    const existing = await prisma.productSection.findFirst({
      where: { shopId, slug },
      select: { id: true },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A section with a similar name already exists.",
        errors: { name: "This name is already taken in your shop." },
      });
    }

    const input = parsed.data;
    const section = await prisma.productSection.create({
      data: {
        shopId,
        name: input.name,
        slug,
        description: input.description ?? null,
        isActive: input.isActive,
      },
    });

    void logAudit({
      req,
      action: "section.create",
      entityType: "product_section",
      entityId: section.id,
      targetShopId: shopId,
      metadata: { name: section.name, slug: section.slug },
    });

    return res.status(201).json({ success: true, data: section });
  } catch (error) {
    const handled = handleSectionPrismaError(error, res);
    if (handled) return handled;
    console.error("Error creating section:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateSection(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  const parsed = sectionUpdateInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  try {
    const existing = await prisma.productSection.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res);

    const input = parsed.data;
    const data: Prisma.ProductSectionUpdateInput = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };
    if (Object.keys(data).length === 0) {
      const section = await prisma.productSection.findUnique({ where: { id } });
      return res.status(200).json({ success: true, data: section });
    }
    const section = await prisma.productSection.update({ where: { id }, data });

    void logAudit({
      req,
      action: "section.update",
      entityType: "product_section",
      entityId: section.id,
      targetShopId: shopId,
      metadata: { name: section.name, slug: section.slug },
    });

    return res.status(200).json({ success: true, data: section });
  } catch (error) {
    const handled = handleSectionPrismaError(error, res);
    if (handled) return handled;
    console.error("Error updating section:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteSection(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  try {
    const existing = await prisma.productSection.findFirst({
      where: { id, shopId },
      select: { id: true, name: true, slug: true },
    });
    if (!existing) return notFound(res);

    await prisma.productSection.delete({ where: { id } });

    void logAudit({
      req,
      action: "section.delete",
      entityType: "product_section",
      entityId: existing.id,
      targetShopId: shopId,
      metadata: { name: existing.name, slug: existing.slug },
    });

    return res.status(200).json({ success: true, message: "Section deleted" });
  } catch (error) {
    const handled = handleSectionPrismaError(error, res);
    if (handled) return handled;
    console.error("Error deleting section:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
