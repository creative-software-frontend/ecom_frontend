import type { Request, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  order: {
    findMany: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
    aggregate: vi.fn(),
  },
  product: {
    findMany: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
  },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { getDashboard } = await import("../src/controllers/adminDashboard.controller.js");

interface MockResponse {
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
}

function makeRes(): { res: Response; mock: MockResponse } {
  const mock: MockResponse = {
    status: vi.fn().mockImplementation(function (this: MockResponse) {
      return this;
    }),
    json: vi.fn().mockImplementation(function (this: MockResponse) {
      return this;
    }),
  };
  return { res: mock as unknown as Response, mock };
}

function makeReq(user: { shopId: number | null } | null = { shopId: 7 }): Request {
  return { user } as unknown as Request;
}

describe("adminDashboard.controller getDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects super admin (shopId null) with 403", async () => {
    const { res, mock } = makeRes();
    await getDashboard(makeReq({ shopId: null }), res);
    expect(mock.status).toHaveBeenCalledWith(403);
    expect(mock.json.mock.calls[0][0].message).toMatch(/Shop-scoped endpoint/);
  });

  it("computes Dhaka day/month boundaries and weekly chart buckets", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-19T20:00:00.000Z")); // 2026-04-20 02:00:00 Asia/Dhaka

    prismaMock.order.findMany
      .mockResolvedValueOnce([{ paymentMethod: "cod" }, { paymentMethod: "bkash" }]) // todayOrders
      .mockResolvedValueOnce([]) // pendingList
      .mockResolvedValueOnce([
        { createdAt: new Date("2026-04-19T19:00:00.000Z"), total: 500 }, // Dhaka 2026-04-20 01:00 => active day
        { createdAt: new Date("2026-04-19T17:59:59.000Z"), total: 200 }, // Dhaka 2026-04-19 23:59:59 => previous day
      ]) // recentOrders
      .mockResolvedValueOnce([]); // shippedOrders
    prismaMock.order.count
      .mockResolvedValueOnce(3) // yesterdayCount
      .mockResolvedValueOnce(2); // pendingCount
    prismaMock.order.findFirst.mockResolvedValueOnce(null); // oldestPending
    prismaMock.order.aggregate.mockResolvedValueOnce({ _sum: { total: 0 }, _count: { _all: 0 } });
    prismaMock.product.count.mockResolvedValueOnce(0);
    prismaMock.product.findFirst.mockResolvedValueOnce(null);

    const { res, mock } = makeRes();
    await getDashboard(makeReq({ shopId: 7 }), res);

    const todayOrdersCall = prismaMock.order.findMany.mock.calls[0][0];
    expect(todayOrdersCall.where.createdAt.gte.toISOString()).toBe("2026-04-19T18:00:00.000Z"); // Dhaka midnight 2026-04-20

    const deliveredAggCall = prismaMock.order.aggregate.mock.calls[0][0];
    expect(deliveredAggCall.where.createdAt.gte.toISOString()).toBe("2026-03-31T18:00:00.000Z"); // Dhaka month start 2026-04-01

    const recentOrdersCall = prismaMock.order.findMany.mock.calls[2][0];
    expect(recentOrdersCall.where.createdAt.gte.toISOString()).toBe("2026-04-13T18:00:00.000Z"); // 6 days before Dhaka today start

    const body = mock.json.mock.calls[0][0];
    expect(body.success).toBe(true);
    const days = body.data.weeklyChart.days;
    expect(days).toHaveLength(7);
    const active = days.find((d: { active: boolean }) => d.active);
    expect(active.day).toBe("Mon"); // 2026-04-20 is Monday
    // the 2026-04-19T19:00:00Z order belongs to Dhaka 2026-04-20 (active)
    expect(active.count).toBe(1);
    // the 17:59:59Z order belongs to Dhaka 2026-04-19 (Sun)
    const sun = days.find((d: { day: string; active: boolean }) => d.day === "Sun" && !d.active);
    expect(sun.count).toBe(1);
  });

  it("deducts advance from totalCod, clamps negative to 0, excludes paid orders", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-19T12:00:00.000Z"));

    prismaMock.order.findMany
      .mockResolvedValueOnce([]) // todayOrders
      .mockResolvedValueOnce([]) // pendingList
      .mockResolvedValueOnce([]) // recentOrders
      .mockResolvedValueOnce([
        { deliveryArea: "inside_dhaka", total: 1000, advance: 200, paymentStatus: "unpaid" }, // 800
        { deliveryArea: "outside_dhaka", total: 500, advance: 700, paymentStatus: "partial" }, // clamp to 0
        { deliveryArea: "inside_dhaka", total: 900, advance: 0, paymentStatus: "paid" }, // excluded
        { deliveryArea: "inside_dhaka", total: 300, advance: null, paymentStatus: "unpaid" }, // 300
      ]); // shippedOrders
    prismaMock.order.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    prismaMock.order.findFirst.mockResolvedValueOnce(null);
    prismaMock.order.aggregate.mockResolvedValueOnce({ _sum: { total: 0 }, _count: { _all: 0 } });
    prismaMock.product.count.mockResolvedValueOnce(0);
    prismaMock.product.findFirst.mockResolvedValueOnce(null);

    const { res, mock } = makeRes();
    await getDashboard(makeReq({ shopId: 7 }), res);
    const body = mock.json.mock.calls[0][0];
    expect(body.data.courierSummary.totalCod).toBe(1100); // 800 + 0 + 300
    expect(body.data.courierSummary.insideDhaka).toBe(3);
    expect(body.data.courierSummary.outsideDhaka).toBe(1);
  });

  it("counts only cod/bkash as specified and does not lump nagad/card into bkash", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-19T12:00:00.000Z"));

    prismaMock.order.findMany
      .mockResolvedValueOnce([
        { paymentMethod: "cod" },
        { paymentMethod: "COD" },
        { paymentMethod: "bkash" },
        { paymentMethod: "bkash_merchant" },
        { paymentMethod: "nagad" },
        { paymentMethod: "card" },
        { paymentMethod: "rocket" },
      ]) // todayOrders
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.order.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    prismaMock.order.findFirst.mockResolvedValueOnce(null);
    prismaMock.order.aggregate.mockResolvedValueOnce({ _sum: { total: 0 }, _count: { _all: 0 } });
    prismaMock.product.count.mockResolvedValueOnce(0);
    prismaMock.product.findFirst.mockResolvedValueOnce(null);

    const { res, mock } = makeRes();
    await getDashboard(makeReq({ shopId: 7 }), res);
    const body = mock.json.mock.calls[0][0];
    expect(body.data.metrics.newOrdersToday.cod).toBe(2);
    expect(body.data.metrics.newOrdersToday.bkash).toBe(2);
    expect(body.data.metrics.newOrdersToday.count).toBe(7);
  });

  it("uses product.count + findFirst for low stock (exact count) and keeps threshold behavior", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-19T12:00:00.000Z"));

    prismaMock.order.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.order.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    prismaMock.order.findFirst.mockResolvedValueOnce(null);
    prismaMock.order.aggregate.mockResolvedValueOnce({ _sum: { total: 0 }, _count: { _all: 0 } });
    prismaMock.product.count.mockResolvedValueOnce(12);
    prismaMock.product.findFirst.mockResolvedValueOnce({ name: "Tea", stockQuantity: 1 });

    const { res, mock } = makeRes();
    await getDashboard(makeReq({ shopId: 7 }), res);
    const body = mock.json.mock.calls[0][0];
    expect(body.data.metrics.lowStockProducts.count).toBe(12);
    expect(body.data.metrics.lowStockProducts.alertText).toBe("Tea (1 left)");
    expect(prismaMock.product.count).toHaveBeenCalledWith({
      where: { shopId: 7, isActive: true, stockQuantity: { lt: 5 } },
    });
    expect(prismaMock.product.findFirst).toHaveBeenCalledWith({
      where: { shopId: 7, isActive: true, stockQuantity: { lt: 5 } },
      select: { name: true, stockQuantity: true },
      orderBy: { stockQuantity: "asc" },
    });
    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
  });
});
