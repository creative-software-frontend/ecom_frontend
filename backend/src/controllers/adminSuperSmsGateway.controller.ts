import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { encryptSecret, maskSecret } from "../lib/crypto.js";
import { prisma } from "../lib/prisma.js";
import {
  assertSafeSmsEndpointUrl,
  sendTestSms,
  type SmsGatewayTestResult,
} from "../lib/smsGatewayTester.js";
import { sendValidationError } from "../lib/validation.js";
import {
  normalizeSmsRequestConfig,
  platformOtpSettingsSchema,
  testSmsGatewaySchema,
  toggleSmsGatewaySchema,
  upsertSmsGatewaySchema,
} from "../schemas/smsGateway.schema.js";

/* ================================================================
   Platform-wide SMS gateway — Super Admin only.

   Singleton row (id = 1). Credentials are stored as AES-256-GCM
   ciphertext and only ever leave the server through the whitelist
   serializer below. Shop gateways, balances and SMS logs are untouched.
   ================================================================ */

type PlatformSmsRow = NonNullable<
  Awaited<ReturnType<typeof prisma.platformSmsConfig.findUnique>>
>;

const NOT_CONFIGURED_MESSAGE =
  "Configure the platform gateway endpoint URL and API key before enabling SMS, sending a test, or turning on mobile OTP.";

const OTP_BLOCKED_MESSAGE =
  "Enable the configured platform SMS gateway before turning on mobile OTP.";

/** Super Admin accounts carry `shopId: null`; shop-scoped users never pass. */
function rejectShopScopedUser(req: Request, res: Response): boolean {
  if (req.user?.shopId !== null) {
    res.status(403).json({
      success: false,
      message: "Super Admin platform SMS access required.",
    });
    return true;
  }
  return false;
}

