import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { buildCatalogSlug } from "../lib/catalogSlug.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendPrismaError } from "../lib/prismaError.js";
import {
  brandInputSchema,
  brandListQuerySchema,
  brandUpdateInputSchema,
  categoryInputSchema,
  categoryListQuerySchema,
  categoryUpdateInputSchema,
  formatCatalogValidationErrors,
  sectionInputSchema,
  sectionListQuerySchema,
  sectionUpdateInputSchema,
} from "../schemas/catalog.schema.js";

/* ================================================================
   Shared helpers
   ================================================================ */

function countMap(rows: Array<{ name: string | null; count: number }>) {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (!row.name || !row.name.trim()) continue;
    const key = row.name.trim().toLowerCase();
    map.set(key, (map.get(key) ?? 0) + row.count);
  }
  return map;
}

function handleSlugUniqueError(
  error: unknown,
  res: Response,
  label: "brand" | "category" | "section",
): Response | null {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return res.status(409).json({
      success: false,
      message: `A ${label} with a similar name already exists.`,
      errors: { name: `This ${label} name is already taken.` },
    });
  }
  return sendPrismaError(error, res);
}

function notFound(res: Response, label: string) {
  return res
    .status(404)
    .json({ success: false, message: `${label} not found` });
}

function validationError(res: Response, message: string, field: string) {
  return res.status(422).json({
    success: false,
    message,
    errors: { [field]: message },
  });
}

/* ================================================================
   Global Brands (Super Admin only)
   ================================================================ */

