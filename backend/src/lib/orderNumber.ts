import type { Prisma } from "../../generated/prisma/client.js";

const MAX_ATTEMPTS = 200;

/**
 * Format: <shopId><zeros><seq> with minimum total length 6.
 * Examples: (1,1)->100001, (1,12)->100012, (2,1)->200001, (12,1)->120001, (1,10000)->1010000.
 */
export function formatShopOrderNumber(shopId: number, seq: number): string {
  if (!Number.isInteger(shopId) || shopId < 1) {
    throw new Error("shopId must be a positive integer");
  }
  if (!Number.isInteger(seq) || seq < 1) {
    throw new Error("seq must be a positive integer");
  }

  const shopPart = String(shopId);
  const seqPart = String(seq);
  const zeroCount = Math.max(1, 6 - shopPart.length - seqPart.length);
  return `${shopPart}${"0".repeat(zeroCount)}${seqPart}`;
}

/**
 * Atomically reserves the next per-shop sequence and returns a collision-safe
 * numeric order number. Must be called inside a Prisma transaction.
 */
export async function generateShopOrderNumber(
  tx: Prisma.TransactionClient,
  shopId: number,
): Promise<string> {
  // Ensure the counter row is advanced atomically.
  let { lastOrderSeq } = await tx.shop.update({
    where: { id: shopId },
    data: { lastOrderSeq: { increment: 1 } },
    select: { lastOrderSeq: true },
  });

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const candidate = formatShopOrderNumber(shopId, lastOrderSeq);
    const existing = await tx.order.findUnique({
      where: { orderNumber: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;

    // Extremely rare (e.g. legacy/manual data collision across shops). Advance
    // this shop's counter and try the next formatted number.
    const bumped = await tx.shop.update({
      where: { id: shopId },
      data: { lastOrderSeq: { increment: 1 } },
      select: { lastOrderSeq: true },
    });
    lastOrderSeq = bumped.lastOrderSeq;
  }

  throw new Error("Unable to generate a unique order number");
}
