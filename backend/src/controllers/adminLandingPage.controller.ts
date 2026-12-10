import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendPrismaError } from "../lib/prismaError.js";
import {
  createLandingPageSchema,
  formatLandingPageValidationErrors,
  landingPageConfigSchema,
  updateLandingPageSchema,
  updateLandingPageStatusSchema,
  type LandingPageConfig,
} from "../schemas/landingPage.schema.js";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop landing pages here.",
    });
    return null;
  }
  return shopId;
}

function notFound(res: Response) {
  return res
    .status(404)
    .json({ success: false, message: "Landing page not found" });
}

function validationError(res: Response, errors: Record<string, string>) {
  return res.status(422).json({
    success: false,
    message: "Validation failed",
    errors,
  });
}

const landingPageSelect = {
  id: true,
  shopId: true,
  productId: true,
  title: true,
  template: true,
  status: true,
  isPrimary: true,
  config: true,
  createdAt: true,
  updatedAt: true,
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      currentPrice: true,
      regularPrice: true,
      inStock: true,
      isActive: true,
      isBlocked: true,
      images: true,
    },
  },
} satisfies Prisma.LandingPageSelect;

async function attachOrderCounts<T extends { id: number }>(
  shopId: number,
  rows: readonly T[],
): Promise<Array<T & { orderCount: number }>> {
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.id);
  const counts = await prisma.order.groupBy({
    by: ["landingPageId"],
    where: {
      shopId,
      landingPageId: { in: ids },
      status: { not: "cancelled" },
    },
    _count: { _all: true },
  });
  const byId = new Map<number, number>();
  for (const row of counts) {
    if (row.landingPageId !== null) {
      byId.set(row.landingPageId, row._count._all);
    }
  }
  return rows.map((row) => ({ ...row, orderCount: byId.get(row.id) ?? 0 }));
}

async function findShopLandingPage(id: number, shopId: number) {
  return prisma.landingPage.findFirst({
    where: { id, shopId },
    select: landingPageSelect,
  });
}

async function validateBoundProduct(
  productId: number | null,
  shopId: number,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (productId === null) return { ok: true };
  const product = await prisma.product.findFirst({
    where: { id: productId, shopId, isActive: true, isBlocked: false },
    select: { id: true },
  });
  if (!product) {
    return {
      ok: false,
      message: "Select an active product from this shop.",
    };
  }
  return { ok: true };
}

function normalizeConfig(config: LandingPageConfig): Prisma.InputJsonValue {
  return landingPageConfigSchema.parse(config) as Prisma.InputJsonValue;
}

async function promotePrimaryInTx(
  tx: Prisma.TransactionClient,
  shopId: number,
  landingPageId: number,
): Promise<void> {
  await tx.landingPage.updateMany({
    where: { shopId, id: { not: landingPageId }, isPrimary: true },
    data: { isPrimary: false },
  });
  await tx.landingPage.update({
    where: { id: landingPageId },
    data: { isPrimary: true },
  });
}

