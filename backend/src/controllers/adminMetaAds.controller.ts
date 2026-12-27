import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import type {
  MetaAdCampaign,
  MetaAdCreative,
  MetaAdExpense,
  MetaAdsAccountLimits,
  MetaAdsSettings,
} from "../../generated/prisma/client.js";
import {
  calcPercent,
  calcRealCpaBdt,
  calcRoas,
  formatDateKey,
  toDecimal,
  usdToBdtFixed2,
  usdToBdtRounded,
} from "../lib/metaAdsMath.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  metaCampaignsQuerySchema,
  metaCampaignStatusBodySchema,
  metaConnectSchema,
  metaCreateCampaignSchema,
  metaCreateCreativeSchema,
  metaCreateExpenseSchema,
  metaCreativesQuerySchema,
  metaExpensesQuerySchema,
  metaIdParamSchema,
  metaUpdateCampaignSchema,
  metaUpdateCreativeSchema,
  metaUpdateLimitsSchema,
  metaUpdateSettingsSchema,
} from "../schemas/metaAds.schema.js";

/* ================================================================
   Meta Ads — shop-scoped preview/sync ledger.
   Every handler uses req.user.shopId only; never body/query/params.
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

function parseRouteId(req: Request, res: Response): number | null {
  const parsed = metaIdParamSchema.safeParse(req.params.id);
  if (!parsed.success) {
    sendValidationError(res, parsed.error);
    return null;
  }
  return parsed.data;
}

function badRequest(res: Response, message: string) {
  return res.status(422).json({ success: false, message });
}

function notFound(res: Response, message = "Not found.") {
  return res.status(404).json({ success: false, message });
}

function conflict(res: Response, message: string) {
  return res.status(409).json({ success: false, message });
}

function internalError(res: Response) {
  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
}

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function serializeSettings(settings: MetaAdsSettings) {
  return {
    id: settings.id,
    shopId: settings.shopId,
    connected: settings.connected,
    accountName: settings.accountName,
    adAccountId: settings.adAccountId,
    usdRate: settings.usdRate.toFixed(4),
    targetRealCpaBdt: settings.targetRealCpaBdt,
    syncFrequency: settings.syncFrequency,
    attributionWindow: settings.attributionWindow,
    hasAccessToken: settings.accessTokenEncrypted !== null,
    connectionMode: settings.connectionMode,
    tokenExpiresAt: settings.tokenExpiresAt,
    lastSyncedAt: settings.lastSyncedAt,
    createdAt: settings.createdAt,
    updatedAt: settings.updatedAt,
  };
}

function serializeLimits(
  limits: MetaAdsAccountLimits,
  activeCampaigns: number,
) {
  return {
    id: limits.id,
    shopId: limits.shopId,
    accountName: limits.accountName,
    adAccountId: limits.adAccountId,
    accountHealth: limits.accountHealth,
    paymentCardLast4: limits.paymentCardLast4,
    dailySpendLimitUsd: limits.dailySpendLimitUsd.toFixed(2),
    monthlySpendLimitUsd: limits.monthlySpendLimitUsd.toFixed(2),
    currentDailySpendUsd: limits.currentDailySpendUsd.toFixed(2),
    currentMonthlySpendUsd: limits.currentMonthlySpendUsd.toFixed(2),
    maxActiveCampaigns: limits.maxActiveCampaigns,
    activeCampaigns,
    alertsEnabled: limits.alertsEnabled,
    spendCapWarningEnabled: limits.spendCapWarningEnabled,
    spendCapWarningPercent: limits.spendCapWarningPercent,
    highReturnEnabled: limits.highReturnEnabled,
    highReturnRateAlertPercent: limits.highReturnRateAlertPercent,
    highCpaEnabled: limits.highCpaEnabled,
    highRealCpaAlertBdt: limits.highRealCpaAlertBdt,
    createdAt: limits.createdAt,
    updatedAt: limits.updatedAt,
  };
}

function serializeCampaign(row: MetaAdCampaign) {
  return {
    id: row.id,
    shopId: row.shopId,
    externalCampaignId: row.externalCampaignId,
    name: row.name,
    objective: row.objective,
    status: row.status,
    verdict: row.verdict,
    spendUsd: row.spendUsd.toFixed(2),
    clicks: row.clicks,
    ctr: row.ctr.toFixed(2),
    orders: row.orders,
    delivered: row.delivered,
    returned: row.returned,
    revenueBdt: row.revenueBdt,
    recommendation: row.recommendation,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function serializeCreative(row: MetaAdCreative) {
  return {
    id: row.id,
    shopId: row.shopId,
    campaignId: row.campaignId,
    title: row.title,
    format: row.format,
    campaignName: row.campaignName,
    hook: row.hook,
    spendUsd: row.spendUsd.toFixed(2),
    ctr: row.ctr.toFixed(2),
    orders: row.orders,
    delivered: row.delivered,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function serializeExpense(row: MetaAdExpense, usdRate?: Prisma.Decimal) {
  return {
    id: row.id,
    shopId: row.shopId,
    campaignId: row.campaignId,
    expenseDate: row.expenseDate,
    campaignName: row.campaignName,
    description: row.description,
    amountUsd: row.amountUsd.toFixed(2),
    ...(usdRate
      ? { amountBdt: usdToBdtFixed2(row.amountUsd, usdRate).toFixed(2) }
      : {}),
    category: row.category,
    status: row.status,
    expenseVoucherId: row.expenseVoucherId,
    syncedAt: row.syncedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function expenseDetails(entry: MetaAdExpense): string {
  return `${entry.campaignName} - ${entry.description || entry.category} ($${entry.amountUsd.toFixed(2)})`.slice(
    0,
    500,
  );
}

async function verifyCampaignOwnership(
  campaignId: number,
  shopId: number,
): Promise<{ id: number; name: string } | null> {
  return prisma.metaAdCampaign.findFirst({
    where: { id: campaignId, shopId },
    select: { id: true, name: true },
  });
}

/* ================================================================
   Summary
   ================================================================ */