export async function listGlobalBrands(req: Request, res: Response) {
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
        _count: { _all: true },
      }),
    ]);

    const productCounts = countMap(
      groups.map((group) => ({
        name: group.brandName,
        count: group._count._all,
      })),
    );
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
    console.error("Error fetching global brands:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function createGlobalBrand(req: Request, res: Response) {
  const parsed = brandInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  try {
    const slug = buildCatalogSlug(parsed.data.name, "brand");
    const existing = await prisma.globalBrand.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A brand with a similar name already exists.",
        errors: { name: "This brand name is already taken." },
      });
    }

    const input = parsed.data;
    const brand = await prisma.globalBrand.create({
      data: {
        name: input.name,
        slug,
        logoUrl: input.logoUrl ?? null,
        description: input.description ?? null,
        isActive: input.isActive,
      },
    });

    void logAudit({
      req,
      action: "brand.create",
      entityType: "global_brand",
      entityId: brand.id,
      targetShopId: null,
      metadata: { name: brand.name, slug: brand.slug, scope: "global" },
    });

    return res.status(201).json({ success: true, data: brand });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "brand");
    if (handled) return handled;
    console.error("Error creating global brand:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateGlobalBrand(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Brand");

  const parsed = brandUpdateInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  try {
    const existing = await prisma.globalBrand.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Brand");

    const input = parsed.data;
    const brand = await prisma.globalBrand.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    void logAudit({
      req,
      action: "brand.update",
      entityType: "global_brand",
      entityId: brand.id,
      targetShopId: null,
      metadata: { name: brand.name, slug: brand.slug },
    });

    return res.status(200).json({ success: true, data: brand });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "brand");
    if (handled) return handled;
    console.error("Error updating global brand:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteGlobalBrand(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Brand");

  try {
    const existing = await prisma.globalBrand.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!existing) return notFound(res, "Brand");

    await prisma.globalBrand.delete({ where: { id } });

    void logAudit({
      req,
      action: "brand.delete",
      entityType: "global_brand",
      entityId: id,
      targetShopId: null,
      metadata: { name: existing.name },
    });

    return res.status(200).json({
      success: true,
      message: "Brand deleted successfully.",
    });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "brand");
    if (handled) return handled;
    console.error("Error deleting global brand:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/* ================================================================
   Global Categories (Super Admin only)
   ================================================================ */

export async function listGlobalCategories(req: Request, res: Response) {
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
          _count: { _all: true },
        }),
        prisma.product.groupBy({
          by: ["subcategory"],
          where: { subcategory: { not: null } },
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
    console.error("Error fetching global categories:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function createGlobalCategory(req: Request, res: Response) {
  const parsed = categoryInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  const input = parsed.data;
  try {
    let parentId: number | null = null;
    if (input.parentId !== null) {
      const parent = await prisma.globalCategory.findUnique({
        where: { id: input.parentId },
        select: { id: true, parentId: true },
      });
      if (!parent) {
        return validationError(res, "Parent category not found.", "parentId");
      }
      if (parent.parentId !== null) {
        return validationError(
          res,
          "Subcategories can only be placed under a top-level category.",
          "parentId",
        );
      }
      parentId = parent.id;
    }

    const slug = buildCatalogSlug(input.name, "category");
    const existing = await prisma.globalCategory.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A category with a similar name already exists.",
        errors: { name: "This category name is already taken." },
      });
    }

    const category = await prisma.globalCategory.create({
      data: {
        parentId,
        name: input.name,
        slug,
        description: input.description ?? null,
        isActive: input.isActive,
      },
    });

    void logAudit({
      req,
      action: "category.create",
      entityType: "global_category",
      entityId: category.id,
      targetShopId: null,
      metadata: { name: category.name, slug: category.slug, parentId },
    });

    return res.status(201).json({ success: true, data: category });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "category");
    if (handled) return handled;
    console.error("Error creating global category:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateGlobalCategory(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Category");

  const parsed = categoryUpdateInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  try {
    const existing = await prisma.globalCategory.findUnique({
      where: { id },
      include: { _count: { select: { children: true } } },
    });
    if (!existing) return notFound(res, "Category");

    const input = parsed.data;
    let parentId: number | null | undefined;
    if (input.parentId !== undefined && input.parentId !== null) {
      if (input.parentId === id) {
        return validationError(
          res,
          "A category cannot be its own parent.",
          "parentId",
        );
      }
      if (existing._count.children > 0) {
        return validationError(
          res,
          "Remove or move subcategories before converting this into a subcategory.",
          "parentId",
        );
      }
      const parent = await prisma.globalCategory.findUnique({
        where: { id: input.parentId },
        select: { id: true, parentId: true },
      });
      if (!parent || parent.parentId !== null) {
        return validationError(
          res,
          "Subcategories can only be placed under a top-level category.",
          "parentId",
        );
      }
      parentId = parent.id;
    } else if (input.parentId === null) {
      parentId = null;
    }

    const category = await prisma.globalCategory.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(parentId !== undefined ? { parentId } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    void logAudit({
      req,
      action: "category.update",
      entityType: "global_category",
      entityId: category.id,
      targetShopId: null,
      metadata: { name: category.name, slug: category.slug },
    });

    return res.status(200).json({ success: true, data: category });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "category");
    if (handled) return handled;
    console.error("Error updating global category:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteGlobalCategory(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Category");

  try {
    const existing = await prisma.globalCategory.findUnique({
      where: { id },
      include: { _count: { select: { children: true } } },
    });
    if (!existing) return notFound(res, "Category");

    if (existing._count.children > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Cannot delete a category that has subcategories. Delete or move them first.",
      });
    }

    await prisma.globalCategory.delete({ where: { id } });

    void logAudit({
      req,
      action: "category.delete",
      entityType: "global_category",
      entityId: id,
      targetShopId: null,
      metadata: { name: existing.name, slug: existing.slug },
    });

    return res.status(200).json({
      success: true,
      message: "Category deleted successfully.",
    });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "category");
    if (handled) return handled;
    console.error("Error deleting global category:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/* ================================================================
   Global Sections (Super Admin only)
   ================================================================ */

export async function listGlobalSections(req: Request, res: Response) {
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
        where: { section: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const productCounts = countMap(
      productGroups.map((group) => ({
        name: group.section,
        count: group._count._all,
      })),
    );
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
    console.error("Error fetching global sections:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function createGlobalSection(req: Request, res: Response) {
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
    const existing = await prisma.globalProductSection.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A section with a similar name already exists.",
        errors: { name: "This section name is already taken." },
      });
    }

    const input = parsed.data;
    const section = await prisma.globalProductSection.create({
      data: {
        name: input.name,
        slug,
        description: input.description ?? null,
        isActive: input.isActive,
      },
    });

    void logAudit({
      req,
      action: "section.create",
      entityType: "global_product_section",
      entityId: section.id,
      targetShopId: null,
      metadata: { name: section.name, slug: section.slug },
    });

    return res.status(201).json({ success: true, data: section });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "section");
    if (handled) return handled;
    console.error("Error creating global section:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateGlobalSection(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Section");

  const parsed = sectionUpdateInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatCatalogValidationErrors(parsed.error),
    });
  }

  try {
    const existing = await prisma.globalProductSection.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Section");

    const input = parsed.data;
    const data: Prisma.GlobalProductSectionUpdateInput = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };
    if (Object.keys(data).length === 0) {
      const section = await prisma.globalProductSection.findUnique({
        where: { id },
      });
      return res.status(200).json({ success: true, data: section });
    }

    const section = await prisma.globalProductSection.update({
      where: { id },
      data,
    });

    void logAudit({
      req,
      action: "section.update",
      entityType: "global_product_section",
      entityId: section.id,
      targetShopId: null,
      metadata: { name: section.name, slug: section.slug },
    });

    return res.status(200).json({ success: true, data: section });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "section");
    if (handled) return handled;
    console.error("Error updating global section:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteGlobalSection(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Section");

  try {
    const existing = await prisma.globalProductSection.findUnique({
      where: { id },
      select: { id: true, name: true, slug: true },
    });
    if (!existing) return notFound(res, "Section");

    await prisma.globalProductSection.delete({ where: { id } });

    void logAudit({
      req,
      action: "section.delete",
      entityType: "global_product_section",
      entityId: existing.id,
      targetShopId: null,
      metadata: { name: existing.name, slug: existing.slug },
    });

    return res.status(200).json({ success: true, message: "Section deleted" });
  } catch (error) {
    const handled = handleSlugUniqueError(error, res, "section");
    if (handled) return handled;
    console.error("Error deleting global section:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
