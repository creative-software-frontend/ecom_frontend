import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  approveRechargeSchema,
  rejectRechargeSchema,
  superRechargeListQuerySchema,
  updateRechargeAmountSchema,
} from "../schemas/recharge.schema.js";

interface SuperRechargeRow {
  id: number;
  shopId: number;
  purpose: string;
  method: string;
  accountNumber: string;
  userTrxId: string;
  internalTrxId: string | null;
  amount: number | Prisma.Decimal;
  proofImageUrl: string | null;
  status: string;
  adminNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  shop: {
    id: number;
    name: string;
    slug: string;
    accountBalance: number | Prisma.Decimal;
    smsBalance: number | Prisma.Decimal;
  };
  submittedBy: { id: number; name: string; email: string };
  reviewedBy: { id: number; name: string } | null;
}

interface PurposeStatusGroupRow {
  purpose: string;
  status: string;
  _count?: { _all: number };
  _sum?: { amount: unknown };
}

interface PurposeSummary {
  pendingCount: number;
  approvedCount: number;
  approvedTotal: number;
}

class RechargeHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "RechargeHttpError";
    this.status = status;
  }
}

function isUniqueTarget(error: unknown, targetName: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const target = error.meta?.target;
  return (
    (Array.isArray(target) && target.includes(targetName)) ||
    (typeof target === "string" && target.includes(targetName))
  );
}

function respondWithError(
  res: Response,
  error: unknown,
  context: string,
) {
  if (error instanceof RechargeHttpError) {
    return res
      .status(error.status)
      .json({ success: false, message: error.message });
  }
  if (isUniqueTarget(error, "activeTrxId")) {
    return res.status(409).json({
      success: false,
      message: "This TrxID is already used or pending review.",
    });
  }
  if (isUniqueTarget(error, "internalTrxId")) {
    return res.status(409).json({
      success: false,
      message: "Could not generate a unique internal TrxID. Please retry.",
    });
  }
  console.error(`${context} failed:`, error);
  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
}

function serializeSuperRecharge(row: SuperRechargeRow) {
  return {
    id: row.id,
    shopId: row.shopId,
    purpose: row.purpose,
    method: row.method,
    accountNumber: row.accountNumber,
    userTrxId: row.userTrxId,
    internalTrxId: row.internalTrxId,
    amount: Number(row.amount),
    proofImageUrl: row.proofImageUrl,
    status: row.status,
    adminNote: row.adminNote,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    shop: {
      id: row.shop.id,
      name: row.shop.name,
      slug: row.shop.slug,
      accountBalance: Number(row.shop.accountBalance ?? 0),
      smsBalance: Number(row.shop.smsBalance ?? 0),
    },
    submittedBy: {
      id: row.submittedBy.id,
      name: row.submittedBy.name,
      email: row.submittedBy.email,
    },
    reviewedBy: row.reviewedBy
      ? { id: row.reviewedBy.id, name: row.reviewedBy.name }
      : null,
  };
}

async function generateInternalTrxId(tx: Prisma.TransactionClient) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = randomBytes(6)
      .toString("hex")
      .toUpperCase()
      .slice(0, 10);
    const taken = await tx.rechargeRequest.findFirst({
      where: { internalTrxId: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
  }
  throw new RechargeHttpError(
    500,
    "Could not generate a unique internal TrxID. Please retry.",
  );
}

export async function listSuperRecharges(req: Request, res: Response) {
  const parsed = superRechargeListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { purpose, status, q, shopId, page, limit } = parsed.data;
  const where: Prisma.RechargeRequestWhereInput = {
    ...(shopId && { shopId }),
    ...(purpose !== "all" && { purpose }),
    ...(status !== "all" && { status }),
    ...(q && {
      OR: [
        { userTrxId: { contains: q } },
        { internalTrxId: { contains: q } },
        { accountNumber: { contains: q } },
        { shop: { name: { contains: q } } },
      ],
    }),
  };
  const summaryWhere: Prisma.RechargeRequestWhereInput = {
    ...(shopId && { shopId }),
  };

  try {
    const [items, total, groups] = await Promise.all([
      prisma.rechargeRequest.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          shop: {
            select: {
              id: true,
              name: true,
              slug: true,
              accountBalance: true,
              smsBalance: true,
            },
          },
          submittedBy: { select: { id: true, name: true, email: true } },
          reviewedBy: { select: { id: true, name: true } },
        },
      }),
      prisma.rechargeRequest.count({ where }),
      prisma.rechargeRequest.groupBy({
        by: ["purpose", "status"],
        where: summaryWhere,
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);

    const sms: PurposeSummary = {
      pendingCount: 0,
      approvedCount: 0,
      approvedTotal: 0,
    };
    const general: PurposeSummary = {
      pendingCount: 0,
      approvedCount: 0,
      approvedTotal: 0,
    };

    for (const row of groups as PurposeStatusGroupRow[]) {
      const target = row.purpose === "sms" ? sms : general;
      const count = row._count?._all ?? 0;
      if (row.status === "pending") target.pendingCount += count;
      if (row.status === "approved") {
        target.approvedCount += count;
        target.approvedTotal += Number(row._sum?.amount ?? 0);
      }
    }

    return res.json({
      success: true,
      data: {
        items: items.map((item) => serializeSuperRecharge(item)),
        total,
        page,
        limit,
        summary: { sms, general },
      },
    });
  } catch (error) {
    return respondWithError(res, error, "listSuperRecharges");
  }
}

export async function updateRechargeAmount(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (!id) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid recharge request id" });
  }

  const parsed = updateRechargeAmountSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { amount, adminNote } = parsed.data;
  try {
    const existing = await prisma.rechargeRequest.findUnique({
      where: { id },
      select: {
        id: true,
        shopId: true,
        purpose: true,
        amount: true,
        adminNote: true,
        status: true,
      },
    });
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Recharge request not found." });
    }

    if (existing.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "Amount cannot be changed after approval or rejection.",
      });
    }

    const result = await prisma.rechargeRequest.updateMany({
      where: { id, status: "pending" },
      data: {
        amount,
        ...(adminNote !== undefined && { adminNote }),
      },
    });
    if (result.count !== 1) {
      return res.status(409).json({
        success: false,
        message: "Amount cannot be changed after approval or rejection.",
      });
    }

    void logAudit({
      req,
      action: "recharge.amount_update",
      entityType: "recharge_request",
      entityId: id,
      metadata: {
        purpose: existing.purpose,
        amount,
        previousAmount: Number(existing.amount),
      },
      targetShopId: existing.shopId,
    });

    return res.json({
      success: true,
      data: {
        id,
        purpose: existing.purpose,
        amount,
        adminNote: adminNote === undefined ? existing.adminNote : adminNote,
        status: "pending",
      },
    });
  } catch (error) {
    return respondWithError(res, error, "updateRechargeAmount");
  }
}

