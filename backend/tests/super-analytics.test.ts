import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  order: {
    count: vi.fn(),
    groupBy: vi.fn(),
    aggregate: vi.fn(),
  },
  product: {
    count: vi.fn(),
  },
  shop: {
    findMany: vi.fn(),
  },
  orderItem: {
    findMany: vi.fn(),
  },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { buildCategories, getSuperAnalytics } = await import(
  "../src/lib/superAnalytics.js"
);

function makeEmptyAnalyticsPrisma() {
  prismaMock.order.count.mockResolvedValueOnce(0);
  prismaMock.order.groupBy
    .mockResolvedValueOnce([]) // status groups
    .mockResolvedValueOnce([]); // todayByShop
  prismaMock.order.aggregate
    .mockResolvedValueOnce({ _sum: { total: 0 } }) // orderTotals
    .mockResolvedValueOnce({ _sum: { total: 0, advance: 0 } }); // unpaidTotals
  prismaMock.product.count
    .mockResolvedValueOnce(0)
    .mockResolvedValueOnce(0)
    .mockResolvedValueOnce(0)
    .mockResolvedValueOnce(0)
    .mockResolvedValueOnce(0);
  prismaMock.shop.findMany.mockResolvedValueOnce([]);
  prismaMock.orderItem.findMany.mockResolvedValueOnce([]);
}

describe("superAnalytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("computes unpaidAmount from non-paid orders minus advance (clamped to 0)", async () => {
    prismaMock.order.count.mockResolvedValueOnce(10);
    prismaMock.order.groupBy
      .mockResolvedValueOnce([]) // status groups
      .mockResolvedValueOnce([]); // todayByShop
    prismaMock.order.aggregate
      .mockResolvedValueOnce({ _sum: { total: 5000 } }) // orderTotals
      .mockResolvedValueOnce({ _sum: { total: 1200, advance: 300 } }); // unpaidTotals
    prismaMock.product.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0);
    prismaMock.shop.findMany.mockResolvedValueOnce([]);
    prismaMock.orderItem.findMany.mockResolvedValueOnce([]);

    const result = await getSuperAnalytics();

    const unpaidCall = prismaMock.order.aggregate.mock.calls[1][0];
    expect(unpaidCall.where).toMatchObject({
      status: { notIn: ["cancelled", "returned"] },
      paymentStatus: { not: "paid" },
    });
    expect(unpaidCall._sum).toEqual({ total: true, advance: true });
    expect(result.commerce.orderPipeline.unpaidAmount).toBe(900);

    // clamp case
    vi.clearAllMocks();
    makeEmptyAnalyticsPrisma();
    // override just the unpaid aggregate result for this run
    prismaMock.order.aggregate.mockReset();
    prismaMock.order.aggregate
      .mockResolvedValueOnce({ _sum: { total: 5000 } })
      .mockResolvedValueOnce({ _sum: { total: 100, advance: 250 } });
    const clamped = await getSuperAnalytics();
    expect(clamped.commerce.orderPipeline.unpaidAmount).toBe(0);
  });

  it("buildCategories with 6+ categories puts remaining share into Others and sums to 100", () => {
    const units = new Map<string, number>([
      ["A", 10],
      ["B", 10],
      ["C", 10],
      ["D", 10],
      ["E", 10],
      ["F", 10],
    ]);

    const result = buildCategories(units);

    expect(result).toHaveLength(5);
    expect(result.map((r) => r.name)).toEqual(["A", "B", "C", "D", "Others"]);
    expect(result.find((r) => r.name === "E")).toBeUndefined();
    expect(result.find((r) => r.name === "F")).toBeUndefined();
    // 6x10 units: top 4 are 16.67% each (rounded 17), Others is remaining 20 units => 32% after rounding adjustment.
    expect(result.find((r) => r.name === "Others")?.share).toBe(32);
    expect(result.reduce((sum, r) => sum + r.share, 0)).toBe(100);
  });

  it("buildCategories with <=5 categories returns real categories only and sums to 100", () => {
    const units = new Map<string, number>([
      ["Phones", 3],
      ["Laptops", 2],
      ["Audio", 1],
    ]);

    const result = buildCategories(units);

    expect(result.map((r) => r.name)).toEqual(["Phones", "Laptops", "Audio"]);
    expect(result.some((r) => r.name === "Others")).toBe(false);
    expect(result.reduce((sum, r) => sum + r.share, 0)).toBe(100);
  });

  it("excludes cancelled and returned orders from analytics order queries", async () => {
    makeEmptyAnalyticsPrisma();
    await getSuperAnalytics();

    const totalsCall = prismaMock.order.aggregate.mock.calls[0][0];
    expect(totalsCall.where).toEqual({ status: { notIn: ["cancelled", "returned"] } });

    const unpaidCall = prismaMock.order.aggregate.mock.calls[1][0];
    expect(unpaidCall.where.status).toEqual({ notIn: ["cancelled", "returned"] });

    const todayByShopCall = prismaMock.order.groupBy.mock.calls[1][0];
    expect(todayByShopCall.where.status).toEqual({ notIn: ["cancelled", "returned"] });

    const orderItemsCall = prismaMock.orderItem.findMany.mock.calls[0][0];
    expect(orderItemsCall.where).toEqual({
      order: { status: { notIn: ["cancelled", "returned"] } },
    });
  });
});
