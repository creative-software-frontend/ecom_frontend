import type { Request } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "./prisma.js";
import { logAudit } from "./auditLog.js";

export const LOW_BALANCE_THRESHOLD = 100;

export class InsufficientShopBalanceError extends Error {
  readonly shopId: number;

  constructor(shopId: number) {
    super("Insufficient shop balance");
    this.name = "InsufficientShopBalanceError";
    this.shopId = shopId;
  }
}

export function toMoneyNumber(
  value: Prisma.Decimal | number | string | null | undefined,
): number {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

export function isLowShopBalance(
  accountBalance: Prisma.Decimal | number | string | null | undefined,
): boolean {
  return toMoneyNumber(accountBalance) < LOW_BALANCE_THRESHOLD;
}

export async function chargeShopOrderFeeInTx(
  tx: Prisma.TransactionClient,
  shopId: number,
): Promise<Prisma.Decimal> {
  const shop = await tx.shop.findUnique({
    where: { id: shopId },
    select: { orderFee: true },
  });

  if (!shop) {
    throw new Error("Shop not found for order fee charge");
  }

  const rawFee = shop.orderFee as unknown;
  const fee =
    rawFee instanceof Prisma.Decimal
      ? rawFee
      : new Prisma.Decimal(rawFee as string | number);

  if (fee.lte(0)) {
    return new Prisma.Decimal(0);
  }

  const charged = await tx.shop.updateMany({
    where: {
      id: shopId,
      accountBalance: { gte: fee },
    },
    data: {
      accountBalance: { decrement: fee },
    },
  });

  if (charged.count !== 1) {
    throw new InsufficientShopBalanceError(shopId);
  }

  return fee;
}

async function resolveAuditActorId(req: Request): Promise<number | null> {
  if (req.user?.id) return req.user.id;
  const systemUser = await prisma.user.findFirst({
    where: { role: { name: "super_admin" }, status: "active" },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  return systemUser?.id ?? null;
}

export async function autoSuspendShopForInsufficientBalance(
  shopId: number,
  req: Request,
): Promise<void> {
  try {
    const suspended = await prisma.shop.updateMany({
      where: { id: shopId, status: "active" },
      data: { status: "inactive" },
    });

    if (suspended.count !== 1) return;

    const actorUserId = await resolveAuditActorId(req);
    if (!actorUserId) {
      console.error(
        "[audit-log] skipped shop.auto_suspend: no actor user available",
      );
      return;
    }

    void logAudit({
      req,
      action: "shop.auto_suspend",
      entityType: "shop",
      entityId: shopId,
      metadata: { reason: "insufficient_balance" },
      targetShopId: shopId,
      userId: actorUserId,
    });
  } catch (error) {
    console.error("autoSuspendShopForInsufficientBalance failed:", error);
  }
}
