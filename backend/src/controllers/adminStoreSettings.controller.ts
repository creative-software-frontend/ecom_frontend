import type { Request, Response } from "express";
import { generateApiKey, hashApiKey } from "../lib/apiKey.js";
import { logAudit } from "../lib/auditLog.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import { storeSettingsV2Schema } from "../schemas/storeSettings.v2.js";

const STORE_UPDATE_ACTION = "settings.store_update";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop store settings here.",
    });
    return null;
  }
  return shopId;
}

// Transform DB row -> API shape (nested contact/social).
function toApiShape(
  row: Awaited<ReturnType<typeof prisma.storeSettings.findUnique>>,
) {
  if (!row) return null;
  return {
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    logo: row.logo,
    contact: {
      phone: row.phone,
      phone_2: row.phone2 ?? "",
      whatsapp: row.whatsapp,
      whatsapp_2: row.whatsapp2 ?? "",
      email: row.email,
      address: row.address,
      google_maps_url: row.googleMapsUrl ?? "",
    },
    social: {
      facebook: row.facebook ?? "",
      instagram: row.instagram ?? "",
      youtube: row.youtube ?? "",
      tiktok: row.tiktok ?? "",
    },
  };
}

export async function getStoreSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    let row = await prisma.storeSettings.findUnique({ where: { shopId } });
    if (!row) {
      // First read for this shop: seed from the shop row instead of 404.
      const shop = await prisma.shop.findUnique({
        where: { id: shopId },
        select: { name: true, mobile: true, address: true },
      });
      if (!shop) {
        return res.status(404).json({
          success: false,
          message: "Shop not found",
        });
      }
      row = await prisma.storeSettings.upsert({
        where: { shopId },
        update: {},
        create: {
          shopId,
          name: shop.name,
          tagline: "",
          description: "",
          logo: null,
          phone: shop.mobile ?? "",
          phone2: null,
          whatsapp: shop.mobile ?? "",
          whatsapp2: null,
          email: "",
          address: shop.address ?? "",
          googleMapsUrl: null,
          facebook: null,
          instagram: null,
          youtube: null,
          tiktok: null,
        },
      });
    }
    return res.json({ success: true, data: toApiShape(row) });
  } catch (error) {
    console.error("Error fetching store settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateStoreSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = storeSettingsV2Schema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error, { emptyPathKey: "" });
  }

  const d = parsed.data;
  const values = {
    name: d.name,
    tagline: d.tagline,
    description: d.description,
    logo: d.logo ?? null,
    phone: d.contact.phone,
    phone2: d.contact.phone_2 || null,
    whatsapp: d.contact.whatsapp,
    whatsapp2: d.contact.whatsapp_2 || null,
    email: d.contact.email,
    address: d.contact.address,
    googleMapsUrl: d.contact.google_maps_url || null,
    facebook: d.social.facebook || null,
    instagram: d.social.instagram || null,
    youtube: d.social.youtube || null,
    tiktok: d.social.tiktok || null,
  };

  try {
    const [row] = await prisma.$transaction([
      prisma.storeSettings.upsert({
        where: { shopId },
        update: values,
        create: { shopId, ...values },
      }),
      prisma.shop.update({
        where: { id: shopId },
        data: { name: d.name },
      }),
    ]);

    void logAudit({
      req,
      action: STORE_UPDATE_ACTION,
      entityType: "store_settings",
      entityId: row.id,
      targetShopId: shopId,
      metadata: { name: row.name },
    });

    return res.json({ success: true, data: toApiShape(row) });
  } catch (error) {
    console.error("Error updating store settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/* ================================================================
   External Shop API key management
   ================================================================ */

export async function getShopApiKey(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: {
        apiKeyHash: true,
        apiKeyPreview: true,
        apiKeyUpdatedAt: true,
      },
    });

    if (!shop) {
      return res
        .status(404)
        .json({ success: false, message: "Shop not found" });
    }

    return res.json({
      success: true,
      data: {
        configured: Boolean(shop.apiKeyHash),
        preview: shop.apiKeyPreview,
        updatedAt: shop.apiKeyUpdatedAt,
      },
    });
  } catch (error) {
    console.error("Error fetching shop API key:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function generateShopApiKey(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const { apiKey: raw, preview } = generateApiKey();
  const updatedAt = new Date();

  try {
    await prisma.shop.update({
      where: { id: shopId },
      data: {
        apiKeyHash: hashApiKey(raw),
        apiKeyPreview: preview,
        apiKeyUpdatedAt: updatedAt,
      },
      select: { id: true },
    });

    void logAudit({
      req,
      action: "settings.api_key_generate",
      entityType: "shop",
      entityId: shopId,
      targetShopId: shopId,
      metadata: { preview },
    });

    // The raw key is returned exactly once — only its hash is persisted.
    return res.status(201).json({
      success: true,
      data: { apiKey: raw, preview, updatedAt },
    });
  } catch (error) {
    console.error("Error generating shop API key:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function revokeShopApiKey(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const updatedAt = new Date();

  try {
    await prisma.shop.update({
      where: { id: shopId },
      data: {
        apiKeyHash: null,
        apiKeyPreview: null,
        apiKeyUpdatedAt: updatedAt,
      },
      select: { id: true },
    });

    void logAudit({
      req,
      action: "settings.api_key_revoke",
      entityType: "shop",
      entityId: shopId,
      targetShopId: shopId,
      metadata: {},
    });

    return res.status(200).json({
      success: true,
      data: { configured: false, preview: null, updatedAt },
    });
  } catch (error) {
    console.error("Error revoking shop API key:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

