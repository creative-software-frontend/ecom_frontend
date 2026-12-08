import { describe, expect, it, vi } from "vitest";
import {
  formatShopOrderNumber,
  generateShopOrderNumber,
} from "../src/lib/orderNumber.js";

describe("formatShopOrderNumber", () => {
  it("formats the required examples", () => {
    expect(formatShopOrderNumber(1, 1)).toBe("100001");
    expect(formatShopOrderNumber(1, 12)).toBe("100012");
    expect(formatShopOrderNumber(2, 1)).toBe("200001");
    expect(formatShopOrderNumber(12, 1)).toBe("120001");
  });

  it("keeps minimum 6 digits and grows past 6 when needed", () => {
    expect(formatShopOrderNumber(1, 9999)).toBe("109999");
    expect(formatShopOrderNumber(1, 10000)).toBe("1010000");
    expect(formatShopOrderNumber(123, 456)).toBe("1230456");
    expect(formatShopOrderNumber(1234, 56)).toBe("1234056");
  });

  it("rejects invalid ids/sequences", () => {
    expect(() => formatShopOrderNumber(0, 1)).toThrow();
    expect(() => formatShopOrderNumber(1, 0)).toThrow();
    expect(() => formatShopOrderNumber(1.2, 1)).toThrow();
  });
});

describe("generateShopOrderNumber", () => {
  it("atomically increments lastOrderSeq and returns formatted number", async () => {
    const tx = {
      shop: {
        update: vi.fn().mockResolvedValue({ lastOrderSeq: 7 }),
      },
      order: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };

    const result = await generateShopOrderNumber(
      tx as unknown as Parameters<typeof generateShopOrderNumber>[0],
      1,
    );

    expect(result).toBe("100007");
    expect(tx.shop.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { lastOrderSeq: { increment: 1 } },
      select: { lastOrderSeq: true },
    });
    expect(tx.order.findUnique).toHaveBeenCalledWith({
      where: { orderNumber: "100007" },
      select: { id: true },
    });
  });

  it("skips collisions by incrementing counter and retrying", async () => {
    const tx = {
      shop: {
        update: vi
          .fn()
          .mockResolvedValueOnce({ lastOrderSeq: 1 })
          .mockResolvedValueOnce({ lastOrderSeq: 2 }),
      },
      order: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ id: 99 }) // collision on 100001
          .mockResolvedValueOnce(null), // free on 100002
      },
    };

    const result = await generateShopOrderNumber(
      tx as unknown as Parameters<typeof generateShopOrderNumber>[0],
      1,
    );

    expect(result).toBe("100002");
    expect(tx.shop.update).toHaveBeenCalledTimes(2);
    expect(tx.order.findUnique).toHaveBeenNthCalledWith(1, {
      where: { orderNumber: "100001" },
      select: { id: true },
    });
    expect(tx.order.findUnique).toHaveBeenNthCalledWith(2, {
      where: { orderNumber: "100002" },
      select: { id: true },
    });
  });
});