function hasValue(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** Creates the clean singleton row on first read. Reusable by Sub-phase 3. */
export async function ensurePlatformSmsConfig(): Promise<PlatformSmsRow> {
  return prisma.platformSmsConfig.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
}

/** Serializer whitelist: no ciphertext and no plaintext secret is exposed. */
export function toSafePlatformSmsConfig(row: PlatformSmsRow) {
  return {
    id: row.id,
    enabled: row.enabled,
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
    requestConfig: normalizeSmsRequestConfig(row.requestConfig),
    registerOtpEnabled: row.registerOtpEnabled,
    loginOtpEnabled: row.loginOtpEnabled,
    shopSmsEnabled: row.shopSmsEnabled,
    smsRatePerPart: Number(row.smsRatePerPart),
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

function compactTestStatusMessage(result: SmsGatewayTestResult): string | null {
  if (result.ok) return null;

  const base = result.message.trim() || "Platform SMS gateway test failed.";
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

export async function getPlatformSmsGateway(req: Request, res: Response) {
  if (rejectShopScopedUser(req, res)) return;

  try {
    const row = await ensurePlatformSmsConfig();
    return res.json({ success: true, data: toSafePlatformSmsConfig(row) });
  } catch (error) {
    console.error("Error loading platform SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function upsertPlatformSmsGateway(req: Request, res: Response) {
  if (rejectShopScopedUser(req, res)) return;

  const parsed = upsertSmsGatewaySchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const input = parsed.data;

  try {
    const existing = await ensurePlatformSmsConfig();

    const nextRequestConfig =
      input.requestConfig !== undefined
        ? normalizeSmsRequestConfig(input.requestConfig)
        : normalizeSmsRequestConfig(existing.requestConfig);

    const endpointCandidate =
      input.endpointUrl !== undefined
        ? (input.endpointUrl?.trim() ?? "")
        : (existing.endpointUrl?.trim() ?? "");

    let nextEndpointUrl = existing.endpointUrl;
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

    const resultingEnabled = configured ? (input.enabled ?? existing.enabled) : false;
    const resetOtpPolicies = !resultingEnabled || !configured;
    const status = !configured
      ? "not_connected"
      : credentialsChanged
        ? "ready"
        : existing.status;

    const data: Prisma.PlatformSmsConfigUncheckedUpdateInput = {
      enabled: resultingEnabled,
      endpointUrl: nextEndpointUrl,
      senderId: nextSenderId,
      authHeader: input.authHeader ?? existing.authHeader,
      status,
      statusMessage: credentialsChanged ? null : existing.statusMessage,
      ...(resetOtpPolicies && {
        registerOtpEnabled: false,
        loginOtpEnabled: false,
        shopSmsEnabled: false,
      }),
      ...(apiKeyEncrypted !== undefined && { apiKey: apiKeyEncrypted }),
      ...(secretKeyEncrypted !== undefined && { secretKey: secretKeyEncrypted }),
      ...(input.requestConfig !== undefined && {
        requestConfig: nextRequestConfig as Prisma.InputJsonValue,
      }),
    };

    const updated = await prisma.platformSmsConfig.update({
      where: { id: existing.id },
      data,
    });

    void logAudit({
      req,
      action: "sms.gateway_update",
      entityType: "platform_sms_config",
      entityId: 1,
      targetShopId: null,
      metadata: {
        enabled: updated.enabled,
        status: updated.status,
        configured,
        hasApiKey: updated.apiKey !== null,
        hasSecretKey: updated.secretKey !== null,
        authHeader: updated.authHeader,
        registerOtpEnabled: updated.registerOtpEnabled,
        loginOtpEnabled: updated.loginOtpEnabled,
      },
    });

    return res.json({ success: true, data: toSafePlatformSmsConfig(updated) });
  } catch (error) {
    console.error("Error updating platform SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function togglePlatformSmsGateway(req: Request, res: Response) {
  if (rejectShopScopedUser(req, res)) return;

  const parsed = toggleSmsGatewaySchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await ensurePlatformSmsConfig();

    if (parsed.data.enabled && !isConfigured(existing)) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { enabled: NOT_CONFIGURED_MESSAGE },
      });
    }

    const updated = await prisma.platformSmsConfig.update({
      where: { id: existing.id },
      data: {
        enabled: parsed.data.enabled,
        ...(!parsed.data.enabled && {
          registerOtpEnabled: false,
          loginOtpEnabled: false,
          shopSmsEnabled: false,
        }),
      },
    });

    void logAudit({
      req,
      action: "sms.gateway_toggle",
      entityType: "platform_sms_config",
      entityId: 1,
      targetShopId: null,
      metadata: { enabled: updated.enabled },
    });

    return res.json({ success: true, data: toSafePlatformSmsConfig(updated) });
  } catch (error) {
    console.error("Error toggling platform SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updatePlatformOtpSettings(req: Request, res: Response) {
  if (rejectShopScopedUser(req, res)) return;

  const parsed = platformOtpSettingsSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await ensurePlatformSmsConfig();
    const enabledAndConfigured = existing.enabled && isConfigured(existing);

    if (!enabledAndConfigured) {
      const errors: Record<string, string> = {};
      if (parsed.data.registerOtpEnabled === true) {
        errors.registerOtpEnabled = OTP_BLOCKED_MESSAGE;
      }
      if (parsed.data.loginOtpEnabled === true) {
        errors.loginOtpEnabled = OTP_BLOCKED_MESSAGE;
      }
      if (parsed.data.shopSmsEnabled === true) {
        errors.shopSmsEnabled = OTP_BLOCKED_MESSAGE;
      }
      if (Object.keys(errors).length > 0) {
        return res.status(422).json({
          success: false,
          message: "Validation failed",
          errors,
        });
      }
    }

    const data: Prisma.PlatformSmsConfigUpdateInput = {};
    if (parsed.data.registerOtpEnabled !== undefined) {
      data.registerOtpEnabled = parsed.data.registerOtpEnabled;
    }
    if (parsed.data.loginOtpEnabled !== undefined) {
      data.loginOtpEnabled = parsed.data.loginOtpEnabled;
    }
    if (parsed.data.shopSmsEnabled !== undefined) {
      data.shopSmsEnabled = parsed.data.shopSmsEnabled;
    }
    if (parsed.data.smsRatePerPart !== undefined) {
      data.smsRatePerPart = new Prisma.Decimal(parsed.data.smsRatePerPart).toDecimalPlaces(2);
    }

    const updated = await prisma.platformSmsConfig.update({
      where: { id: existing.id },
      data,
    });

    void logAudit({
      req,
      action: "sms.gateway_toggle",
      entityType: "platform_sms_config",
      entityId: 1,
      targetShopId: null,
      metadata: {
        source: "platform_otp_settings",
        registerOtpEnabled: updated.registerOtpEnabled,
        loginOtpEnabled: updated.loginOtpEnabled,
        shopSmsEnabled: updated.shopSmsEnabled,
        smsRatePerPart: Number(updated.smsRatePerPart),
      },
    });

    return res.json({ success: true, data: toSafePlatformSmsConfig(updated) });
  } catch (error) {
    console.error("Error updating platform OTP settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function testPlatformSmsGateway(req: Request, res: Response) {
  if (rejectShopScopedUser(req, res)) return;

  const parsed = testSmsGatewaySchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await ensurePlatformSmsConfig();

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

    const updated = await prisma.platformSmsConfig.update({
      where: { id: existing.id },
      data: {
        status: result.status,
        statusMessage,
        testedAt: new Date(),
      },
    });

    void logAudit({
      req,
      action: "sms.gateway_test",
      entityType: "platform_sms_config",
      entityId: 1,
      targetShopId: null,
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
        account: toSafePlatformSmsConfig(updated),
      },
    });
  } catch (error) {
    console.error("Error testing platform SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function disconnectPlatformSmsGateway(
  req: Request,
  res: Response,
) {
  if (rejectShopScopedUser(req, res)) return;

  try {
    const existing = await ensurePlatformSmsConfig();

    const updated = await prisma.platformSmsConfig.update({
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
        registerOtpEnabled: false,
        loginOtpEnabled: false,
        shopSmsEnabled: false,
      },
    });

    void logAudit({
      req,
      action: "sms.gateway_disconnect",
      entityType: "platform_sms_config",
      entityId: 1,
      targetShopId: null,
      metadata: { enabled: false, status: updated.status },
    });

    return res.json({ success: true, data: toSafePlatformSmsConfig(updated) });
  } catch (error) {
    console.error("Error disconnecting platform SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
