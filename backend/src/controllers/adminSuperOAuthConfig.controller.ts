import type { Request, Response } from "express";
import { CORS_ORIGINS } from "../config/env.js";
import { logAudit } from "../lib/auditLog.js";
import { encryptSecret, maskSecret } from "../lib/crypto.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  normalizePublicOrigin,
  oauthProviderParamSchema,
  updatePlatformOAuthConfigSchema,
} from "../schemas/oauth.schema.js";

/* ================================================================
   Platform-wide OAuth App configuration — Super Admin only.

   Singleton row (id = 1). App secrets hold AES-256-GCM ciphertext
   and only leave the server as masked previews through the whitelist
   serializer below.
   ================================================================ */

export type PlatformOAuthRow = NonNullable<
  Awaited<ReturnType<typeof prisma.platformOAuthConfig.findUnique>>
>;

const META_NOT_CONFIGURED =
  "Configure the Meta App ID and App Secret before enabling Meta OAuth.";
const TIKTOK_NOT_CONFIGURED =
  "Configure the TikTok Client Key and Client Secret before enabling TikTok OAuth.";

/** Super Admin accounts carry `shopId: null`; shop-scoped users never pass. */
function rejectShopScopedUser(req: Request, res: Response): boolean {
  if (req.user?.shopId !== null) {
    res.status(403).json({
      success: false,
      message: "Super Admin platform OAuth configuration access required.",
    });
    return true;
  }
  return false;
}