export async function listLandingPages(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const items = await prisma.landingPage.findMany({
      where: { shopId },
      select: landingPageSelect,
      orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
    });
    const data = await attachOrderCounts(shopId, items);
    return res.status(200).json({ success: true, data: { items: data } });
  } catch (error) {
    console.error("Error listing landing pages:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function getLandingPageById(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;
  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  try {
    const row = await findShopLandingPage(id, shopId);
    if (!row) return notFound(res);
    const [data] = await attachOrderCounts(shopId, [row]);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Error fetching landing page:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function createLandingPage(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = createLandingPageSchema.safeParse(req.body);
  if (!parsed.success) {
    return validationError(res, formatLandingPageValidationErrors(parsed.error));
  }

  const input = parsed.data;
  if (input.status === "published" && input.productId === null) {
    return validationError(res, {
      productId: "Select a product before publishing this landing page.",
    });
  }

  const productCheck = await validateBoundProduct(input.productId, shopId);
  if (!productCheck.ok) {
    return validationError(res, { productId: productCheck.message });
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      let shouldBePrimary = input.isPrimary && input.status === "published";
      if (input.status === "published" && !shouldBePrimary) {
        const existingPrimary = await tx.landingPage.findFirst({
          where: { shopId, status: "published", isPrimary: true },
          select: { id: true },
        });
        shouldBePrimary = existingPrimary === null;
      }
      if (input.status === "draft") {
        shouldBePrimary = false;
      }

      const row = await tx.landingPage.create({
        data: {
          shopId,
          productId: input.productId,
          title: input.title,
          template: input.template,
          status: input.status,
          isPrimary: false,
          config: normalizeConfig(input.config),
        },
        select: landingPageSelect,
      });

      if (shouldBePrimary) {
        await promotePrimaryInTx(tx, shopId, row.id);
        return { ...row, isPrimary: true };
      }
      return row;
    });

    void logAudit({
      req,
      action: "landing_page.create",
      entityType: "landing_page",
      entityId: created.id,
      targetShopId: shopId,
      metadata: { title: created.title, status: created.status },
    });

    return res.status(201).json({ success: true, data: { ...created, orderCount: 0 } });
  } catch (error) {
    const handled = sendPrismaError(error, res);
    if (handled) return handled;
    console.error("Error creating landing page:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateLandingPage(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;
  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  const parsed = updateLandingPageSchema.safeParse(req.body);
  if (!parsed.success) {
    return validationError(res, formatLandingPageValidationErrors(parsed.error));
  }

  try {
    const existing = await findShopLandingPage(id, shopId);
    if (!existing) return notFound(res);

    const input = parsed.data;
    const effectiveStatus = input.status;
    const effectiveProductId = input.productId;

    const productCheck = await validateBoundProduct(effectiveProductId, shopId);
    if (!productCheck.ok) {
      return validationError(res, { productId: productCheck.message });
    }
    if (effectiveStatus === "published" && effectiveProductId === null) {
      return validationError(res, {
        productId: "Select a product before publishing this landing page.",
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      let shouldBePrimary = input.isPrimary && effectiveStatus === "published";
      if (effectiveStatus === "published" && !shouldBePrimary) {
        const existingPrimary = await tx.landingPage.findFirst({
          where: {
            shopId,
            status: "published",
            isPrimary: true,
            id: { not: id },
          },
          select: { id: true },
        });
        const wasPublishedPrimary = existing.status === "published" && existing.isPrimary;
        shouldBePrimary = existingPrimary === null && (input.isPrimary || wasPublishedPrimary || existing.status !== "published");
      }
      if (effectiveStatus === "draft") {
        shouldBePrimary = false;
      }

      const row = await tx.landingPage.update({
        where: { id },
        data: {
          title: input.title,
          template: input.template,
          status: effectiveStatus,
          productId: effectiveProductId,
          isPrimary: shouldBePrimary,
          config: normalizeConfig(input.config),
        },
        select: landingPageSelect,
      });

      if (shouldBePrimary) {
        await promotePrimaryInTx(tx, shopId, row.id);
        return { ...row, isPrimary: true };
      }
      if (effectiveStatus === "draft" && existing.isPrimary) {
        await tx.landingPage.update({ where: { id }, data: { isPrimary: false } });
        return { ...row, isPrimary: false };
      }
      return row;
    });

    void logAudit({
      req,
      action: "landing_page.update",
      entityType: "landing_page",
      entityId: updated.id,
      targetShopId: shopId,
      metadata: { title: updated.title, status: updated.status },
    });

    const [data] = await attachOrderCounts(shopId, [updated]);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const handled = sendPrismaError(error, res);
    if (handled) return handled;
    console.error("Error updating landing page:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateLandingPageStatus(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;
  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  const parsed = updateLandingPageStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return validationError(res, formatLandingPageValidationErrors(parsed.error));
  }

  try {
    const existing = await findShopLandingPage(id, shopId);
    if (!existing) return notFound(res);

    const nextStatus = parsed.data.status;
    if (nextStatus === "published") {
      if (existing.productId === null) {
        return validationError(res, {
          productId: "Select a product before publishing this landing page.",
        });
      }
      const productCheck = await validateBoundProduct(existing.productId, shopId);
      if (!productCheck.ok) {
        return validationError(res, { productId: productCheck.message });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (nextStatus === "draft") {
        return tx.landingPage.update({
          where: { id },
          data: { status: "draft", isPrimary: false },
          select: landingPageSelect,
        });
      }

      const existingPrimary = await tx.landingPage.findFirst({
        where: { shopId, status: "published", isPrimary: true, id: { not: id } },
        select: { id: true },
      });
      const shouldBePrimary = existingPrimary === null || existing.isPrimary;
      const row = await tx.landingPage.update({
        where: { id },
        data: { status: "published", isPrimary: shouldBePrimary },
        select: landingPageSelect,
      });
      if (shouldBePrimary) {
        await promotePrimaryInTx(tx, shopId, id);
        return { ...row, isPrimary: true };
      }
      return row;
    });

    void logAudit({
      req,
      action: "landing_page.status_update",
      entityType: "landing_page",
      entityId: updated.id,
      targetShopId: shopId,
      metadata: { status: updated.status },
    });

    const [data] = await attachOrderCounts(shopId, [updated]);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Error updating landing page status:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function setPrimaryLandingPage(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;
  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  try {
    const existing = await findShopLandingPage(id, shopId);
    if (!existing) return notFound(res);
    if (existing.status !== "published") {
      return validationError(res, {
        status: "Only a published landing page can be set as primary.",
      });
    }
    const productCheck = await validateBoundProduct(existing.productId, shopId);
    if (!productCheck.ok || existing.productId === null) {
      return validationError(res, {
        productId: "A published primary landing page must have a valid active product.",
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.landingPage.updateMany({
        where: { shopId, isPrimary: true, id: { not: id } },
        data: { isPrimary: false },
      });
      return tx.landingPage.update({
        where: { id },
        data: { isPrimary: true },
        select: landingPageSelect,
      });
    });

    void logAudit({
      req,
      action: "landing_page.primary_set",
      entityType: "landing_page",
      entityId: updated.id,
      targetShopId: shopId,
      metadata: { title: updated.title },
    });

    const [data] = await attachOrderCounts(shopId, [updated]);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Error setting primary landing page:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteLandingPage(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;
  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  try {
    const existing = await findShopLandingPage(id, shopId);
    if (!existing) return notFound(res);

    await prisma.landingPage.delete({ where: { id } });

    void logAudit({
      req,
      action: "landing_page.delete",
      entityType: "landing_page",
      entityId: id,
      targetShopId: shopId,
      metadata: { title: existing.title },
    });

    return res.status(200).json({ success: true, data: { id } });
  } catch (error) {
    const handled = sendPrismaError(error, res);
    if (handled) return handled;
    console.error("Error deleting landing page:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