export async function getMetaAdsSummary(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const settings = await prisma.metaAdsSettings.upsert({
      where: { shopId },
      create: { shopId },
      update: {},
    });

    const today = startOfUtcDay(new Date());
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

    const [campaigns, creatives, expenses, limits] = await Promise.all([
      prisma.metaAdCampaign.findMany({ where: { shopId } }),
      prisma.metaAdCreative.findMany({ where: { shopId } }),
      prisma.metaAdExpense.findMany({
        where: { shopId, expenseDate: { gte: sevenDaysAgo } },
      }),
      prisma.metaAdsAccountLimits.findUnique({
        where: { shopId },
        select: {
          alertsEnabled: true,
          highReturnEnabled: true,
          highReturnRateAlertPercent: true,
        },
      }),
    ]);

    const highReturnAlertsActive =
      (limits?.alertsEnabled ?? true) && (limits?.highReturnEnabled ?? true);
    const highReturnThreshold = limits?.highReturnRateAlertPercent ?? 35;

    let spendUsd = new Prisma.Decimal(0);
    let orders = 0;
    let delivered = 0;
    let returned = 0;
    let revenueBdt = 0;
    let topScale = 0;
    let highReturn = 0;

    for (const campaign of campaigns) {
      spendUsd = spendUsd.add(campaign.spendUsd);
      orders += campaign.orders;
      delivered += campaign.delivered;
      returned += campaign.returned;
      revenueBdt += campaign.revenueBdt;
      if (campaign.verdict === "scale" && campaign.status === "active") {
        topScale += 1;
      }
      if (
        highReturnAlertsActive &&
        campaign.returned > 0 &&
        campaign.orders > 0 &&
        toDecimal(calcPercent(campaign.returned, campaign.orders)).gte(
          highReturnThreshold,
        )
      ) {
        highReturn += 1;
      }
    }

    const fatigueCount = creatives.filter(
      (creative) => creative.status === "fatigue",
    ).length;

    const trendsByDate = new Map<
      string,
      { spendUsd: Prisma.Decimal; expenseCount: number }
    >();
    for (const expense of expenses) {
      const key = formatDateKey(expense.expenseDate);
      const bucket = trendsByDate.get(key) ?? {
        spendUsd: new Prisma.Decimal(0),
        expenseCount: 0,
      };
      bucket.spendUsd = bucket.spendUsd.add(expense.amountUsd);
      bucket.expenseCount += 1;
      trendsByDate.set(key, bucket);
    }

    const dailyTrends = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(sevenDaysAgo);
      day.setUTCDate(sevenDaysAgo.getUTCDate() + index);
      const key = formatDateKey(day);
      const bucket = trendsByDate.get(key) ?? {
        spendUsd: new Prisma.Decimal(0),
        expenseCount: 0,
      };
      return {
        date: key,
        spendUsd: bucket.spendUsd.toFixed(2),
        spendBdt: usdToBdtRounded(bucket.spendUsd, settings.usdRate),
        expenseCount: bucket.expenseCount,
      };
    });

    return res.json({
      success: true,
      data: {
        kpis: {
          spendUsd: spendUsd.toFixed(2),
          spendBdt: usdToBdtRounded(spendUsd, settings.usdRate),
          orders,
          delivered,
          returned,
          deliveryRate: calcPercent(delivered, orders),
          realCpaBdt: calcRealCpaBdt(spendUsd, delivered, settings.usdRate),
          roas: calcRoas(revenueBdt, spendUsd, settings.usdRate),
        },
        alerts: { topScale, highReturn, fatigueCount },
        dailyTrends,
        usdRate: settings.usdRate.toFixed(4),
        targetRealCpaBdt: settings.targetRealCpaBdt,
        connection: {
          connected: settings.connected,
          accountName: settings.accountName,
          adAccountId: settings.adAccountId,
          lastSyncedAt: settings.lastSyncedAt,
        },
      },
    });
  } catch {
    return internalError(res);
  }
}

