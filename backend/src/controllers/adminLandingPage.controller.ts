import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import {
  parseLandingProductIds,
  parseLandingSeo,
  type LandingSeo,
} from "../lib/landingPagePayload.js";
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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
  slug: true,
  productIdsJson: true,
  seoJson: true,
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

type AdminLandingProduct = NonNullable<
  Prisma.LandingPageGetPayload<{
    select: typeof landingPageSelect;
  }>["product"]
>;

const adminLandingProductSelect = {
  id: true,
  name: true,
  slug: true,
  currentPrice: true,
  regularPrice: true,
  inStock: true,
  isActive: true,
  isBlocked: true,
  images: true,
} satisfies Prisma.ProductSelect;

type HydratableLandingRow = {
  id: number;
  slug?: string | null;
  productId: number | null;
  productIdsJson?: Prisma.JsonValue | null;
  seoJson?: Prisma.JsonValue | null;
  product?: AdminLandingProduct | null;
};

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

/** Batch-loads linked active products in the stored order for admin responses. */
async function hydrateLandingRows<T extends HydratableLandingRow>(
  shopId: number,
  rows: readonly T[],
): Promise<
  Array<
    T & {
      slug: string | null;
      seo: LandingSeo;
      productIds: number[];
      products: AdminLandingProduct[];
      product: AdminLandingProduct | null;
    }
  >
