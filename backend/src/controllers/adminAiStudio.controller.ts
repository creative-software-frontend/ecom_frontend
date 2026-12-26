import type { Request, Response } from "express";
import {
  buildIdeasFromProducts,
  generateAiDrafts,
  utcDateKey,
  type AiProductSnapshot,
} from "../lib/aiContentGenerator.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  aiCreateLibraryItemSchema,
  aiDismissIdeaSchema,
  aiGenerateSchema,
  aiIdParamSchema,
  aiIdeasQuerySchema,
  aiLibraryQuerySchema,
  aiUpdateSettingsSchema,
} from "../schemas/aiStudio.schema.js";

/* ================================================================
   Shop scope guard — every handler below uses req.user.shopId only.
   ================================================================ */

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (typeof shopId !== "number" || !Number.isInteger(shopId) || shopId <= 0) {
    res.status(403).json({
      success: false,
      message: "Shop access required.",
    });
    return null;
  }
  return shopId;
}

function dailyLimitReached(res: Response) {
  return res.status(429).json({
    success: false,
    message: "Daily AI generation limit reached.",
  });
}

async function getUsedToday(shopId: number, today: string): Promise<number> {
  const usage = await prisma.aiGenerationUsage.findUnique({
    where: { shopId_usageDate: { shopId, usageDate: today } },
    select: { usedCount: true },
  });
  return usage?.usedCount ?? 0;
}

/* ================================================================
   Products & idea cards
   ================================================================ */