/* ================================================================
   Settings, connection & manual preview sync
   ================================================================ */

export async function getMetaAdsSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const settings = await prisma.metaAdsSettings.upsert({
      where: { shopId },
      create: { shopId },
      update: {},
    });
    return res.json({ success: true, data: serializeSettings(settings) });
  } catch {
    return internalError(res);
  }
}

export async function updateMetaAdsSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaUpdateSettingsSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;
  const mirrorToLimits =
    data.accountName !== undefined || data.adAccountId !== undefined;

  try {
    const settings = await prisma.$transaction(async (tx) => {
      const updated = await tx.metaAdsSettings.upsert({
        where: { shopId },
        create: { shopId, ...data },
        update: data,
      });

      if (mirrorToLimits) {
        const limits = await tx.metaAdsAccountLimits.findUnique({
          where: { shopId },
          select: { id: true },
        });
        if (limits) {
          await tx.metaAdsAccountLimits.update({
            where: { shopId },
            data: {
              ...(data.accountName !== undefined
                ? { accountName: data.accountName }
                : {}),
              ...(data.adAccountId !== undefined
                ? { adAccountId: data.adAccountId }
                : {}),
            },
          });
        }
      }

      return updated;
    });

    return res.json({ success: true, data: serializeSettings(settings) });
  } catch {
    return internalError(res);
  }
}

export async function connectMetaAds(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaConnectSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { accountName, adAccountId, usdRate } = parsed.data;
  const now = new Date();

  try {
    const settings = await prisma.$transaction(async (tx) => {
      const updated = await tx.metaAdsSettings.upsert({
        where: { shopId },
        create: {
          shopId,
          connected: true,
          accountName,
          adAccountId,
          ...(usdRate !== undefined ? { usdRate } : {}),
          connectionMode: "manual",
          lastSyncedAt: now,
        },
        update: {
          connected: true,
          accountName,
          adAccountId,
          ...(usdRate !== undefined ? { usdRate } : {}),
          connectionMode: "manual",
          lastSyncedAt: now,
        },
      });

      await tx.metaAdsAccountLimits.upsert({
        where: { shopId },
        create: { shopId, accountName, adAccountId },
        update: { accountName, adAccountId },
      });

      return updated;
    });

    return res.json({ success: true, data: serializeSettings(settings) });
  } catch {
    return internalError(res);
  }
}

export async function disconnectMetaAds(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const settings = await prisma.metaAdsSettings.upsert({
      where: { shopId },
      create: {
        shopId,
        connected: false,
        accessTokenEncrypted: null,
        tokenExpiresAt: null,
        connectionMode: "manual",
      },
      update: {
        connected: false,
        accessTokenEncrypted: null,
        tokenExpiresAt: null,
        connectionMode: "manual",
      },
    });
    return res.json({ success: true, data: serializeSettings(settings) });
  } catch {
    return internalError(res);
  }
}

