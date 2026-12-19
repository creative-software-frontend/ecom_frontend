import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  order: { count: vi.fn() },
  product: { count: vi.fn() },
  user: { count: vi.fn() },
  shop: { count: vi.fn(), groupBy: vi.fn(), findMany: vi.fn() },
  role: { count: vi.fn(), findMany: vi.fn() },
  demoRequest: { count: vi.fn() },
  auditLog: { findMany: vi.fn() },
};

const hasPermissionMock = vi.fn();
const getSuperAnalyticsMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/permissions.js", () => ({ hasPermission: hasPermissionMock }));
vi.mock("../src/lib/superAnalytics.js", () => ({ getSuperAnalytics: getSuperAnalyticsMock }));

const { getSidebarStats } = await import("../src/controllers/adminSidebarStats.controller.js");
const { getSuperAdminSidebarStats } = await import(
  "../src/controllers/adminSuperSidebarStats.controller.js"
);
const { getSuperAdminDashboard } = await import(
  "../src/controllers/adminSuperDashboard.controller.js"
);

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

describe("admin sidebar/super stats controllers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getSidebarStats returns 403 for shopId null", async () => {
    const { res, mock } = makeRes();
    await getSidebarStats({ user: { shopId: null } } as unknown as Request, res);
    expect(mock.status).toHaveBeenCalledWith(403);
  });

  it("getSidebarStats returns products 0 without querying products when missing products:read", async () => {
    hasPermissionMock.mockImplementation((_perms: unknown, resource: string) => resource === "orders");
    prismaMock.order.count.mockResolvedValueOnce(5);

    const { res, mock } = makeRes();
    await getSidebarStats(
      { user: { shopId: 9 }, permissions: { orders: ["read"] } } as unknown as Request,
      res,
    );

    expect(prismaMock.order.count).toHaveBeenCalledWith({ where: { shopId: 9, status: "pending" } });
    expect(prismaMock.product.count).not.toHaveBeenCalled();
    expect(mock.json).toHaveBeenCalledWith({
      success: true,
      data: { pendingOrders: 5, totalProducts: 0 },
    });
  });

  it("getSuperAdminSidebarStats returns exact 4 counts", async () => {
    prismaMock.user.count.mockResolvedValueOnce(11);
    prismaMock.shop.count.mockResolvedValueOnce(22);
    prismaMock.role.count.mockResolvedValueOnce(3);
    prismaMock.demoRequest.count.mockResolvedValueOnce(4);

    const { res, mock } = makeRes();
    await getSuperAdminSidebarStats({} as Request, res);

    expect(mock.json).toHaveBeenCalledWith({
      success: true,
      data: { totalUsers: 11, totalShops: 22, totalRoles: 3, newDemoRequests: 4 },
    });
  });

  it("getSuperAdminDashboard returns mapped payload", async () => {
    const now = new Date("2026-04-20T00:00:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);

    prismaMock.shop.count
      .mockResolvedValueOnce(10) // totalShops
      .mockResolvedValueOnce(7); // activeShops
    prismaMock.user.count
      .mockResolvedValueOnce(30) // totalUsers
      .mockResolvedValueOnce(25); // activeUsers
    prismaMock.shop.groupBy.mockResolvedValueOnce([
      { status: "active", _count: { _all: 7 } },
      { status: "trial", _count: { _all: 3 } },
    ]);
    (prismaMock.user as unknown as { groupBy: ReturnType<typeof vi.fn> }).groupBy = vi.fn().mockResolvedValueOnce([
      { roleId: 1, _count: { _all: 2 } },
      { roleId: 2, _count: { _all: 8 } },
    ]);
    prismaMock.auditLog.findMany.mockResolvedValueOnce([
      {
        id: 99,
        action: "user.create",
        entityType: "user",
        entityId: 5,
        createdAt: now,
        user: { id: 1, name: "Admin", email: "a@b.com" },
        shop: { id: 2, name: "Shop", slug: "shop" },
      },
    ]);
    prismaMock.shop.findMany.mockResolvedValueOnce([
      { id: 3, name: "Trial Shop", slug: "trial", trialEndsAt: now },
    ]);
    prismaMock.role.findMany.mockResolvedValueOnce([
      { id: 1, name: "super_admin", displayName: "Super Admin" },
      { id: 2, name: "salesman", displayName: "Salesman" },
    ]);
    getSuperAnalyticsMock.mockResolvedValueOnce({
      commerce: { gmv: 1000 },
      shopSummary: { total: 10 },
    });

    const { res, mock } = makeRes();
    await getSuperAdminDashboard({} as Request, res);

    const body = mock.json.mock.calls[0][0];
    expect(body.success).toBe(true);
    expect(body.data.metrics).toEqual({
      totalShops: 10,
      activeShops: 7,
      totalUsers: 30,
      activeUsers: 25,
    });
    expect(body.data.shopsByStatus).toEqual([
      { status: "active", count: 7 },
      { status: "trial", count: 3 },
    ]);
    expect(body.data.usersByRole).toEqual([
      { roleId: 2, roleName: "salesman", roleDisplayName: "Salesman", count: 8 },
      { roleId: 1, roleName: "super_admin", roleDisplayName: "Super Admin", count: 2 },
    ]);
    expect(body.data.trialExpiringSoon).toHaveLength(1);
    expect(body.data.recentAudits[0].action).toBe("user.create");
    expect(body.data.commerce).toEqual({ gmv: 1000 });
    expect(body.data.shopSummary).toEqual({ total: 10 });

    vi.useRealTimers();
  });
});
