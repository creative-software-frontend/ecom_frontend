import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { encryptSecret, maskSecret } from "../lib/crypto.js";
import {
  assertSafeSmsEndpointUrl,
  sendTestSms,
} from "../lib/smsGatewayTester.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  testSmsGatewaySchema,
  toggleSmsGatewaySchema,
  upsertSmsGatewaySchema,
} from "../schemas/smsGateway.schema.js";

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

/** Serializer whitelist: no ciphertext and no plaintext secret is exposed. */
export function toSafeSmsGatewayAccount(row: SmsGatewayRow) {
  return {
    id: row.id,
    shopId: row.shopId,
    enabled: row.enabled,
    isLocked: row.isLocked,
    endpointUrl: row.endpointUrl,
    senderId: row.senderId,
    authHeader: row.authHeader,
    status: row.status,
    statusMessage: row.statusMessage,
    testedAt: row.testedAt,
    hasApiKey: row.apiKey !== null,
    apiKeyPreview: maskSecret(row.apiKey).preview,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isConfigured(row: {
  endpointUrl: string | null;
  apiKey: string | null;
}): boolean {
  return hasValue(row.endpointUrl) && hasValue(row.apiKey);
}

export async function getSmsGateway(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const row = await ensureShopSmsGatewayAccount(shopId);
    return res.json({ success: true, data: toSafeSmsGatewayAccount(row) });
  } catch (error) {
    console.error("Error loading SMS gateway:", error);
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

    let nextEndpointUrl = existing.endpointUrl;
    if (input.endpointUrl !== undefined) {
      const candidate = input.endpointUrl?.trim() ?? "";
      if (candidate === "") {
        nextEndpointUrl = null;
      } else {
        try {
          nextEndpointUrl = await assertSafeSmsEndpointUrl(candidate);
        } catch (error) {
          return res.status(422).json({
            success: false,
            message: "Validation failed",
            errors: {
              endpointUrl:
                error instanceof Error
                  ? error.message
                  : "Endpoint URL must point to a public HTTPS host.",
            },
          });
        }
      }
    }

    const nextSenderId =
      input.senderId === undefined
        ? existing.senderId
        : input.senderId?.trim() || null;

    const apiKeyEncrypted =
      input.apiKey !== undefined && input.apiKey.length > 0
        ? encryptSecret(input.apiKey)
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
      input.senderId !== undefined ||
      input.authHeader !== undefined;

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
      },
    });

    return res.json({
      success: true,
      data: toSafeSmsGatewayAccount(updated),
    });
  } catch (error) {
    console.error("Error updating SMS gateway:", error);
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
      data: toSafeSmsGatewayAccount(updated),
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
        senderId: existing.senderId,
        authHeader: existing.authHeader,
      },
      parsed.data.mobile,
      parsed.data.message,
    );

    const updated = await prisma.smsGatewayAccount.update({
      where: { id: existing.id },
      data: {
        status: result.status,
        statusMessage: result.ok ? null : result.message,
        testedAt: new Date(),
      },
    });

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
        account: toSafeSmsGatewayAccount(updated),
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
      data: toSafeSmsGatewayAccount(updated),
    });
  } catch (error) {
    console.error("Error disconnecting SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
