import type { Request, Response } from "express";
import { logAudit, type AuditAction } from "../lib/auditLog.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import { storefrontSaveSchema } from "../schemas/storefrontSettings.schema.js";

// The shared AuditAction union has not been extended with settings actions yet.
// These controllers must stay within their own files, so the literals are
// asserted here rather than changing the shared type.
const STOREFRONT_UPDATE_ACTION = "settings.storefront_update" as AuditAction;

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop storefront settings here.",
    });
    return null;
  }
  return shopId;
}

/* ================================================================
   DB row -> API shape
   ================================================================ */

type StorefrontRow = NonNullable<
  Awaited<ReturnType<typeof prisma.storefrontSettings.findUnique>>
>;
type BannerRow = Awaited<ReturnType<typeof prisma.banner.findMany>>[number];

function bannerToApi(b: BannerRow) {
  return {
    id: b.id,
    image_url: b.imageUrl,
    alt_text: b.altText ?? "",
    link_url: b.linkUrl ?? "",
    is_active: b.isActive,
  };
}

function toApiShape(settings: StorefrontRow, banners: BannerRow[]) {
  return {
    announcement: {
      enabled: settings.announcementEnabled,
      marquee_text: settings.announcementText ?? "",
      order_note: settings.orderNote ?? "",
    },
    banners: banners.map(bannerToApi),
    brand_colors: {
      primary: settings.primaryColor,
      background: settings.backgroundColor,
    },
  };
}

/* ================================================================
   GET /api/shop/settings/storefront
   ================================================================ */

export async function getStorefrontSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const [settings, banners] = await Promise.all([
      prisma.storefrontSettings.upsert({
        where: { shopId },
        update: {},
        create: { shopId },
      }),
      prisma.banner.findMany({ where: { shopId }, orderBy: { position: "asc" } }),
    ]);
    return res.json({ success: true, data: toApiShape(settings, banners) });
  } catch (error) {
    console.error("Error fetching storefront settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/* ================================================================
   PUT /api/shop/settings/storefront

   Single transactional save, scoped to req.user.shopId:
     1. Upsert the shop's announcement + brand colors
     2. Reconcile that shop's banners — new / updated / deleted
     3. Return fresh state from the same transaction
   ================================================================ */

export async function updateStorefrontSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = storefrontSaveSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  const { announcement, banners, brand_colors } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Upsert this shop's settings row
      const values = {
        announcementEnabled: announcement.enabled,
        announcementText: announcement.marquee_text || null,
        orderNote: announcement.order_note || null,
        primaryColor: brand_colors.primary,
        backgroundColor: brand_colors.background,
      };
      await tx.storefrontSettings.upsert({
        where: { shopId },
        update: values,
        create: { shopId, ...values },
      });

      // 2. Diff banners — one shop-scoped read for all current IDs
      const currentRows = await tx.banner.findMany({
        where: { shopId },
        select: { id: true },
      });
      const currentIds = new Set(currentRows.map((r) => r.id));
      const incomingIds = banners
        .map((b) => b.id)
        .map(parseId)
        .filter((id): id is number => id !== null && currentIds.has(id));

      // Delete removed banners strictly scoped to this shop
      if (incomingIds.length === 0) {
        await tx.banner.deleteMany({ where: { shopId } });
      } else {
        await tx.banner.deleteMany({
          where: { shopId, id: { notIn: incomingIds } },
        });
      }

      // Upsert each banner; position follows array index
      for (const [i, b] of banners.entries()) {
        const candidateId = parseId(b.id);
        // Only IDs verified against this shop's rows may be updated.
        const existingId =
          candidateId !== null && currentIds.has(candidateId)
            ? candidateId
            : undefined;
        const data = {
          imageUrl: b.image_url,
          altText: b.alt_text ?? null,
          linkUrl: b.link_url || null,
          isActive: b.is_active,
          position: i,
        };
        if (existingId !== undefined) {
          await tx.banner.update({ where: { id: existingId }, data });
        } else {
          await tx.banner.create({ data: { ...data, shopId } });
        }
      }

      // 3. Read fresh shop-scoped state inside the same transaction
      const [freshSettings, freshBanners] = await Promise.all([
        tx.storefrontSettings.findUnique({ where: { shopId } }),
        tx.banner.findMany({ where: { shopId }, orderBy: { position: "asc" } }),
      ]);

      if (!freshSettings) {
        throw new Error("Storefront settings missing after upsert");
      }
      return { settings: freshSettings, banners: freshBanners };
    });

    void logAudit({
      req,
      action: STOREFRONT_UPDATE_ACTION,
      entityType: "storefront_settings",
      entityId: result.settings.id,
      targetShopId: shopId,
      metadata: { bannerCount: result.banners.length },
    });

    return res.json({
      success: true,
      data: toApiShape(result.settings, result.banners),
    });
  } catch (error) {
    console.error("Error updating storefront settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
