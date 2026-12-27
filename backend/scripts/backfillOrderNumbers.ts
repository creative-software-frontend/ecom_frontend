/**
 * One-off backfill: convert existing PZ-* (and any non-sequential) order numbers
 * to per-shop sequential numeric format: <shopId><zeros><seq> (min 6 digits).
 *
 * Safe & in-place: preserves order IDs / relations, updates order_number only,
 * and sets shops.last_order_seq to the max assigned seq per shop.
 *
 * Run: cd backend && npx tsx scripts/backfillOrderNumbers.ts
 */
import "dotenv/config";
import { prisma } from "../src/lib/prisma.js";
import { formatShopOrderNumber } from "../src/lib/orderNumber.js";

async function main() {
  const shops = await prisma.shop.findMany({
    select: { id: true, name: true, lastOrderSeq: true },
    orderBy: { id: "asc" },
  });

  let totalUpdated = 0;

  for (const shop of shops) {
    const orders = await prisma.order.findMany({
      where: { shopId: shop.id },
      select: { id: true, orderNumber: true },
      orderBy: { id: "asc" },
    });

    if (orders.length === 0) {
      // Keep counter at least 0.
      if (shop.lastOrderSeq !== 0) {
        await prisma.shop.update({
          where: { id: shop.id },
          data: { lastOrderSeq: 0 },
        });
      }
      console.log(`shop ${shop.id} (${shop.name}): 0 orders`);
      continue;
    }

    const planned = orders.map((order, index) => ({
      id: order.id,
      oldNumber: order.orderNumber,
      seq: index + 1,
      newNumber: formatShopOrderNumber(shop.id, index + 1),
    }));
    const maxSeq = planned[planned.length - 1]!.seq;

    await prisma.$transaction(async (tx) => {
      // Phase 1: move to temporary unique values to avoid unique collisions
      // when swapping/reassigning numbers.
      for (const item of planned) {
        if (item.oldNumber === item.newNumber) continue;
        await tx.order.update({
          where: { id: item.id },
          data: { orderNumber: `__mig_${shop.id}_${item.id}__` },
        });
      }

      // Phase 2: assign final sequential numbers.
      for (const item of planned) {
        if (item.oldNumber === item.newNumber) continue;
        await tx.order.update({
          where: { id: item.id },
          data: { orderNumber: item.newNumber },
        });
        totalUpdated += 1;
      }

      await tx.shop.update({
        where: { id: shop.id },
        data: { lastOrderSeq: maxSeq },
      });
    });

    const changed = planned.filter((p) => p.oldNumber !== p.newNumber).length;
    console.log(
      `shop ${shop.id} (${shop.name}): ${orders.length} orders, ${changed} updated, last_order_seq=${maxSeq}, range=${planned[0]!.newNumber}-${planned[planned.length - 1]!.newNumber}`,
    );
  }

  console.log(`Done. Total orders updated: ${totalUpdated}`);
}

main()
  .catch((error) => {
    console.error("Backfill failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