function hasValue(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** Creates the clean singleton row on first read. */
export async function ensurePlatformOAuthConfig(): Promise<PlatformOAuthRow> {
  return prisma.platformOAuthConfig.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
}

/** Base URL used in OAuth callback URLs and post-login redirects. */
export function resolveOAuthBaseUrl(config: PlatformOAuthRow): string {
  const configured = config.publicBaseUrl?.trim().replace(/\/+$/, "");
  if (configured) return configured;

  const corsOrigin = CORS_ORIGINS[0]?.trim().replace(/\/+$/, "");
  if (corsOrigin) return corsOrigin;

  return "http://localhost:5173";
}

/** Serializer whitelist: no ciphertext and no plaintext secret is exposed. */
export function toSafePlatformOAuthConfig(row: PlatformOAuthRow) {
  const baseUrl = resolveOAuthBaseUrl(row);
  const metaConfigured =
    row.metaEnabled &&
    hasValue(row.metaAppId) &&
    hasValue(row.metaAppSecretEncrypted);
  const tiktokConfigured =
    row.tiktokEnabled &&
    hasValue(row.tiktokClientKey) &&
    hasValue(row.tiktokClientSecretEncrypted);

  return {
    id: row.id,
    publicBaseUrl: row.publicBaseUrl,
    metaEnabled: row.metaEnabled,
    metaAppId: row.metaAppId,
    metaGraphVersion: row.metaGraphVersion,
    hasMetaAppSecret: hasValue(row.metaAppSecretEncrypted),
    metaAppSecretPreview: maskSecret(row.metaAppSecretEncrypted).preview,
    metaConfigured,
    tiktokEnabled: row.tiktokEnabled,
    tiktokClientKey: row.tiktokClientKey,
    tiktokScopes: row.tiktokScopes,
    hasTiktokClientSecret: hasValue(row.tiktokClientSecretEncrypted),
    tiktokClientSecretPreview: maskSecret(row.tiktokClientSecretEncrypted).preview,
    tiktokConfigured,
    metaCallbackUrl: `${baseUrl}/api/shop/automation/oauth/meta/callback`,
    tiktokCallbackUrl: `${baseUrl}/api/shop/automation/oauth/tiktok/callback`,
    updatedAt: row.updatedAt,
  };
}

export async function getPlatformOAuthConfig(req: Request, res: Response) {
  if (rejectShopScopedUser(req, res)) return;

  try {
    const row = await ensurePlatformOAuthConfig();
    return res.json({ success: true, data: toSafePlatformOAuthConfig(row) });
  } catch (error) {
    console.error("Error loading platform OAuth config:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updatePlatformOAuthConfig(req: Request, res: Response) {
  if (rejectShopScopedUser(req, res)) return;

  const parsed = updatePlatformOAuthConfigSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const input = parsed.data;

  try {
    const existing = await ensurePlatformOAuthConfig();

    const nextPublicBaseUrl =
      input.publicBaseUrl === undefined
        ? existing.publicBaseUrl
        : normalizePublicOrigin(input.publicBaseUrl ?? "");

    const nextMetaAppId =
      input.metaAppId === undefined
        ? existing.metaAppId
        : input.metaAppId?.trim() || null;
    const nextMetaAppSecretEncrypted =
      input.metaAppSecret !== undefined && input.metaAppSecret.length > 0
        ? encryptSecret(input.metaAppSecret)
        : existing.metaAppSecretEncrypted;
    const nextMetaEnabled = input.metaEnabled ?? existing.metaEnabled;

    if (
      nextMetaEnabled &&
      (!hasValue(nextMetaAppId) || !hasValue(nextMetaAppSecretEncrypted))
    ) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { metaEnabled: META_NOT_CONFIGURED },
      });
    }

    const nextTiktokClientKey =
      input.tiktokClientKey === undefined
        ? existing.tiktokClientKey
        : input.tiktokClientKey?.trim() || null;
    const nextTiktokClientSecretEncrypted =
      input.tiktokClientSecret !== undefined &&
      input.tiktokClientSecret.length > 0
        ? encryptSecret(input.tiktokClientSecret)
        : existing.tiktokClientSecretEncrypted;
    const nextTiktokEnabled = input.tiktokEnabled ?? existing.tiktokEnabled;

    if (
      nextTiktokEnabled &&
      (!hasValue(nextTiktokClientKey) ||
        !hasValue(nextTiktokClientSecretEncrypted))
    ) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { tiktokEnabled: TIKTOK_NOT_CONFIGURED },
      });
    }

    const updated = await prisma.platformOAuthConfig.update({
      where: { id: existing.id },
      data: {
        publicBaseUrl: nextPublicBaseUrl,
        metaEnabled: nextMetaEnabled,
        metaAppId: nextMetaAppId,
        metaAppSecretEncrypted: nextMetaAppSecretEncrypted,
        metaGraphVersion:
          input.metaGraphVersion?.trim() ?? existing.metaGraphVersion,
        tiktokEnabled: nextTiktokEnabled,
        tiktokClientKey: nextTiktokClientKey,
        tiktokClientSecretEncrypted: nextTiktokClientSecretEncrypted,
        tiktokScopes: input.tiktokScopes?.trim() ?? existing.tiktokScopes,
      },
    });

    void logAudit({
      req,
      action: "platform.oauth_config.update",
      entityType: "platform_oauth_config",
      entityId: 1,
      targetShopId: null,
      metadata: {
        metaEnabled: updated.metaEnabled,
        hasMetaAppSecret: hasValue(updated.metaAppSecretEncrypted),
        tiktokEnabled: updated.tiktokEnabled,
        hasTiktokClientSecret: hasValue(updated.tiktokClientSecretEncrypted),
      },
    });

    return res.json({ success: true, data: toSafePlatformOAuthConfig(updated) });
  } catch (error) {
    console.error("Error updating platform OAuth config:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function disconnectPlatformOAuthProvider(
  req: Request,
  res: Response,
) {
  if (rejectShopScopedUser(req, res)) return;

  const parsed = oauthProviderParamSchema.safeParse(req.params.provider);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const provider = parsed.data;

  try {
    await ensurePlatformOAuthConfig();

    const updated = await prisma.platformOAuthConfig.update({
      where: { id: 1 },
      data:
        provider === "meta"
          ? {
              metaEnabled: false,
              metaAppId: null,
              metaAppSecretEncrypted: null,
            }
          : {
              tiktokEnabled: false,
              tiktokClientKey: null,
              tiktokClientSecretEncrypted: null,
            },
    });

    void logAudit({
      req,
      action: "platform.oauth_config.update",
      entityType: "platform_oauth_config",
      entityId: 1,
      targetShopId: null,
      metadata: {
        provider,
        disconnected: true,
        metaEnabled: updated.metaEnabled,
        tiktokEnabled: updated.tiktokEnabled,
      },
    });

    return res.json({ success: true, data: toSafePlatformOAuthConfig(updated) });
  } catch (error) {
    console.error("Error disconnecting platform OAuth provider:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
