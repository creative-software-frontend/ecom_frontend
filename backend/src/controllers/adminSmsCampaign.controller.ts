import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { renderSmsTemplate } from "../lib/orderSms.js";
import { sendShopSms } from "../lib/smsDispatch.js";
import { calculateSmsParts, computeSmsCost } from "../lib/smsParts.js";
import { prisma } from "../lib/prisma.js";
import { formatSmsMobile } from "../lib/smsGatewayTester.js";
import { sendValidationError } from "../lib/validation.js";
import {
  smsAudienceQuerySchema,
  smsBroadcastSchema,
  type SmsAudienceQuery,
} from "../schemas/smsCampaign.schema.js";
import { ensureShopSmsGatewayAccount } from "./adminSmsGateway.controller.js";

const MAX_BROADCAST_RECIPIENTS = 100;
const CONCURRENCY = 5;
const inFlightBroadcastShops = new Set<number>();

function normalizeCampaignPhone(phone: string): string {
  const trimmed = phone.trim();
  if (!trimmed) return "";
  const normalizedBd = formatSmsMobile(trimmed, "plus880");
  if (/^\+8801[3-9]\d{8}$/.test(normalizedBd)) return normalizedBd;
  return trimmed;
}

type AudienceRecipient = {
  orderId: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  total: number;
  productNames: string[];
  trackingCode: string | null;
};

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop SMS campaigns here.",
    });
    return null;
  }
  return shopId;
}

function daysCutoff(days: SmsAudienceQuery["days"]): Date | undefined {
  if (days === "all") return undefined;
  const daysNum = Number(days);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysNum);
  return cutoff;
}

function buildAudienceWhere(
  shopId: number,
  filters: SmsAudienceQuery,
): Prisma.OrderWhereInput {
  const cutoff = daysCutoff(filters.days);
  const where: Prisma.OrderWhereInput = {
    shopId,
    status: { not: "cancelled" },
  };

  if (cutoff) {
    where.createdAt = { gte: cutoff };
  }

  if (filters.source === "website") {
    where.source = "website";
  } else if (filters.source === "manual") {
    where.source = { not: "website" };
  }

  const q = filters.q?.trim();
  if (q) {
    where.items = {
      some: {
        product: {
          name: { contains: q },
        },
      },
    };
  }

  return where;
}

async function resolveShopAudience(
  shopId: number,
  filters: SmsAudienceQuery,
): Promise<AudienceRecipient[]> {
  const orders = await prisma.order.findMany({
    where: buildAudienceWhere(shopId, filters),
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      customerPhone: true,
      total: true,
      items: {
        select: {
          product: { select: { name: true } },
        },
      },
      shipments: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { trackingCode: true },
      },
    },
  });

  const seenPhones = new Set<string>();
  const recipients: AudienceRecipient[] = [];

  for (const order of orders) {
    const phone = order.customerPhone.trim();
    const dedupeKey = normalizeCampaignPhone(phone);
    if (!phone || !dedupeKey || seenPhones.has(dedupeKey)) continue;
    seenPhones.add(dedupeKey);

    recipients.push({
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      customerPhone: phone,
      total: order.total,
      productNames: order.items
        .map((item) => item.product.name.trim())
        .filter((name) => name.length > 0),
      trackingCode: order.shipments[0]?.trackingCode?.trim() || null,
    });
  }

  return recipients;
}

function sampleFromRecipient(recipient: AudienceRecipient | undefined) {
  if (!recipient) return null;
  return {
    name: recipient.customerName,
    orderNumber: recipient.orderNumber,
    productName: recipient.productNames[0] ?? "",
    trackingCode: recipient.trackingCode ?? "",
  };
}

