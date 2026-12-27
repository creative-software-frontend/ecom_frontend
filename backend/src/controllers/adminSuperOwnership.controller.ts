import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";

import { logAudit } from "../lib/auditLog.js";
import { serializeOwnershipForSuper } from "../lib/ownershipDto.js";
import { OWNERSHIP_KEY_RE, readPrivateOwnershipFile } from "../lib/ownershipStorage.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  approveOwnershipSchema,
  rejectOwnershipSchema,
  superOwnershipListQuerySchema,
} from "../schemas/ownership.schema.js";

async function notPending(shopId: number, res: Response) {
  const existing = await prisma.shopOwnership.findUnique({
    where: { shopId },
    select: { status: true },
  });
  if (existing === null) {
    return res.status(404).json({ success: false, message: "Ownership not found" });
  }
  return res.status(409).json({
    success: false,
    message: "Only pending ownership submissions can be reviewed.",
  });
}

export async function listSuperOwnerships(req: Request, res: Response) {
  const parsed = superOwnershipListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { q, status } = parsed.data;
  const where: Prisma.ShopOwnershipWhereInput = {
    status: status === "all" ? { not: "unverified" } : status,
    ...(q !== undefined && {
      OR: [
        { shop: { name: { contains: q } } },
        { fullName: { contains: q } },
        { nidNumber: { contains: q } },
      ],
    }),
  };

  try {
    const [rows, grouped] = await Promise.all([
      prisma.shopOwnership.findMany({
        where,
        include: {
          shop: { select: { id: true, name: true, slug: true, mobile: true } },
        },
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      }),
      prisma.shopOwnership.groupBy({
        by: ["status"],
        where: { status: { not: "unverified" } },
        _count: { _all: true },
      }),
    ]);

    const counts = { total: 0, pending: 0, verified: 0, rejected: 0 };
    for (const group of grouped) {
      const key = group.status;
      if (key === "pending" || key === "verified" || key === "rejected") {
        counts[key] = group._count._all;
        counts.total += group._count._all;
      }
    }

    return res.json({
      success: true,
      data: { items: rows.map((row) => serializeOwnershipForSuper(row, row.shop)), counts },
    });
  } catch (error) {
    console.error("listSuperOwnerships failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function getSuperOwnership(req: Request, res: Response) {
  const shopId = parseId(req.params.shopId);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true, name: true, slug: true, mobile: true },
    });
    if (shop === null) {
      return res.status(404).json({ success: false, message: "Shop not found" });
    }

    const row = await prisma.shopOwnership.findUnique({ where: { shopId } });
    return res.json({
      success: true,
      data: serializeOwnershipForSuper(row, shop),
    });
  } catch (error) {
    console.error("getSuperOwnership failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function getSuperOwnershipDocument(req: Request, res: Response) {
  const shopId = parseId(req.params.shopId);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  const filename = req.params.filename;
  if (typeof filename !== "string" || !OWNERSHIP_KEY_RE.test(filename)) {
    return res.status(404).json({ success: false, message: "Document not found" });
  }

  try {
    const row = await prisma.shopOwnership.findUnique({
      where: { shopId },
      select: {
        profilePhotoKey: true,
        nidFrontKey: true,
        nidBackKey: true,
      },
    });
    const linked =
      row !== null &&
      [row.profilePhotoKey, row.nidFrontKey, row.nidBackKey].includes(filename);
    if (!linked) {
      return res
        .status(404)
        .json({ success: false, message: "Document not found" });
    }

    const buffer = await readPrivateOwnershipFile(shopId, filename);
    if (buffer === null) {
      return res
        .status(404)
        .json({ success: false, message: "Document not found" });
    }

    res.setHeader("Content-Type", "image/webp");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(buffer);
  } catch (error) {
    console.error("getSuperOwnershipDocument failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not read the document." });
  }
}

export async function approveSuperOwnership(req: Request, res: Response) {
  const shopId = parseId(req.params.shopId);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  const parsed = approveOwnershipSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const result = await prisma.shopOwnership.updateMany({
      where: { shopId, status: "pending" },
      data: {
        status: "verified",
        adminNote: parsed.data.adminNote ?? null,
        reviewedById: req.user?.id ?? null,
        reviewedAt: new Date(),
      },
    });
    if (result.count === 0) return notPending(shopId, res);

    const row = await prisma.shopOwnership.findUnique({
      where: { shopId },
      include: {
        shop: { select: { id: true, name: true, slug: true, mobile: true } },
      },
    });
    void logAudit({
      req,
      action: "ownership.approve",
      entityType: "shop_ownership",
      entityId: shopId,
      targetShopId: shopId,
      metadata: { adminNote: parsed.data.adminNote ?? null },
    });

    return res.json({
      success: true,
      data: row === null ? null : serializeOwnershipForSuper(row, row.shop),
    });
  } catch (error) {
    console.error("approveSuperOwnership failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not approve ownership." });
  }
}

export async function rejectSuperOwnership(req: Request, res: Response) {
  const shopId = parseId(req.params.shopId);
  if (shopId === null) {
    return res.status(400).json({ success: false, message: "Invalid shop id" });
  }

  const parsed = rejectOwnershipSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const result = await prisma.shopOwnership.updateMany({
      where: { shopId, status: "pending" },
      data: {
        status: "rejected",
        adminNote: parsed.data.adminNote,
        reviewedById: req.user?.id ?? null,
        reviewedAt: new Date(),
      },
    });
    if (result.count === 0) return notPending(shopId, res);

    const row = await prisma.shopOwnership.findUnique({
      where: { shopId },
      include: {
        shop: { select: { id: true, name: true, slug: true, mobile: true } },
      },
    });
    void logAudit({
      req,
      action: "ownership.reject",
      entityType: "shop_ownership",
      entityId: shopId,
      targetShopId: shopId,
      metadata: { adminNote: parsed.data.adminNote },
    });

    return res.json({
      success: true,
      data: row === null ? null : serializeOwnershipForSuper(row, row.shop),
    });
  } catch (error) {
    console.error("rejectSuperOwnership failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not reject ownership." });
  }
}
