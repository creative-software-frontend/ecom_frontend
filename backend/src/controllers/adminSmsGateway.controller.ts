import type { Request, Response } from "express";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { encryptSecret, maskSecret } from "../lib/crypto.js";
import {
  assertSafeSmsEndpointUrl,
  sendTestSms,
  type SmsGatewayTestResult,
} from "../lib/smsGatewayTester.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  normalizeSmsRequestConfig,
  smsModeSchema,
  testSmsGatewaySchema,
  toggleSmsGatewaySchema,
  upsertSmsGatewaySchema,
} from "../schemas/smsGateway.schema.js";
import { calculateSmsParts } from "../lib/smsParts.js";

/* ================================================================
   Shop-scoped Custom HTTP REST SMS gateway.

   The API key is stored with AES-256-GCM and never leaves the server:
   every response goes through toSafeSmsGatewayAccount(), which exposes
   only `hasApiKey` and a masked preview.
   ================================================================ */

type SmsGatewayRow = NonNullable<
  Awaited<ReturnType<typeof prisma.smsGatewayAccount.findUnique>>
>;

const SMS_GATEWAY_LOCKED_MESSAGE =
  "SMS gateway credentials are locked by platform administration. Contact support to unlock.";

const NOT_CONFIGURED_MESSAGE =
  "Configure the gateway endpoint URL and API key before enabling or testing SMS.";

const smsLogsQuerySchema = z.object({
  page: z.coerce.number().int("Page must be an integer").min(1).default(1),
  limit: z.coerce
    .number()
    .int("Limit must be an integer")
    .min(1)
    .max(100)
    .default(20),
  status: z.enum(["all", "sent", "failed"]).default("all"),
});

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop SMS gateway credentials here.",
    });
    return null;
  }
  return shopId;
}