export async function listAiStudioProducts(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const items = await prisma.product.findMany({
      where: { shopId, isActive: true, isBlocked: false },
      orderBy: [{ salesCount: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        category: true,
        currentPrice: true,
        stockQuantity: true,
        salesCount: true,
        isFeatured: true,
        images: true,
      },
    });

    return res.json({
      success: true,
      data: {
        items: items.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          priceBdt: item.currentPrice,
          stock: item.stockQuantity,
          salesCount: item.salesCount,
          isFeatured: item.isFeatured,
          images: item.images,
        })),
      },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

export async function listAiIdeas(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = aiIdeasQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { batch } = parsed.data;
  const today = utcDateKey();

  try {
    const [rows, dismissals] = await Promise.all([
      prisma.product.findMany({
        where: { shopId, isActive: true, isBlocked: false },
        take: 40,
        select: {
          id: true,
          name: true,
          category: true,
          currentPrice: true,
          stockQuantity: true,
          salesCount: true,
          isFeatured: true,
          stockAlertQty: true,
          images: true,
        },
      }),
      prisma.aiIdeaDismissal.findMany({
        where: { shopId, dismissedDate: today },
        select: { ideaKey: true },
      }),
    ]);

    const snapshots: AiProductSnapshot[] = rows;
    const dismissedKeys = new Set(dismissals.map((row) => row.ideaKey));
    const visibleIdeas = buildIdeasFromProducts(snapshots, batch).filter(
      (idea) => !dismissedKeys.has(idea.id),
    );

    return res.json({
      success: true,
      data: {
        batch,
        date: today,
        items: visibleIdeas,
        dismissedCount: dismissals.length,
      },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

export async function dismissAiIdea(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = aiDismissIdeaSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { ideaKey } = parsed.data;
  const today = utcDateKey();

  try {
    await prisma.aiIdeaDismissal.upsert({
      where: {
        shopId_ideaKey_dismissedDate: { shopId, ideaKey, dismissedDate: today },
      },
      create: { shopId, ideaKey, dismissedDate: today },
      update: {},
    });

    return res.json({
      success: true,
      data: { ideaKey, dismissedDate: today },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

export async function restoreAiIdeas(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const today = utcDateKey();

  try {
    const result = await prisma.aiIdeaDismissal.deleteMany({
      where: { shopId, dismissedDate: today },
    });

    return res.json({
      success: true,
      data: { restoredCount: result.count },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

/* ================================================================
   Deterministic content generation (template_preview, no LLM calls)
   ================================================================ */

export async function generateAiContent(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = aiGenerateSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;
  const today = utcDateKey();

  try {
    let product: { id: number; name: string; currentPrice: number } | null =
      null;
    if (data.productId != null) {
      product = await prisma.product.findFirst({
        where: {
          id: data.productId,
          shopId,
          isActive: true,
          isBlocked: false,
        },
        select: { id: true, name: true, currentPrice: true },
      });
      if (!product) {
        return res.status(404).json({
          success: false,
          message: "Product not found.",
        });
      }
    }

    const settings = await prisma.aiStudioSettings.upsert({
      where: { shopId },
      create: { shopId },
      update: {},
    });

    if (data.count > settings.dailyLimit) return dailyLimitReached(res);

    const usedToday = await prisma.$transaction(async (tx) => {
      await tx.aiGenerationUsage.upsert({
        where: { shopId_usageDate: { shopId, usageDate: today } },
        create: { shopId, usageDate: today, usedCount: 0 },
        update: {},
      });

      const reserved = await tx.aiGenerationUsage.updateMany({
        where: {
          shopId,
          usageDate: today,
          usedCount: { lte: settings.dailyLimit - data.count },
        },
        data: { usedCount: { increment: data.count } },
      });

      if (reserved.count !== 1) return null;

      const usage = await tx.aiGenerationUsage.findUniqueOrThrow({
        where: { shopId_usageDate: { shopId, usageDate: today } },
        select: { usedCount: true },
      });
      return usage.usedCount;
    });

    if (usedToday === null) return dailyLimitReached(res);

    const drafts = generateAiDrafts({
      mode: data.mode,
      productId: product?.id ?? null,
      productName: product?.name ?? (data.topic || "Your product"),
      currentPrice: product?.currentPrice ?? null,
      topic: data.topic,
      angle: data.angle,
      language: data.language,
      tone: data.tone,
      count: data.count,
    });

    return res.json({
      success: true,
      data: {
        items: drafts,
        usedToday,
        dailyLimit: settings.dailyLimit,
        providerMode: "template_preview",
      },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

/* ================================================================
   Saved content library
   ================================================================ */

export async function listAiLibrary(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = aiLibraryQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { mode } = parsed.data;

  try {
    const [items, groups] = await Promise.all([
      prisma.aiContentItem.findMany({
        where: { shopId, ...(mode !== "all" ? { mode } : {}) },
        orderBy: { createdAt: "desc" },
      }),
      prisma.aiContentItem.groupBy({
        by: ["mode"],
        where: { shopId },
        _count: { _all: true },
      }),
    ]);

    const counts = {
      all: 0,
      ad_copy: 0,
      video_script: 0,
      hooks: 0,
    };
    for (const group of groups) {
      if (
        group.mode === "ad_copy" ||
        group.mode === "video_script" ||
        group.mode === "hooks"
      ) {
        counts[group.mode] = group._count._all;
        counts.all += group._count._all;
      }
    }

    return res.json({
      success: true,
      data: { mode, items, counts },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

export async function createAiLibraryItem(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = aiCreateLibraryItemSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;

  try {
    if (data.productId != null) {
      const product = await prisma.product.findFirst({
        where: { id: data.productId, shopId },
        select: { id: true },
      });
      if (!product) {
        return res.status(404).json({
          success: false,
          message: "Product not found.",
        });
      }
    }

    const item = await prisma.aiContentItem.create({
      data: {
        shopId,
        productId: data.productId ?? null,
        productName: data.productName,
        mode: data.mode,
        angle: data.angle,
        language: data.language,
        tone: data.tone,
        title: data.title,
        body: data.body,
      },
    });

    return res.status(201).json({ success: true, data: item });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

export async function deleteAiLibraryItem(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = aiIdParamSchema.safeParse(req.params.id);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const id = parsed.data;

  try {
    const result = await prisma.aiContentItem.deleteMany({
      where: { id, shopId },
    });
    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Content item not found.",
      });
    }

    return res.json({ success: true, data: { deleted: true } });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

/* ================================================================
   Settings & Ad Doctor (placeholder while no live AI is connected)
   ================================================================ */

export async function getAiStudioSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const today = utcDateKey();

  try {
    const settings = await prisma.aiStudioSettings.upsert({
      where: { shopId },
      create: { shopId },
      update: {},
    });
    const usedToday = await getUsedToday(shopId, today);

    return res.json({
      success: true,
      data: { ...settings, usedToday, aiConnected: false },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

export async function updateAiStudioSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = aiUpdateSettingsSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { data } = parsed;
  const today = utcDateKey();

  try {
    // autoWriteTopCopies stays false until a live AI provider is connected.
    const updated = await prisma.aiStudioSettings.upsert({
      where: { shopId },
      create: { shopId, ...data, autoWriteTopCopies: false },
      update: { ...data, autoWriteTopCopies: false },
    });
    const usedToday = await getUsedToday(shopId, today);

    return res.json({
      success: true,
      data: { ...updated, usedToday, aiConnected: false },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

export async function getAiAdDoctor(req: Request, res: Response) {
  if (getShopIdOrForbid(req, res) === null) return;

  return res.json({
    success: true,
    data: { connected: false, summary: null, rows: [] },
  });
}