export async function approveRecharge(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (!id) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid recharge request id" });
  }

  const parsed = approveRechargeSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const reviewedById = req.user?.id;
  if (!reviewedById) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const { amount: overrideAmount, adminNote } = parsed.data;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.rechargeRequest.findUnique({
        where: { id },
        select: {
          id: true,
          shopId: true,
          purpose: true,
          amount: true,
          userTrxId: true,
          status: true,
        },
      });
      if (!existing) {
        throw new RechargeHttpError(404, "Recharge request not found.");
      }
      if (existing.status !== "pending") {
        throw new RechargeHttpError(
          409,
          "This recharge request has already been processed.",
        );
      }

      const duplicateApproved = await tx.rechargeRequest.findFirst({
        where: {
          userTrxId: existing.userTrxId,
          status: "approved",
          id: { not: id },
        },
        select: { id: true },
      });
      if (duplicateApproved) {
        throw new RechargeHttpError(
          409,
          "This TrxID has already been used in an approved recharge.",
        );
      }

      const internalTrxId = await generateInternalTrxId(tx);
      const finalAmount = overrideAmount ?? Number(existing.amount);
      const reviewedAt = new Date();

      // Atomic compare-and-set: only the first pending→approved transition wins.
      const claim = await tx.rechargeRequest.updateMany({
        where: { id, status: "pending" },
        data: {
          status: "approved",
          activeTrxId: existing.userTrxId,
          internalTrxId,
          reviewedById,
          reviewedAt,
          ...(overrideAmount !== undefined && { amount: overrideAmount }),
          ...(adminNote !== undefined && { adminNote }),
        },
      });
      if (claim.count !== 1) {
        throw new RechargeHttpError(
          409,
          "This recharge request has already been processed.",
        );
      }

      const shop = await tx.shop.update({
        where: { id: existing.shopId },
        data:
          existing.purpose === "sms"
            ? { smsBalance: { increment: finalAmount } }
            : { accountBalance: { increment: finalAmount } },
        select: { accountBalance: true, smsBalance: true },
      });

      return {
        id,
        shopId: existing.shopId,
        purpose: existing.purpose,
        amount: finalAmount,
        userTrxId: existing.userTrxId,
        internalTrxId,
        status: "approved",
        balances: {
          accountBalance: Number(shop.accountBalance ?? 0),
          smsBalance: Number(shop.smsBalance ?? 0),
        },
      };
    });

    void logAudit({
      req,
      action: "recharge.approve",
      entityType: "recharge_request",
      entityId: result.id,
      metadata: {
        purpose: result.purpose,
        amount: result.amount,
        userTrxId: result.userTrxId,
        internalTrxId: result.internalTrxId,
      },
      targetShopId: result.shopId,
    });

    return res.json({ success: true, data: result });
  } catch (error) {
    return respondWithError(res, error, "approveRecharge");
  }
}

export async function rejectRecharge(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (!id) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid recharge request id" });
  }

  const parsed = rejectRechargeSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const reviewedById = req.user?.id;
  if (!reviewedById) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const { adminNote } = parsed.data;
  try {
    const existing = await prisma.rechargeRequest.findUnique({
      where: { id },
      select: {
        id: true,
        shopId: true,
        purpose: true,
        amount: true,
        userTrxId: true,
        status: true,
      },
    });
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Recharge request not found." });
    }
    if (existing.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "This recharge request has already been processed.",
      });
    }

    const result = await prisma.rechargeRequest.updateMany({
      where: { id, status: "pending" },
      data: {
        status: "rejected",
        activeTrxId: null,
        adminNote,
        reviewedById,
        reviewedAt: new Date(),
      },
    });
    if (result.count !== 1) {
      return res.status(409).json({
        success: false,
        message: "This recharge request has already been processed.",
      });
    }

    void logAudit({
      req,
      action: "recharge.reject",
      entityType: "recharge_request",
      entityId: id,
      metadata: {
        purpose: existing.purpose,
        amount: Number(existing.amount),
        userTrxId: existing.userTrxId,
        adminNote,
      },
      targetShopId: existing.shopId,
    });

    return res.json({
      success: true,
      data: { id, status: "rejected", adminNote },
    });
  } catch (error) {
    return respondWithError(res, error, "rejectRecharge");
  }
}