export async function syncMetaAds(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const settings = await prisma.metaAdsSettings.upsert({
      where: { shopId },
      create: { shopId },
      update: {},
    });

    if (!settings.connected) {
      return badRequest(res, "Connect a Meta ad account before syncing.");
    }

    const updated = await prisma.metaAdsSettings.update({
      where: { shopId },
      data: { lastSyncedAt: new Date() },
    });

    return res.json({
      success: true,
      data: {
        connected: true,
        lastSyncedAt: updated.lastSyncedAt,
        providerMode: "manual_preview",
      },
    });
  } catch {
    return internalError(res);
  }
}

/* ================================================================
   Account limits
   ================================================================ */

export async function getMetaAdsLimits(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const [limits, activeCampaigns] = await Promise.all([
      prisma.metaAdsAccountLimits.upsert({
        where: { shopId },
        create: { shopId },
        update: {},
      }),
      prisma.metaAdCampaign.count({ where: { shopId, status: "active" } }),
    ]);
    return res.json({
      success: true,
      data: serializeLimits(limits, activeCampaigns),
    });
  } catch {
    return internalError(res);
  }
}

export async function updateMetaAdsLimits(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaUpdateLimitsSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;

  try {
    const [limits, activeCampaigns] = await Promise.all([
      prisma.metaAdsAccountLimits.upsert({
        where: { shopId },
        create: { shopId, ...data },
        update: data,
      }),
      prisma.metaAdCampaign.count({ where: { shopId, status: "active" } }),
    ]);
    return res.json({
      success: true,
      data: serializeLimits(limits, activeCampaigns),
    });
  } catch {
    return internalError(res);
  }
}

/* ================================================================
   Campaigns CRUD
   ================================================================ */

export async function listMetaCampaigns(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaCampaignsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { q, verdict } = parsed.data;

  try {
    const rows = await prisma.metaAdCampaign.findMany({
      where: { shopId },
      orderBy: { createdAt: "desc" },
    });

    const counts = { all: rows.length, scale: 0, watch: 0, pause: 0 };
    for (const row of rows) {
      if (
        row.verdict === "scale" ||
        row.verdict === "watch" ||
        row.verdict === "pause"
      ) {
        counts[row.verdict] += 1;
      }
    }

    const query = q?.toLowerCase() ?? "";
    const items = rows
      .filter((row) => verdict === "all" || row.verdict === verdict)
      .filter(
        (row) =>
          query === "" ||
          row.name.toLowerCase().includes(query) ||
          row.objective.toLowerCase().includes(query),
      )
      .map(serializeCampaign);

    return res.json({ success: true, data: { items, counts } });
  } catch {
    return internalError(res);
  }
}

export async function createMetaCampaign(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaCreateCampaignSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;

  try {
    const row = await prisma.metaAdCampaign.create({
      data: { shopId, ...data },
    });
    return res
      .status(201)
      .json({ success: true, data: serializeCampaign(row) });
  } catch {
    return internalError(res);
  }
}

export async function updateMetaCampaign(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  const parsed = metaUpdateCampaignSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;

  try {
    const existing = await prisma.metaAdCampaign.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Campaign not found.");

    const row = await prisma.metaAdCampaign.update({
      where: { id },
      data,
    });
    return res.json({ success: true, data: serializeCampaign(row) });
  } catch {
    return internalError(res);
  }
}

export async function updateMetaCampaignStatus(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  const parsed = metaCampaignStatusBodySchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await prisma.metaAdCampaign.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Campaign not found.");

    const row = await prisma.metaAdCampaign.update({
      where: { id },
      data: { status: parsed.data.status },
    });
    return res.json({ success: true, data: serializeCampaign(row) });
  } catch {
    return internalError(res);
  }
}

export async function deleteMetaCampaign(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  try {
    const result = await prisma.metaAdCampaign.deleteMany({
      where: { id, shopId },
    });
    if (result.count === 0) return notFound(res, "Campaign not found.");
    return res.json({ success: true, data: { id } });
  } catch {
    return internalError(res);
  }
}

/* ================================================================
   Creatives CRUD
   ================================================================ */

export async function listMetaCreatives(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaCreativesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { format } = parsed.data;

  try {
    const rows = await prisma.metaAdCreative.findMany({
      where: { shopId },
      orderBy: { createdAt: "desc" },
    });

    const counts = {
      all: rows.length,
      "Image 1:1": 0,
      "Reel 9:16": 0,
      Carousel: 0,
    };
    for (const row of rows) {
      if (
        row.format === "Image 1:1" ||
        row.format === "Reel 9:16" ||
        row.format === "Carousel"
      ) {
        counts[row.format] += 1;
      }
    }

    const items = rows
      .filter((row) => format === "all" || row.format === format)
      .map(serializeCreative);

    return res.json({ success: true, data: { items, counts } });
  } catch {
    return internalError(res);
  }
}

