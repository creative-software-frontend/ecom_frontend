import type { Request, Response } from "express";
import {
  ensureShopCourierAccounts,
  isCourierSlug,
  toSafeCourierAccount,
} from "./adminCourierAccount.controller.js";
import { logAudit } from "../lib/auditLog.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  COURIER_SLUGS,
  lockCourierAccountSchema,
  type CourierSlug,
} from "../schemas/courierAccount.schema.js";
import {
  ensureShopSmsGatewayAccount,
  toSafeSmsGatewayAccount,
} from "./adminSmsGateway.controller.js";
import { lockSmsGatewaySchema } from "../schemas/smsGateway.schema.js";
import {
  ensureShopMarketingSettings,
  toSafeMarketingSettings,
} from "./adminMarketingSettings.controller.js";
import { lockMarketingSettingsSchema } from "../schemas/marketingSettings.schema.js";

/* ================================================================
   Platform-controlled courier credential locks.
   Secrets are never read or returned here: only the shared safe
   serializer (masked previews + flags) is used for output.
   ================================================================ */

export async function listShopCourierAccounts(req: Request, res: Response) {
  const shopId = parseId(req.params.id);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true },
    });
    if (!shop) {
      return res.status(404).json({ success: false, message: "Shop not found" });
    }

    await ensureShopCourierAccounts(shop.id);
    const rows = await prisma.courierAccount.findMany({
      where: { shopId: shop.id },
    });
    rows.sort(
      (a, b) =>
        COURIER_SLUGS.indexOf(a.slug as CourierSlug) -
        COURIER_SLUGS.indexOf(b.slug as CourierSlug),
    );

    return res.status(200).json({
      success: true,
      data: rows.map(toSafeCourierAccount),
    });
  } catch (error) {
    console.error("Error listing shop courier accounts:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function setShopCourierLock(req: Request, res: Response) {
  const shopId = parseId(req.params.id);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  const slugParam = typeof req.params.slug === "string" ? req.params.slug : "";
  if (!isCourierSlug(slugParam)) {
    return res.status(404).json({ success: false, message: "Courier account not found" });
  }

  const parsed = lockCourierAccountSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true },
    });
    if (!shop) {
      return res.status(404).json({ success: false, message: "Shop not found" });
    }

    await ensureShopCourierAccounts(shop.id);
    const updated = await prisma.courierAccount.update({
      where: { shopId_slug: { shopId: shop.id, slug: slugParam } },
      data: { isLocked: parsed.data.isLocked },
    });

    void logAudit({
      req,
      action: parsed.data.isLocked
        ? "courier.account_lock"
        : "courier.account_unlock",
      entityType: "courier_account",
      entityId: updated.id,
      targetShopId: shop.id,
      metadata: { slug: updated.slug, isLocked: updated.isLocked },
    });

    return res.status(200).json({
      success: true,
      data: toSafeCourierAccount(updated),
    });
  } catch (error) {
    console.error("Error setting courier account lock:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/* ================================================================
   Platform-controlled SMS gateway credential locks.
   Uses the shared safe serializer; secrets never leave the server.
   ================================================================ */

export async function getShopSmsGateway(req: Request, res: Response) {
  const shopId = parseId(req.params.id);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true },
    });
    if (!shop) {
      return res.status(404).json({ success: false, message: "Shop not found" });
    }

    const row = await ensureShopSmsGatewayAccount(shop.id);
    return res.status(200).json({
      success: true,
      data: toSafeSmsGatewayAccount(row),
    });
  } catch (error) {
    console.error("Error loading shop SMS gateway:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function setShopSmsGatewayLock(req: Request, res: Response) {
  const shopId = parseId(req.params.id);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  const parsed = lockSmsGatewaySchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true },
    });
    if (!shop) {
      return res.status(404).json({ success: false, message: "Shop not found" });
    }

    const existing = await ensureShopSmsGatewayAccount(shop.id);
    const updated = await prisma.smsGatewayAccount.update({
      where: { id: existing.id },
      data: { isLocked: parsed.data.isLocked },
    });

    void logAudit({
      req,
      action: parsed.data.isLocked
        ? "sms.gateway_lock"
        : "sms.gateway_unlock",
      entityType: "sms_gateway_account",
      entityId: updated.id,
      targetShopId: shop.id,
      metadata: { isLocked: updated.isLocked },
    });

    return res.status(200).json({
      success: true,
      data: toSafeSmsGatewayAccount(updated),
    });
  } catch (error) {
    console.error("Error setting SMS gateway lock:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/* ================================================================
   Platform-controlled marketing credential locks.
   Uses the shared safe serializer; tokens never leave the server.
   ================================================================ */

export async function getShopMarketingSettings(req: Request, res: Response) {
  const shopId = parseId(req.params.id);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true },
    });
    if (!shop) {
      return res.status(404).json({ success: false, message: "Shop not found" });
    }

    const row = await ensureShopMarketingSettings(shop.id);
    return res.status(200).json({
      success: true,
      data: toSafeMarketingSettings(row),
    });
  } catch (error) {
    console.error("Error loading shop marketing settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function setShopMarketingLock(req: Request, res: Response) {
  const shopId = parseId(req.params.id);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  const parsed = lockMarketingSettingsSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true },
    });
    if (!shop) {
      return res.status(404).json({ success: false, message: "Shop not found" });
    }

    const existing = await ensureShopMarketingSettings(shop.id);
    const updated = await prisma.marketingSettings.update({
      where: { id: existing.id },
      data: { isLocked: parsed.data.isLocked },
    });

    void logAudit({
      req,
      action: parsed.data.isLocked
        ? "marketing.settings_lock"
        : "marketing.settings_unlock",
      entityType: "marketing_settings",
      entityId: updated.id,
      targetShopId: shop.id,
      metadata: { isLocked: updated.isLocked },
    });

    return res.status(200).json({
      success: true,
      data: toSafeMarketingSettings(updated),
    });
  } catch (error) {
    console.error("Error setting marketing settings lock:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
