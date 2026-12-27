import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  shopRechargeListQuerySchema,
  submitRechargeSchema,
} from "../schemas/recharge.schema.js";

interface RechargeRow {
  id: number;
  shopId: number;
  submittedById: number;
  purpose: string;
  method: string;
  accountNumber: string;
  userTrxId: string;
  internalTrxId: string | null;
  amount: number | Prisma.Decimal;
  proofImageUrl: string | null;
  status: string;
  adminNote: string | null;
  reviewedById: number | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StatusGroupRow {
  status: string;
  _count?: { _all: number };
  _sum?: { amount: unknown };
}

function getShopAccess(req: Request, res: Response) {
  const user = req.user;
  if (!user?.shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins must use /api/admin/super/recharges.",
    });
    return null;
  }
  return { shopId: user.shopId, actorId: user.id };
}

async function loadBalances(shopId: number) {
  const shop = await prisma.shop.findUnique({
    where: { id: shopId },
    select: { accountBalance: true, smsBalance: true, orderFee: true },
  });
  const accountBalance = Number(shop?.accountBalance ?? 0);
  const orderFee = Number(shop?.orderFee ?? 2);
  return {
    accountBalance,
    smsBalance: Number(shop?.smsBalance ?? 0),
    orderFee,
    lowBalanceThreshold: 100,
    isLowBalance: accountBalance < 100,
  };
}

function serializeRecharge(row: RechargeRow) {
  return {
    id: row.id,
    shopId: row.shopId,
    submittedById: row.submittedById,
    purpose: row.purpose,
    method: row.method,
    accountNumber: row.accountNumber,
    userTrxId: row.userTrxId,
    internalTrxId: row.internalTrxId,
    amount: Number(row.amount),
    proofImageUrl: row.proofImageUrl,
    status: row.status,
    adminNote: row.adminNote,
    reviewedById: row.reviewedById,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getShopRechargeBalance(req: Request, res: Response) {
  const access = getShopAccess(req, res);
  if (!access) return;

  try {
    return res.json({ success: true, data: await loadBalances(access.shopId) });
  } catch (error) {
    console.error("getShopRechargeBalance failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function listShopRecharges(req: Request, res: Response) {
  const access = getShopAccess(req, res);
  if (!access) return;

  const parsed = shopRechargeListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { purpose, status, q, page, limit } = parsed.data;
  const where: Prisma.RechargeRequestWhereInput = {
    shopId: access.shopId,
    ...(purpose && { purpose }),
    ...(status !== "all" && { status }),
    ...(q && {
      OR: [
        { userTrxId: { contains: q } },
        { internalTrxId: { contains: q } },
        { accountNumber: { contains: q } },
      ],
    }),
  };
  // Summary totals follow the purpose filter, but never the status filter —
  // the shop needs to see its whole recharge picture at a glance.
  const summaryWhere: Prisma.RechargeRequestWhereInput = {
    shopId: access.shopId,
    ...(purpose && { purpose }),
  };

  try {
    const [items, total, groups, balances] = await Promise.all([
      prisma.rechargeRequest.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      prisma.rechargeRequest.count({ where }),
      prisma.rechargeRequest.groupBy({
        by: ["status"],
        where: summaryWhere,
        _count: { _all: true },
        _sum: { amount: true },
      }),
      loadBalances(access.shopId),
    ]);

    let pendingCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;
    let totalApprovedAmount = 0;
    for (const row of groups as StatusGroupRow[]) {
      const count = row._count?._all ?? 0;
      if (row.status === "pending") pendingCount += count;
      if (row.status === "approved") {
        approvedCount += count;
        totalApprovedAmount += Number(row._sum?.amount ?? 0);
      }
      if (row.status === "rejected") rejectedCount += count;
    }

    return res.json({
      success: true,
      data: {
        items: items.map((item) => serializeRecharge(item)),
        total,
        page,
        limit,
        balances,
        summary: {
          totalApprovedAmount,
          pendingCount,
          approvedCount,
          rejectedCount,
        },
      },
    });
  } catch (error) {
    console.error("listShopRecharges failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function submitRecharge(req: Request, res: Response) {
  const access = getShopAccess(req, res);
  if (!access) return;

  const parsed = submitRechargeSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const input = parsed.data;
  try {
    // Rejected TrxIDs may be retried; only approved/pending ones are consumed.
    const duplicate = await prisma.rechargeRequest.findFirst({
      where: {
        userTrxId: input.userTrxId,
        status: { in: ["approved", "pending"] },
      },
      select: { id: true, status: true },
    });
    if (duplicate) {
      const message =
        duplicate.status === "approved"
          ? "This TrxID has already been used in an approved recharge."
          : "A recharge request with this TrxID is already pending review.";
      return res.status(409).json({
        success: false,
        message,
        errors: { userTrxId: message },
      });
    }

    const created = await prisma.rechargeRequest.create({
      data: {
        shopId: access.shopId,
        submittedById: access.actorId,
        purpose: input.purpose,
        method: input.method,
        accountNumber: input.accountNumber,
        userTrxId: input.userTrxId,
        activeTrxId: input.userTrxId,
        internalTrxId: null,
        amount: input.amount,
        proofImageUrl: input.proofImageUrl ?? null,
        status: "pending",
      },
    });

    void logAudit({
      req,
      action: "recharge.submit",
      entityType: "recharge_request",
      entityId: created.id,
      metadata: {
        purpose: input.purpose,
        method: input.method,
        userTrxId: input.userTrxId,
        amount: input.amount,
      },
      targetShopId: access.shopId,
    });

    return res.status(201).json({
      success: true,
      data: serializeRecharge(created),
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = error.meta?.target;
      if (
        (Array.isArray(target) && target.includes("activeTrxId")) ||
        (typeof target === "string" && target.includes("activeTrxId"))
      ) {
        const message = "This TrxID is already used or pending review.";
        return res.status(409).json({
          success: false,
          message,
          errors: { userTrxId: message },
        });
      }
    }
    console.error("submitRecharge failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