export async function createMetaCreative(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaCreateCreativeSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;

  try {
    if (data.campaignId != null) {
      const campaign = await verifyCampaignOwnership(data.campaignId, shopId);
      if (!campaign) return notFound(res, "Campaign not found.");
    }

    const row = await prisma.metaAdCreative.create({
      data: { shopId, ...data },
    });
    return res
      .status(201)
      .json({ success: true, data: serializeCreative(row) });
  } catch {
    return internalError(res);
  }
}

export async function updateMetaCreative(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  const parsed = metaUpdateCreativeSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;

  try {
    const existing = await prisma.metaAdCreative.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Creative not found.");

    if (data.campaignId != null) {
      const campaign = await verifyCampaignOwnership(data.campaignId, shopId);
      if (!campaign) return notFound(res, "Campaign not found.");
    }

    const row = await prisma.metaAdCreative.update({
      where: { id },
      data,
    });
    return res.json({ success: true, data: serializeCreative(row) });
  } catch {
    return internalError(res);
  }
}

export async function deleteMetaCreative(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  try {
    const result = await prisma.metaAdCreative.deleteMany({
      where: { id, shopId },
    });
    if (result.count === 0) return notFound(res, "Creative not found.");
    return res.json({ success: true, data: { id } });
  } catch {
    return internalError(res);
  }
}

/* ================================================================
   Expenses CRUD + idempotent sync into ExpenseVoucher
   ================================================================ */

export async function listMetaExpenses(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaExpensesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { status } = parsed.data;

  try {
    const [rows, settings] = await Promise.all([
      prisma.metaAdExpense.findMany({
        where: { shopId },
        orderBy: { expenseDate: "desc" },
      }),
      prisma.metaAdsSettings.upsert({
        where: { shopId },
        create: { shopId },
        update: {},
      }),
    ]);

    let totalUsd = new Prisma.Decimal(0);
    let pendingUsd = new Prisma.Decimal(0);
    let syncedUsd = new Prisma.Decimal(0);
    let pendingCount = 0;
    let syncedCount = 0;

    for (const row of rows) {
      totalUsd = totalUsd.add(row.amountUsd);
      if (row.status === "pending") {
        pendingUsd = pendingUsd.add(row.amountUsd);
        pendingCount += 1;
      } else if (row.status === "synced") {
        syncedUsd = syncedUsd.add(row.amountUsd);
        syncedCount += 1;
      }
    }

    const items = rows
      .filter((row) => status === "all" || row.status === status)
      .map((row) => serializeExpense(row, settings.usdRate));

    return res.json({
      success: true,
      data: {
        items,
        counts: {
          all: rows.length,
          pending: pendingCount,
          synced: syncedCount,
        },
        totals: {
          totalUsd: totalUsd.toFixed(2),
          totalBdt: usdToBdtFixed2(totalUsd, settings.usdRate).toFixed(2),
          pendingCount,
          pendingBdt: usdToBdtFixed2(pendingUsd, settings.usdRate).toFixed(2),
          syncedCount,
          syncedBdt: usdToBdtFixed2(syncedUsd, settings.usdRate).toFixed(2),
        },
        usdRate: settings.usdRate.toFixed(4),
      },
    });
  } catch {
    return internalError(res);
  }
}

export async function createMetaExpense(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = metaCreateExpenseSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;

  try {
    if (data.campaignId != null) {
      const campaign = await verifyCampaignOwnership(data.campaignId, shopId);
      if (!campaign) return notFound(res, "Campaign not found.");
    }

    const row = await prisma.metaAdExpense.create({
      data: {
        shopId,
        campaignId: data.campaignId ?? null,
        expenseDate: new Date(`${data.expenseDate}T00:00:00.000Z`),
        campaignName: data.campaignName,
        description: data.description ?? "",
        amountUsd: data.amountUsd,
        category: data.category ?? "ads_spend",
        status: "pending",
        expenseVoucherId: null,
      },
    });
    return res.status(201).json({ success: true, data: serializeExpense(row) });
  } catch {
    return internalError(res);
  }
}