function hasValue(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** Creates the clean default row for a shop when it does not exist yet. */
export async function ensureShopSmsGatewayAccount(
  shopId: number,
): Promise<SmsGatewayRow> {
  return prisma.smsGatewayAccount.upsert({
    where: { shopId },
    create: { shopId },
    update: {},
  });
}

function isConfigured(row: {
  endpointUrl: string | null;
  apiKey: string | null;
}): boolean {
  return hasValue(row.endpointUrl) && hasValue(row.apiKey);
}

function isPlatformConfigured(row: {
  enabled: boolean;
  endpointUrl: string | null;
  apiKey: string | null;
  shopSmsEnabled: boolean;
}): boolean {
  return (
    row.enabled === true &&
    row.shopSmsEnabled === true &&
    hasValue(row.endpointUrl) &&
    hasValue(row.apiKey)
  );
}

async function getPlatformSmsMeta() {
  const platform = await prisma.platformSmsConfig.findUnique({
    where: { id: 1 },
    select: {
      enabled: true,
      endpointUrl: true,
      apiKey: true,
      shopSmsEnabled: true,
      smsRatePerPart: true,
    },
  });
  return {
    platformSmsAvailable: platform ? isPlatformConfigured(platform) : false,
    platformSmsRatePerPart: platform ? Number(platform.smsRatePerPart) : 0.5,
  };
}

async function getShopSmsBalance(shopId: number): Promise<number> {
  const shop = await prisma.shop.findUnique({
    where: { id: shopId },
    select: { smsBalance: true },
  });
  return shop ? Number(shop.smsBalance) : 0;
}

/** Serializer whitelist: no ciphertext and no plaintext secret is exposed. */
export function toSafeSmsGatewayAccount(
  row: SmsGatewayRow,
  meta?: {
    platformSmsAvailable?: boolean;
    platformSmsRatePerPart?: number;
    smsBalance?: number;
  },
) {
  const requestConfig = normalizeSmsRequestConfig(row.requestConfig);
  return {
    id: row.id,
    shopId: row.shopId,
    enabled: row.enabled,
    isLocked: row.isLocked,
    smsMode: row.smsMode === "platform_sms" ? "platform_sms" : "own_gateway",
    endpointUrl: row.endpointUrl,
    senderId: row.senderId,
    authHeader: row.authHeader,
    status: row.status,
    statusMessage: row.statusMessage,
    testedAt: row.testedAt,
    hasApiKey: row.apiKey !== null,
    apiKeyPreview: maskSecret(row.apiKey).preview,
    hasSecretKey: row.secretKey !== null,
    secretKeyPreview: maskSecret(row.secretKey ?? null).preview,
    requestConfig,
    platformSmsAvailable: meta?.platformSmsAvailable ?? false,
    platformSmsRatePerPart: meta?.platformSmsRatePerPart ?? 0.5,
    smsBalance: meta?.smsBalance ?? 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function buildSafeSmsGatewayResponse(shopId: number, row: SmsGatewayRow) {
  const [platformMeta, smsBalance] = await Promise.all([
    getPlatformSmsMeta(),
    getShopSmsBalance(shopId),
  ]);
  return toSafeSmsGatewayAccount(row, { ...platformMeta, smsBalance });
}

/** Compact, secret-safe status text for the account row and SMS log. */
function compactTestStatusMessage(result: SmsGatewayTestResult): string | null {
  if (result.ok) return null;

  const base = result.message.trim() || "SMS gateway test failed.";
  const code = result.errorCode ?? "";
  const alreadyHasStatus =
    result.httpStatus !== null && base.includes(`HTTP ${result.httpStatus}`);

  let prefix = "";
  if (code && !alreadyHasStatus && !base.includes(code)) {
    if (code.startsWith("HTTP_") && result.httpStatus !== null) {
      prefix = `[HTTP ${result.httpStatus}] `;
    } else if (!code.startsWith("HTTP_")) {
      prefix = `[${code}] `;
    }
  }

  return `${prefix}${base}`.slice(0, 255);
}

export async function getSmsGateway(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const row = await ensureShopSmsGatewayAccount(shopId);
    return res.json({
      success: true,
      data: await buildSafeSmsGatewayResponse(shopId, row),
    });
  } catch (error) {
    console.error("Error loading SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function listSmsLogs(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = smsLogsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { page, limit, status } = parsed.data;
  const where: Prisma.SmsLogWhereInput = { shopId };
  if (status !== "all") where.status = status;

  try {
    const [items, total] = await Promise.all([
      prisma.smsLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          orderId: true,
          event: true,
          title: true,
          mobile: true,
          message: true,
          status: true,
          errorMessage: true,
          providerMode: true,
          smsParts: true,
          cost: true,
          createdAt: true,
        },
      }),
      prisma.smsLog.count({ where }),
    ]);

    return res.json({
      success: true,
      data: {
        items: items.map((item) => ({
          ...item,
          cost: Number(item.cost),
        })),
        total,
        page,
        limit,
      },
    });
  } catch (error) {
    console.error("Error loading SMS logs:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function upsertSmsGateway(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = upsertSmsGatewaySchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const input = parsed.data;

  try {
    const existing = await ensureShopSmsGatewayAccount(shopId);
    if (existing.isLocked === true) {
      return res
        .status(423)
        .json({ success: false, message: SMS_GATEWAY_LOCKED_MESSAGE });
    }

    const nextRequestConfig =
      input.requestConfig !== undefined
        ? normalizeSmsRequestConfig(input.requestConfig)
        : normalizeSmsRequestConfig(existing.requestConfig);

    const endpointCandidate =
      input.endpointUrl !== undefined
        ? (input.endpointUrl?.trim() ?? "")
        : (existing.endpointUrl?.trim() ?? "");

    let nextEndpointUrl = existing.endpointUrl;
    if (input.endpointUrl !== undefined) {
      nextEndpointUrl = endpointCandidate === "" ? null : endpointCandidate;
    }

    if (endpointCandidate !== "") {
      try {
        nextEndpointUrl = await assertSafeSmsEndpointUrl(
          endpointCandidate,
          nextRequestConfig.allowHttp,
        );
      } catch (error) {
        return res.status(422).json({
          success: false,
          message: "Validation failed",
          errors: {
            endpointUrl:
              error instanceof Error
                ? error.message
                : nextRequestConfig.allowHttp
                  ? "Endpoint URL must point to a public HTTP or HTTPS host."
                  : "Endpoint URL must point to a public HTTPS host.",
          },
        });
      }
    } else {
      nextEndpointUrl = null;
    }

    const nextSenderId =
      input.senderId === undefined
        ? existing.senderId
        : input.senderId?.trim() || null;

    const apiKeyEncrypted =
      input.apiKey !== undefined && input.apiKey.length > 0
        ? encryptSecret(input.apiKey)
        : undefined;
    const secretKeyEncrypted =
      input.secretKey !== undefined && input.secretKey.length > 0
        ? encryptSecret(input.secretKey)
        : undefined;

    const configured = isConfigured({
      endpointUrl: nextEndpointUrl,
      apiKey: apiKeyEncrypted ?? existing.apiKey,
    });

    if (input.enabled === true && !configured) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { enabled: NOT_CONFIGURED_MESSAGE },
      });
    }

    const credentialsChanged =
      input.endpointUrl !== undefined ||
      apiKeyEncrypted !== undefined ||
      secretKeyEncrypted !== undefined ||
      input.senderId !== undefined ||
      input.authHeader !== undefined ||
      input.requestConfig !== undefined;

    const status = !configured
      ? "not_connected"
      : credentialsChanged
        ? "ready"
        : existing.status;

    const data: Prisma.SmsGatewayAccountUncheckedUpdateInput = {
      enabled: configured ? (input.enabled ?? existing.enabled) : false,
      endpointUrl: nextEndpointUrl,
      senderId: nextSenderId,
      authHeader: input.authHeader ?? existing.authHeader,
      status,
      statusMessage: credentialsChanged ? null : existing.statusMessage,
      ...(apiKeyEncrypted !== undefined && { apiKey: apiKeyEncrypted }),
      ...(secretKeyEncrypted !== undefined && { secretKey: secretKeyEncrypted }),
      ...(input.requestConfig !== undefined && {
        requestConfig: nextRequestConfig as Prisma.InputJsonValue,
      }),
    };

    const updated = await prisma.smsGatewayAccount.update({
      where: { id: existing.id },
      data,
    });

    void logAudit({
      req,
      action: "sms.gateway_update",
      entityType: "sms_gateway_account",
      entityId: updated.id,
      targetShopId: shopId,
      metadata: {
        enabled: updated.enabled,
        status: updated.status,
        configured,
        hasEndpointUrl: hasValue(updated.endpointUrl),
        hasApiKey: updated.apiKey !== null,
        hasSecretKey: updated.secretKey !== null,
        authHeader: updated.authHeader,
        httpMethod: nextRequestConfig.httpMethod,
        contentType: nextRequestConfig.contentType,
        phoneFormat: nextRequestConfig.phoneFormat,
        allowHttp: nextRequestConfig.allowHttp,
        hasSuccessCheck:
          nextRequestConfig.successCheck.statusField.trim().length > 0,
      },
    });

    return res.json({
      success: true,
      data: await buildSafeSmsGatewayResponse(shopId, updated),
    });
  } catch (error) {
    console.error("Error updating SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateSmsMode(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = smsModeSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await ensureShopSmsGatewayAccount(shopId);
    if (existing.isLocked === true) {
      return res
        .status(423)
        .json({ success: false, message: SMS_GATEWAY_LOCKED_MESSAGE });
    }

    if (parsed.data.smsMode === "platform_sms") {
      const platform = await prisma.platformSmsConfig.findUnique({
        where: { id: 1 },
        select: {
          enabled: true,
          endpointUrl: true,
          apiKey: true,
          shopSmsEnabled: true,
        },
      });
      const available =
        platform?.enabled === true &&
        platform.shopSmsEnabled === true &&
        hasValue(platform.endpointUrl) &&
        hasValue(platform.apiKey);
      if (!available) {
        return res.status(422).json({
          success: false,
          message: "Platform SMS service is currently unavailable.",
        });
      }
    }

    const updated = await prisma.smsGatewayAccount.update({
      where: { id: existing.id },
      data: { smsMode: parsed.data.smsMode },
    });

    void logAudit({
      req,
      action: "sms.mode_update",
      entityType: "sms_gateway_account",
      entityId: updated.id,
      targetShopId: shopId,
      metadata: { smsMode: updated.smsMode },
    });

    return res.json({
      success: true,
      data: await buildSafeSmsGatewayResponse(shopId, updated),
    });
  } catch (error) {
    console.error("Error updating SMS mode:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function toggleSmsGateway(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = toggleSmsGatewaySchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    // Intentionally allowed while locked: shop users may enable/disable a
    // configured gateway without changing its credentials.
    const existing = await ensureShopSmsGatewayAccount(shopId);

    if (parsed.data.enabled && !isConfigured(existing)) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { enabled: NOT_CONFIGURED_MESSAGE },
      });
    }

    const updated = await prisma.smsGatewayAccount.update({
      where: { id: existing.id },
      data: { enabled: parsed.data.enabled },
    });

    void logAudit({
      req,
      action: "sms.gateway_toggle",
      entityType: "sms_gateway_account",
      entityId: updated.id,
      targetShopId: shopId,
      metadata: { enabled: updated.enabled },
    });

    return res.json({
      success: true,
      data: await buildSafeSmsGatewayResponse(shopId, updated),
    });
  } catch (error) {
    console.error("Error toggling SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function testSmsGateway(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = testSmsGatewaySchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    // Intentionally allowed while locked: testing does not mutate credentials.
    // IMPORTANT: test always uses the shop's own BYO gateway, never platform SMS.
    const existing = await ensureShopSmsGatewayAccount(shopId);

    if (!isConfigured(existing)) {
      return res.status(422).json({
        success: false,
        message: NOT_CONFIGURED_MESSAGE,
      });
    }

    const result = await sendTestSms(
      {
        endpointUrl: existing.endpointUrl,
        apiKey: existing.apiKey,
        secretKey: existing.secretKey ?? null,
        senderId: existing.senderId,
        authHeader: existing.authHeader,
        requestConfig: existing.requestConfig ?? null,
      },
      parsed.data.mobile,
      parsed.data.message,
    );

    const statusMessage = compactTestStatusMessage(result);
    const smsParts = calculateSmsParts(parsed.data.message).parts;

    const updated = await prisma.smsGatewayAccount.update({
      where: { id: existing.id },
      data: {
        status: result.status,
        statusMessage,
        testedAt: new Date(),
      },
    });

    try {
      await prisma.smsLog.create({
        data: {
          shopId,
          orderId: null,
          event: "test",
          title: "Gateway Test SMS",
          mobile: parsed.data.mobile,
          message: parsed.data.message,
          status: result.ok ? "sent" : "failed",
          errorMessage: statusMessage,
          providerMode: "own_gateway",
          smsParts,
          cost: new Prisma.Decimal(0),
        },
      });
    } catch (logError) {
      // Test result is authoritative; a log write must not hide it.
      console.error("Error saving SMS gateway test log:", logError);
    }

    void logAudit({
      req,
      action: "sms.gateway_test",
      entityType: "sms_gateway_account",
      entityId: updated.id,
      targetShopId: shopId,
      metadata: { ok: result.ok, status: updated.status },
    });

    return res.json({
      success: true,
      data: {
        ok: result.ok,
        message: result.message,
        httpStatus: result.httpStatus,
        responsePreview: result.responsePreview,
        errorCode: result.errorCode,
        unverifiedSuccessCheck: result.unverifiedSuccessCheck === true,
        account: await buildSafeSmsGatewayResponse(shopId, updated),
      },
    });
  } catch (error) {
    console.error("Error testing SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function disconnectSmsGateway(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const existing = await ensureShopSmsGatewayAccount(shopId);
    if (existing.isLocked === true) {
      return res
        .status(423)
        .json({ success: false, message: SMS_GATEWAY_LOCKED_MESSAGE });
    }

    const updated = await prisma.smsGatewayAccount.update({
      where: { id: existing.id },
      data: {
        endpointUrl: null,
        apiKey: null,
        secretKey: null,
        requestConfig: Prisma.DbNull,
        senderId: null,
        enabled: false,
        status: "not_connected",
        statusMessage: null,
        testedAt: null,
      },
    });

    void logAudit({
      req,
      action: "sms.gateway_disconnect",
      entityType: "sms_gateway_account",
      entityId: updated.id,
      targetShopId: shopId,
      metadata: { enabled: false, status: updated.status },
    });

    return res.json({
      success: true,
      data: await buildSafeSmsGatewayResponse(shopId, updated),
    });
  } catch (error) {
    console.error("Error disconnecting SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
