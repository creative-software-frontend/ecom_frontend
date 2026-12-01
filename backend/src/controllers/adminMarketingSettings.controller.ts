import type { Request, Response } from "express";
import { logAudit } from "../lib/auditLog.js";
import { encryptSecret } from "../lib/crypto.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import { marketingSettingsSaveSchema } from "../schemas/marketingSettings.schema.js";

type MarketingSettingsRow = NonNullable<
  Awaited<ReturnType<typeof prisma.marketingSettings.findUnique>>
>;

const MARKETING_LOCKED_MESSAGE =
  "Marketing credentials are locked by platform administration. Contact support to unlock.";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop marketing settings here.",
    });
    return null;
  }
  return shopId;
}

/** Creates the clean default row for a shop when it does not exist yet. */
export async function ensureShopMarketingSettings(
  shopId: number,
): Promise<MarketingSettingsRow> {
  return prisma.marketingSettings.upsert({
    where: { shopId },
    create: { shopId },
    update: {},
  });
}

/** Safe serializer: never expose encrypted or raw tokens. */
export function toSafeMarketingSettings(row: MarketingSettingsRow) {
  return {
    isLocked: row.isLocked,
    facebook: {
      enabled: row.facebookEnabled,
      pixel_id: row.facebookPixelId ?? "",
      test_event_code: row.facebookTestEventCode ?? "",
      token_saved: row.facebookTokenEncrypted !== null,
      token_updated_at: row.facebookTokenUpdatedAt,
    },
    tiktok: {
      enabled: row.tiktokEnabled,
      pixel_id: row.tiktokPixelId ?? "",
      token_saved: row.tiktokTokenEncrypted !== null,
      token_updated_at: row.tiktokTokenUpdatedAt,
    },
    gtm: {
      enabled: row.gtmEnabled,
      container_id: row.gtmContainerId ?? "",
    },
  };
}

export async function getMarketingSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const row = await ensureShopMarketingSettings(shopId);
    return res.json({ success: true, data: toSafeMarketingSettings(row) });
  } catch (error) {
    console.error("Error loading marketing settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateMarketingSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = marketingSettingsSaveSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const input = parsed.data;

  try {
    const existing = await ensureShopMarketingSettings(shopId);
    if (existing.isLocked) {
      return res
        .status(423)
        .json({ success: false, message: MARKETING_LOCKED_MESSAGE });
    }

    const fbTokenInput =
      typeof input.facebook.token_input === "string"
        ? input.facebook.token_input
        : "";
    const ttTokenInput =
      typeof input.tiktok.token_input === "string" ? input.tiktok.token_input : "";

    const data: {
      facebookEnabled: boolean;
      facebookPixelId: string | null;
      facebookTestEventCode: string | null;
      facebookTokenEncrypted?: string | null;
      facebookTokenUpdatedAt?: Date | null;
      tiktokEnabled: boolean;
      tiktokPixelId: string | null;
      tiktokTokenEncrypted?: string | null;
      tiktokTokenUpdatedAt?: Date | null;
      gtmEnabled: boolean;
      gtmContainerId: string | null;
    } = {
      facebookEnabled: input.facebook.enabled,
      facebookPixelId: input.facebook.pixel_id || null,
      facebookTestEventCode: input.facebook.test_event_code || null,
      tiktokEnabled: input.tiktok.enabled,
      tiktokPixelId: input.tiktok.pixel_id || null,
      gtmEnabled: input.gtm.enabled,
      gtmContainerId: input.gtm.container_id || null,
    };

    if (fbTokenInput.length > 0) {
      data.facebookTokenEncrypted = encryptSecret(fbTokenInput);
      data.facebookTokenUpdatedAt = new Date();
    }
    // empty token_input => preserve existing encrypted token & timestamp

    if (ttTokenInput.length > 0) {
      data.tiktokTokenEncrypted = encryptSecret(ttTokenInput);
      data.tiktokTokenUpdatedAt = new Date();
    }

    const updated = await prisma.marketingSettings.update({
      where: { id: existing.id },
      data,
    });

    void logAudit({
      req,
      action: "settings.marketing_update",
      entityType: "marketing_settings",
      entityId: updated.id,
      targetShopId: shopId,
    });

    return res.json({ success: true, data: toSafeMarketingSettings(updated) });
  } catch (error) {
    console.error("Error updating marketing settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