export async function deleteMetaExpense(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  try {
    const entry = await prisma.metaAdExpense.findFirst({
      where: { id, shopId },
      select: { id: true, status: true },
    });
    if (!entry) return notFound(res, "Expense not found.");
    if (entry.status === "synced") {
      return conflict(res, "Synced expenses cannot be deleted.");
    }

    const result = await prisma.metaAdExpense.deleteMany({
      where: { id, shopId, status: "pending" },
    });
    if (result.count === 0) {
      return conflict(res, "Synced expenses cannot be deleted.");
    }

    return res.json({ success: true, data: { id } });
  } catch {
    return internalError(res);
  }
}

type SyncSingleResult =
  | { kind: "not_found" }
  | { kind: "already_synced" }
  | {
      kind: "ok";
      expense: MetaAdExpense;
      voucher: { id: number; amount: Prisma.Decimal; details: string };
    };

export async function syncMetaExpense(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  const userId = req.user?.id ?? null;

  try {
    const result = await prisma.$transaction(
      async (tx): Promise<SyncSingleResult> => {
        const settings = await tx.metaAdsSettings.upsert({
          where: { shopId },
          create: { shopId },
          update: {},
        });

        const entry = await tx.metaAdExpense.findFirst({
          where: { id, shopId },
        });
        if (!entry) return { kind: "not_found" };

        const claimed = await tx.metaAdExpense.updateMany({
          where: { id, shopId, status: "pending", expenseVoucherId: null },
          data: { status: "synced", syncedAt: new Date() },
        });
        if (claimed.count !== 1) return { kind: "already_synced" };

        const head = await tx.expenseHead.upsert({
          where: { shopId_title: { shopId, title: "Meta Ads" } },
          create: { shopId, title: "Meta Ads" },
          update: {},
        });

        const amountBdt = usdToBdtFixed2(entry.amountUsd, settings.usdRate);
        const voucher = await tx.expenseVoucher.create({
          data: {
            shopId,
            headId: head.id,
            createdById: userId,
            expenseDate: entry.expenseDate,
            amount: amountBdt,
            details: expenseDetails(entry),
          },
        });

        const updated = await tx.metaAdExpense.update({
          where: { id: entry.id },
          data: { expenseVoucherId: voucher.id },
        });

        return {
          kind: "ok",
          expense: updated,
          voucher: {
            id: voucher.id,
            amount: voucher.amount,
            details: voucher.details,
          },
        };
      },
    );

    if (result.kind === "not_found") {
      return notFound(res, "Expense not found.");
    }
    if (result.kind === "already_synced") {
      return conflict(res, "Expense has already been synced.");
    }

    return res.json({
      success: true,
      data: {
        expense: serializeExpense(result.expense),
        voucher: {
          id: result.voucher.id,
          amount: result.voucher.amount.toFixed(2),
          details: result.voucher.details,
        },
      },
    });
  } catch {
    return internalError(res);
  }
}

export async function syncAllPendingMetaExpenses(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const userId = req.user?.id ?? null;

  try {
    const syncedCount = await prisma.$transaction(async (tx) => {
      const settings = await tx.metaAdsSettings.upsert({
        where: { shopId },
        create: { shopId },
        update: {},
      });

      const pending = await tx.metaAdExpense.findMany({
        where: { shopId, status: "pending", expenseVoucherId: null },
      });

      if (pending.length === 0) return 0;

      const head = await tx.expenseHead.upsert({
        where: { shopId_title: { shopId, title: "Meta Ads" } },
        create: { shopId, title: "Meta Ads" },
        update: {},
      });

      let count = 0;
      for (const entry of pending) {
        const claimed = await tx.metaAdExpense.updateMany({
          where: {
            id: entry.id,
            shopId,
            status: "pending",
            expenseVoucherId: null,
          },
          data: { status: "synced", syncedAt: new Date() },
        });
        if (claimed.count !== 1) continue;

        const amountBdt = usdToBdtFixed2(entry.amountUsd, settings.usdRate);
        const voucher = await tx.expenseVoucher.create({
          data: {
            shopId,
            headId: head.id,
            createdById: userId,
            expenseDate: entry.expenseDate,
            amount: amountBdt,
            details: expenseDetails(entry),
          },
        });

        await tx.metaAdExpense.update({
          where: { id: entry.id },
          data: { expenseVoucherId: voucher.id },
        });
        count += 1;
      }

      return count;
    });

    return res.json({ success: true, data: { syncedCount } });
  } catch {
    return internalError(res);
  }
}