> {
  if (rows.length === 0) return [];
  const idsByRow = rows.map((row) =>
    parseLandingProductIds({
      productId: row.productId,
      productIdsJson: row.productIdsJson,
    }),
  );
  const allIds = Array.from(new Set(idsByRow.flat()));
  const fetched =
    allIds.length > 0
      ? await prisma.product.findMany({
          where: {
            shopId,
            id: { in: allIds },
            isActive: true,
            isBlocked: false,
          },
          select: adminLandingProductSelect,
        })
      : [];
  const found = Array.isArray(fetched) ? fetched : [];
  const byId = new Map(found.map((product) => [product.id, product]));

  return rows.map((row, index) => {
    const productIds = idsByRow[index] ?? [];
    const products = productIds
      .map((id) => byId.get(id))
      .filter((product): product is AdminLandingProduct => product !== undefined);
    return {
      ...row,
      slug: row.slug ?? null,
      seo: parseLandingSeo(row.seoJson),
      productIds,
      products,
      product: products[0] ?? null,
    };
  });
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

async function validateBoundProducts(
  productIds: readonly number[],
  shopId: number,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (productIds.length === 0) return { ok: true };
  const found = await prisma.product.findMany({
    where: {
      id: { in: [...productIds] },
      shopId,
      isActive: true,
      isBlocked: false,
    },
    select: { id: true },
  });
  const validIds = new Set(
    (Array.isArray(found) ? found : []).map((product) => product.id),
  );
  if (validIds.size !== productIds.length) {
    return {
      ok: false,
      message: "Select active products from this shop.",
    };
  }
  return { ok: true };
}

async function validateLandingProducts(
  productIds: readonly number[],
  providedProductIds: boolean,
  shopId: number,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (productIds.length === 0) return { ok: true };
  if (!providedProductIds && productIds.length === 1) {
    return validateBoundProduct(productIds[0] ?? null, shopId);
  }
  return validateBoundProducts(productIds, shopId);
}

async function isSlugTaken(
  shopId: number,
  slug: string,
  excludeId?: number,
): Promise<boolean> {
  const existing = await prisma.landingPage.findFirst({
    where: {
      shopId,
      slug,
      ...(excludeId !== undefined ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  return existing != null;
}

function normalizeSeo(value: unknown): Prisma.InputJsonValue {
  const seo = parseLandingSeo(value);
  return {
    metaTitle: seo.metaTitle,
    metaDescription: seo.metaDescription,
    ogImageUrl: seo.ogImageUrl,
  };
}

function normalizeConfig(config: LandingPageConfig): Prisma.InputJsonValue {
  return landingPageConfigSchema.parse(config) as Prisma.InputJsonValue;
}

type WriteExtrasInput = {
  slug: string | null;
  productId: number | null;
  productIds?: number[];
  seo?: unknown;
};

function resolveWriteExtras(
  input: WriteExtrasInput,
  rawBody: unknown,
  fallback: {
    slug: string | null;
    productId: number | null;
    productIdsJson: Prisma.JsonValue | null;
    seoJson: Prisma.JsonValue | null;
  },
) {
  const body = isRecord(rawBody) ? rawBody : {};
  const hasSlug = "slug" in body;
  const hasSeo = "seo" in body;
  const hasProductId = "productId" in body;

  let uniqueProductIds: number[];
  if (Array.isArray(input.productIds)) {
    uniqueProductIds = Array.from(new Set(input.productIds));
  } else if (hasProductId) {
    uniqueProductIds = input.productId !== null ? [input.productId] : [];
  } else {
    uniqueProductIds = parseLandingProductIds({
      productId: fallback.productId,
      productIdsJson: fallback.productIdsJson,
    });
  }

  return {
    slug: hasSlug ? input.slug : fallback.slug,
    productId: uniqueProductIds[0] ?? null,
    productIdsJson: uniqueProductIds,
    seoJson: normalizeSeo(hasSeo ? input.seo : fallback.seoJson),
  };
}

/** Preserve headless config blocks omitted by legacy admin form submissions. */
function resolveUpdatedConfig(
  rawConfig: unknown,
  parsedConfig: LandingPageConfig,
  existingConfig: Prisma.JsonValue,
): LandingPageConfig {
  if (!isRecord(rawConfig)) return parsedConfig;
  const existing = landingPageConfigSchema.safeParse(existingConfig ?? {});
  if (!existing.success) return parsedConfig;
  return {
    ...parsedConfig,
    whyUs: "whyUs" in rawConfig ? parsedConfig.whyUs : existing.data.whyUs,
    design: "design" in rawConfig ? parsedConfig.design : existing.data.design,
    sections:
      "sections" in rawConfig ? parsedConfig.sections : existing.data.sections,
  };
}

function handleLandingPrismaError(
  error: unknown,
  res: Response,
): Response | null {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    const target = error.meta?.target;
    const fields = Array.isArray(target)
      ? target.map((field) => String(field))
      : typeof target === "string"
        ? [target]
        : [];
    if (fields.some((field) => field.includes("slug"))) {
      return validationError(res, { slug: "This URL slug is already in use." });
    }
  }
  return sendPrismaError(error, res);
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
    const [withCounts, hydrated] = await Promise.all([
      attachOrderCounts(shopId, items),
      hydrateLandingRows(shopId, items),
    ]);
    const data = withCounts.map((row, index) => ({
      ...row,
      ...(hydrated[index] ?? {}),
    }));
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
    const [[withCount], [hydrated]] = await Promise.all([
      attachOrderCounts(shopId, [row]),
      hydrateLandingRows(shopId, [row]),
    ]);
    return res.status(200).json({
      success: true,
      data: { ...withCount, ...(hydrated ?? {}) },
    });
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
  const extras = resolveWriteExtras(input, req.body, {
    slug: null,
    productId: null,
    productIdsJson: null,
    seoJson: null,
  });
  if (input.status === "published" && extras.productId === null) {
    return validationError(res, {
      productId: "Select a product before publishing this landing page.",
    });
  }

  const productCheck = await validateLandingProducts(
    extras.productIdsJson,
    input.productIds !== undefined,
    shopId,
  );
  if (!productCheck.ok) {
    return validationError(res, { productId: productCheck.message });
  }

  if (extras.slug !== null && (await isSlugTaken(shopId, extras.slug))) {
    return validationError(res, { slug: "This URL slug is already in use." });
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
          productId: extras.productId,
          slug: extras.slug,
          productIdsJson: extras.productIdsJson,
          seoJson: extras.seoJson,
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

    const [hydrated] = await hydrateLandingRows(shopId, [
      { ...created, orderCount: 0 },
    ]);
    return res.status(201).json({
      success: true,
      data: { ...(hydrated ?? { ...created, orderCount: 0 }), orderCount: 0 },
    });
  } catch (error) {
    const handled = handleLandingPrismaError(error, res);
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
    const extras = resolveWriteExtras(input, req.body, {
      slug: existing.slug ?? null,
      productId: existing.productId,
      productIdsJson: existing.productIdsJson ?? null,
      seoJson: existing.seoJson ?? null,
    });

    const productCheck = await validateLandingProducts(
      extras.productIdsJson,
      input.productIds !== undefined,
      shopId,
    );
    if (!productCheck.ok) {
      return validationError(res, { productId: productCheck.message });
    }
    if (effectiveStatus === "published" && extras.productId === null) {
      return validationError(res, {
        productId: "Select a product before publishing this landing page.",
      });
    }
    if (
      extras.slug !== null &&
      (await isSlugTaken(shopId, extras.slug, id))
    ) {
      return validationError(res, { slug: "This URL slug is already in use." });
    }

    const config = normalizeConfig(
      resolveUpdatedConfig(
        isRecord(req.body) ? req.body.config : undefined,
        input.config,
        existing.config,
      ),
    );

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
        const wasPublishedPrimary =
          existing.status === "published" && existing.isPrimary;
        shouldBePrimary =
          existingPrimary === null &&
          (input.isPrimary || wasPublishedPrimary || existing.status !== "published");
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
          productId: extras.productId,
          slug: extras.slug,
          productIdsJson: extras.productIdsJson,
          seoJson: extras.seoJson,
          isPrimary: shouldBePrimary,
          config,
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

    const [[withCount], [hydrated]] = await Promise.all([
      attachOrderCounts(shopId, [updated]),
      hydrateLandingRows(shopId, [updated]),
    ]);
    return res.status(200).json({
      success: true,
      data: { ...withCount, ...(hydrated ?? {}) },
    });
  } catch (error) {
    const handled = handleLandingPrismaError(error, res);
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
    const productIds = parseLandingProductIds({
      productId: existing.productId,
      productIdsJson: existing.productIdsJson,
    });
    if (nextStatus === "published") {
      if (productIds.length === 0) {
        return validationError(res, {
          productId: "Select a product before publishing this landing page.",
        });
      }
      const productCheck = await validateLandingProducts(
        productIds,
        existing.productIdsJson === null,
        shopId,
      );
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

    const [[withCount], [hydrated]] = await Promise.all([
      attachOrderCounts(shopId, [updated]),
      hydrateLandingRows(shopId, [updated]),
    ]);
    return res.status(200).json({
      success: true,
      data: { ...withCount, ...(hydrated ?? {}) },
    });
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
    const productIds = parseLandingProductIds({
      productId: existing.productId,
      productIdsJson: existing.productIdsJson,
    });
    const productCheck = await validateLandingProducts(
      productIds,
      existing.productIdsJson === null,
      shopId,
    );
    if (!productCheck.ok || productIds.length === 0) {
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

    const [[withCount], [hydrated]] = await Promise.all([
      attachOrderCounts(shopId, [updated]),
      hydrateLandingRows(shopId, [updated]),
    ]);
    return res.status(200).json({
      success: true,
      data: { ...withCount, ...(hydrated ?? {}) },
    });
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