export async function getSmsAudience(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = smsAudienceQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const recipients = await resolveShopAudience(shopId, parsed.data);
    const totalRecipients = recipients.length;

    return res.json({
      success: true,
      data: {
        totalRecipients,
        maxBatchSize: MAX_BROADCAST_RECIPIENTS,
        exceedsLimit: totalRecipients > MAX_BROADCAST_RECIPIENTS,
        sample: sampleFromRecipient(recipients[0]),
      },
    });
  } catch (error) {
    console.error("Error loading SMS audience:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

type BroadcastJobResult = {
  recipient: AudienceRecipient;
  ok: boolean;
  renderedMessage: string;
  errorMessage: string | null;
  cost: Prisma.Decimal;
};

async function runWithConcurrency(
  recipients: AudienceRecipient[],
  worker: (recipient: AudienceRecipient) => Promise<BroadcastJobResult>,
): Promise<BroadcastJobResult[]> {
  const results: BroadcastJobResult[] = new Array(recipients.length);
  let nextIndex = 0;

  const runWorker = async (): Promise<void> => {
    while (nextIndex < recipients.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const recipient = recipients[currentIndex];
      if (!recipient) continue;
      results[currentIndex] = await worker(recipient);
    }
  };

  const workerCount = Math.min(CONCURRENCY, recipients.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

export async function broadcastSmsCampaign(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  if (inFlightBroadcastShops.has(shopId)) {
    return res.status(409).json({
      success: false,
      message:
        "A bulk SMS broadcast is already running for this shop. Please wait for it to finish.",
    });
  }

  inFlightBroadcastShops.add(shopId);

  const parsed = smsBroadcastSchema.safeParse(req.body);
  if (!parsed.success) {
    inFlightBroadcastShops.delete(shopId);
    return sendValidationError(res, parsed.error);
  }

  const input = parsed.data;

  try {
    const gateway = await ensureShopSmsGatewayAccount(shopId);
    const smsMode = gateway.smsMode === "platform_sms" ? "platform_sms" : "own_gateway";

    const platform = await prisma.platformSmsConfig.findUnique({
      where: { id: 1 },
      select: {
        enabled: true,
        endpointUrl: true,
        apiKey: true,
        secretKey: true,
        senderId: true,
        authHeader: true,
        requestConfig: true,
        shopSmsEnabled: true,
        smsRatePerPart: true,
      },
    });

    if (smsMode === "own_gateway") {
      if (!gateway.enabled || !gateway.endpointUrl?.trim() || !gateway.apiKey) {
        return res.status(422).json({
          success: false,
          message: "Configure and enable your SMS gateway before broadcasting.",
        });
      }
    } else {
      const platformReady =
        platform?.enabled === true &&
        platform.shopSmsEnabled === true &&
        !!platform.endpointUrl?.trim() &&
        !!platform.apiKey;
      if (!platformReady) {
        return res.status(422).json({
          success: false,
          message: "Platform SMS service is currently unavailable.",
        });
      }
    }

    const recipients = await resolveShopAudience(shopId, {
      q: input.q,
      source: input.source,
      days: input.days,
    });

    if (recipients.length === 0) {
      return res.status(422).json({
        success: false,
        message: "No matching customers found for this filter.",
      });
    }

    if (recipients.length > MAX_BROADCAST_RECIPIENTS) {
      return res.status(422).json({
        success: false,
        message:
          "Broadcast batch is limited to 100 recipients at a time. Narrow your filters.",
      });
    }

    const [shop, shopBalanceRow] = await Promise.all([
      prisma.shop.findUnique({
        where: { id: shopId },
        select: { name: true },
      }),
      prisma.shop.findUnique({
        where: { id: shopId },
        select: { smsBalance: true },
      }),
    ]);
    const shopName = shop?.name.trim() ?? "";
    const title = input.title?.trim() || "Bulk SMS Campaign";

    // Pre-render once so we don't render twice and so platform cost precheck is exact.
    const prepared = recipients.map((recipient) => {
      const renderedMessage = renderSmsTemplate(input.message, recipient, shopName);
      const parts = calculateSmsParts(renderedMessage).parts;
      return { recipient, renderedMessage, parts };
    });

    let estimatedTotalCost = new Prisma.Decimal(0);
    if (smsMode === "platform_sms" && platform) {
      estimatedTotalCost = prepared.reduce((sum, item) => {
        return sum.add(computeSmsCost(item.parts, platform.smsRatePerPart));
      }, new Prisma.Decimal(0));

      const available = shopBalanceRow?.smsBalance ?? new Prisma.Decimal(0);
      if (available.lessThan(estimatedTotalCost)) {
        return res.status(422).json({
          success: false,
          message: `Insufficient SMS balance for this campaign. Required: ৳${estimatedTotalCost.toFixed(2)}, available: ৳${available.toFixed(2)}.`,
        });
      }
    }

    const results = await runWithConcurrency(recipients, async (recipient) => {
      const preparedItem = prepared.find((p) => p.recipient.orderId === recipient.orderId && p.recipient.customerPhone === recipient.customerPhone);
      const renderedMessage = preparedItem?.renderedMessage ?? renderSmsTemplate(input.message, recipient, shopName);

      const result = await sendShopSms({
        shopId,
        mobile: recipient.customerPhone,
        message: renderedMessage,
        orderId: recipient.orderId,
        event: "campaign",
        title,
        preloadedShopGateway: gateway,
        preloadedPlatformConfig: platform,
      });

      return {
        recipient,
        ok: result.ok,
        renderedMessage,
        errorMessage: result.ok ? null : result.message.slice(0, 255),
        cost: result.cost,
      };
    });

    const sentCount = results.filter((r) => r.ok).length;
    const failedCount = results.length - sentCount;
    const chargedAmount = results.reduce(
      (sum, r) => sum.add(r.ok ? r.cost : new Prisma.Decimal(0)),
      new Prisma.Decimal(0),
    );

    let remainingSmsBalance: number | null = null;
    if (smsMode === "platform_sms") {
      const freshShop = await prisma.shop.findUnique({
        where: { id: shopId },
        select: { smsBalance: true },
      });
      remainingSmsBalance = freshShop ? Number(freshShop.smsBalance) : null;
    } else {
      const freshShop = await prisma.shop.findUnique({
        where: { id: shopId },
        select: { smsBalance: true },
      });
      remainingSmsBalance = freshShop ? Number(freshShop.smsBalance) : null;
    }

    void logAudit({
      req,
      action: "sms.campaign_broadcast",
      entityType: "sms_gateway_account",
      entityId: gateway.id,
      targetShopId: shopId,
      metadata: {
        totalRecipients: recipients.length,
        sentCount,
        failedCount,
        smsMode,
        chargedAmount: Number(chargedAmount.toFixed(2)),
      },
    });

    return res.status(200).json({
      success: true,
      data: {
        totalRecipients: recipients.length,
        sentCount,
        failedCount,
        smsMode,
        chargedAmount: Number(chargedAmount.toFixed(2)),
        remainingSmsBalance,
      },
    });
  } catch (error) {
    console.error("Error broadcasting SMS campaign:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  } finally {
    inFlightBroadcastShops.delete(shopId);
  }
}
