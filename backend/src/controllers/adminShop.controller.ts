import type { Request, Response } from "express";
import { sendValidationError } from "../lib/validation.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { parseId } from "../lib/parseId.js";
import { logAudit } from "../lib/auditLog.js";
import { generateShopSlug, isShopSlugUniqueConflict } from "../lib/shopSlug.js";
import { createDefaultLandingPageInTx } from "../lib/defaultLandingPage.js";
import { seedDefaultShopCatalogInTx } from "../lib/defaultShopCatalog.js";
import {
  createShopSchema,
  updateShopSchema,
} from "../schemas/adminShop.schema.js";

function toApiShape(
  s: {
    id: number;
    name: string;
    slug: string;
    status: string;
    division: string;
    ownerName: string | null;
    mobile: string | null;
    address: string | null;
    trialEndsAt: Date | null;
    expiryDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
    accountBalance: Prisma.Decimal;
    smsBalance: Prisma.Decimal;
    orderFee: Prisma.Decimal;
  },
  userCount = 0,
  ordersLast30Days = 0,
  ownershipStatus = "unverified",
) {
  return {
    id: s.id,
    name: s.name,
    slug: s.slug,
    status: s.status,
    division: s.division,
    ownerName: s.ownerName ?? "",
    mobile: s.mobile ?? "",
    address: s.address ?? "",
    trialEndsAt: s.trialEndsAt,
    expiryDate: s.expiryDate,
    userCount,
    accountBalance: Number(s.accountBalance),
    smsBalance: Number(s.smsBalance),
    orderFee: Number(s.orderFee),
    ordersLast30Days,
    ownershipStatus,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

export async function listShops(_req: Request, res: Response) {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const shops = await prisma.shop.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { users: true } },
        ownership: { select: { status: true } },
      },
    });

    const shopIds = shops.map((s) => s.id);
    const orderCounts =
      shopIds.length === 0
        ? []
        : await prisma.order.groupBy({
            by: ["shopId"],
            where: {
              shopId: { in: shopIds },
              status: { not: "cancelled" },
              createdAt: { gte: thirtyDaysAgo },
            },
            _count: { _all: true },
          });
    const countMap = new Map(
      orderCounts.map((row) => [row.shopId, row._count._all]),
    );

    return res.json({
      success: true,
      data: shops.map((s) =>
        toApiShape(
          s,
          s._count.users,
          countMap.get(s.id) ?? 0,
          s.ownership?.status ?? "unverified",
        ),
      ),
    });
  } catch (error) {
    console.error("listShops failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function createShop(req: Request, res: Response) {
  const parsed = createShopSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  try {
    let shop: Awaited<ReturnType<typeof prisma.shop.create>> | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      const slug = await generateShopSlug(parsed.data.name);
      try {
        shop = await prisma.$transaction(async (tx) => {
          const createdShop = await tx.shop.create({
            data: {
              slug,
              name: parsed.data.name,
              mobile: parsed.data.mobile || null,
              address: parsed.data.address || null,
              status: parsed.data.status,
              division: parsed.data.division,
              ownerName: parsed.data.ownerName || null,
              ...(parsed.data.orderFee !== undefined && {
                orderFee: new Prisma.Decimal(parsed.data.orderFee),
              }),
            },
          });
          await createDefaultLandingPageInTx(tx, createdShop.id, createdShop.name);
          await seedDefaultShopCatalogInTx(tx, createdShop.id);
          return createdShop;
        });
        break;
      } catch (error) {
        if (!isShopSlugUniqueConflict(error) || attempt === 2) throw error;
      }
    }

    if (!shop) throw new Error("Could not create shop with a unique URL");

    void logAudit({
      req,
      action: "shop.create",
      entityType: "shop",
      entityId: shop.id,
      metadata: { name: shop.name, slug: shop.slug },
      targetShopId: shop.id,
    });
    return res.status(201).json({ success: true, data: toApiShape(shop) });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A shop URL with this name was just created. Please try again.",
        errors: {
          name: "A shop with this name was just created. Please try again.",
        },
      });
    }
    console.error("createShop failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateShop(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ success: false, message: "Invalid shop ID" });
  }
  const parsed = updateShopSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  try {
    const existing = await prisma.shop.findUnique({ where: { id } });
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Shop not found" });
    }

    const shopData = {
      ...(parsed.data.name !== undefined && { name: parsed.data.name }),
      ...(parsed.data.mobile !== undefined && {
        mobile: parsed.data.mobile || null,
      }),
      ...(parsed.data.address !== undefined && {
        address: parsed.data.address || null,
      }),
      ...(parsed.data.status !== undefined && { status: parsed.data.status }),
      ...(parsed.data.division !== undefined && {
        division: parsed.data.division,
      }),
      ...(parsed.data.ownerName !== undefined && {
        ownerName: parsed.data.ownerName || null,
      }),
      ...(parsed.data.orderFee !== undefined && {
        orderFee: new Prisma.Decimal(parsed.data.orderFee),
      }),
      ...(parsed.data.smsBalance !== undefined && {
        smsBalance: new Prisma.Decimal(parsed.data.smsBalance),
      }),
    };

    // Only a real status transition needs the cross-entity sync transaction.
    const isStatusTransition =
      parsed.data.status !== undefined &&
      parsed.data.status !== existing.status;

    let updated: Awaited<ReturnType<typeof prisma.shop.update>>;
    if (isStatusTransition) {
      updated = await prisma.$transaction(async (tx) => {
        const shop = await tx.shop.update({ where: { id }, data: shopData });

        // Keep Shop.status and the shop_admin account in sync inside the same
        // transaction as the status change.
        const nextStatus = parsed.data.status;
        if (nextStatus === "active" && existing.status !== "active") {
          const activeAdminCount = await tx.user.count({
            where: {
              shopId: id,
              status: "active",
              role: { name: "shop_admin" },
            },
          });
          if (activeAdminCount === 0) {
            // At most one admin is resurrected — never revive a second old owner.
            const inactiveAdmin = await tx.user.findFirst({
              where: {
                shopId: id,
                status: "inactive",
                role: { name: "shop_admin" },
              },
              orderBy: [{ lastLoginAt: "desc" }, { id: "desc" }],
            });
            if (inactiveAdmin) {
              await tx.user.update({
                where: { id: inactiveAdmin.id },
                data: { status: "active" },
              });
            }
          }
        } else if (nextStatus === "inactive") {
          const activeAdmins = await tx.user.findMany({
            where: {
              shopId: id,
              status: "active",
              role: { name: "shop_admin" },
            },
            select: { id: true },
          });
          const adminIds = activeAdmins.map((admin) => admin.id);
          if (adminIds.length > 0) {
            await tx.user.updateMany({
              where: { id: { in: adminIds } },
              data: { status: "inactive" },
            });
            await tx.refreshToken.updateMany({
              where: { userId: { in: adminIds }, revokedAt: null },
              data: { revokedAt: new Date() },
            });
          }
        }

        return shop;
      });
    } else {
      updated = await prisma.shop.update({ where: { id }, data: shopData });
    }

    const action =
      parsed.data.status === "inactive"
        ? "shop.deactivate"
        : parsed.data.status === "active"
          ? "shop.activate"
          : "shop.update";

    void logAudit({
      req,
      action,
      entityType: "shop",
      entityId: updated.id,
      metadata: {
        name: updated.name,
        status: updated.status,
        ...(parsed.data.smsBalance !== undefined && {
          previousSmsBalance: Number(existing.smsBalance),
          smsBalance: Number(updated.smsBalance),
        }),
      },
      targetShopId: updated.id,
    });

    return res.json({ success: true, data: toApiShape(updated) });
  } catch (error) {
    console.error("updateShop failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
