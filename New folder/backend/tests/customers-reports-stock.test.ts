import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  product: { findFirst: vi.fn(), update: vi.fn() },
  order: { findMany: vi.fn() },
  orderItem: { findMany: vi.fn() },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

/* ================================================================
   Auth fixtures
   ================================================================ */

interface TestRole {
  id: number;
  name: string;
  displayName: string;
  permissions: Record<string, string[]>;
}

interface TestShop {
  id: number;
  name: string;
  slug: string;
  status: string;
}

interface TestUser {
  id: number;
  email: string;
  name: string;
  status: string;
  shopId: number | null;
  roleId: number;
  role: TestRole;
  shop: TestShop | null;
}

function authCookie(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeShopUser(
  permissions: Record<string, string[]>,
  shopId = 7,
): TestUser {
  return {
    id: 2,
    email: "staff@shop.com",
    name: "Shop Staff",
    status: "active",
    shopId,
    roleId: 3,
    role: {
      id: 3,
      name: "shop_staff",
      displayName: "Shop Staff",
      permissions,
    },
    shop: {
      id: shopId,
      name: `Shop ${shopId}`,
      slug: `shop-${shopId}`,
      status: "active",
    },
  };
}

function makeSuperAdmin(): TestUser {
  return {
    id: 1,
    email: "super@example.com",
    name: "Super Admin",
    status: "active",
    shopId: null,
    roleId: 1,
    role: {
      id: 1,
      name: "super_admin",
      displayName: "Super Admin",
      permissions: { "*": ["*"] },
    },
    shop: null,
  };
}

const fullShopPermissions: Record<string, string[]> = {
  orders: ["read", "update"],
  products: ["read", "update"],
};

/* ================================================================
   Tests
   ================================================================ */

describe("Shop customers & period reports + quick stock update", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  it("rejects Super Admin (shopId null) on customers and reports with 403", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());

    const customers = await request(app)
      .get("/api/shop/customers")
      .set("Cookie", authCookie(1));
    expect(customers.status).toBe(403);
    expect(customers.body.success).toBe(false);

    const summary = await request(app)
      .get("/api/shop/reports/summary")
      .set("Cookie", authCookie(1));
    expect(summary.status).toBe(403);
    expect(summary.body.success).toBe(false);

    expect(prismaMock.order.findMany).not.toHaveBeenCalled();
  });

  it("rejects staff without orders:read or products:update with 403", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser({ orders: ["update"], products: ["read"] }),
    );

    const customers = await request(app)
      .get("/api/shop/customers")
      .set("Cookie", authCookie(2));
    expect(customers.status).toBe(403);

    const summary = await request(app)
      .get("/api/shop/reports/summary")
      .set("Cookie", authCookie(2));
    expect(summary.status).toBe(403);

    const stock = await request(app)
      .patch("/api/shop/products/5/stock")
      .set("Cookie", authCookie(2))
      .send({ stockQuantity: 3 });
    expect(stock.status).toBe(403);

    expect(prismaMock.product.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.product.update).not.toHaveBeenCalled();
  });

  it("updates stock scoped to the shop and sets inStock false at 0", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser(fullShopPermissions),
    );
    prismaMock.product.findFirst.mockResolvedValue({
      id: 5,
      shopId: 7,
      stockQuantity: 4,
    });
    prismaMock.product.update.mockResolvedValue({
      id: 5,
      shopId: 7,
      stockQuantity: 0,
      inStock: false,
    });

    const res = await request(app)
      .patch("/api/shop/products/5/stock")
      .set("Cookie", authCookie(2))
      .send({ stockQuantity: 0 });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ stockQuantity: 0, inStock: false });
    expect(prismaMock.product.findFirst).toHaveBeenCalledWith({
      where: { id: 5, shopId: 7 },
    });
    expect(prismaMock.product.update).toHaveBeenCalledWith({
      where: { id: 5, shopId: 7 },
      data: { stockQuantity: 0, inStock: false },
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "product.stock_update",
          shopId: 7,
          entityType: "product",
          entityId: "5",
          metadata: expect.objectContaining({
            previousStock: 4,
            stockQuantity: 0,
            inStock: false,
          }),
        }),
      }),
    );
  });

  it("sets inStock true when stockQuantity is greater than 0", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser(fullShopPermissions),
    );
    prismaMock.product.findFirst.mockResolvedValue({
      id: 5,
      shopId: 7,
      stockQuantity: 0,
    });
    prismaMock.product.update.mockResolvedValue({
      id: 5,
      shopId: 7,
      stockQuantity: 9,
      inStock: true,
    });

    const res = await request(app)
      .patch("/api/shop/products/5/stock")
      .set("Cookie", authCookie(2))
      .send({ stockQuantity: 9 });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ stockQuantity: 9, inStock: true });
    expect(prismaMock.product.update).toHaveBeenCalledWith({
      where: { id: 5, shopId: 7 },
      data: { stockQuantity: 9, inStock: true },
    });
  });

  it("rejects negative stock with 422", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser(fullShopPermissions),
    );
    prismaMock.product.findFirst.mockResolvedValue({
      id: 5,
      shopId: 7,
      stockQuantity: 4,
    });

    const res = await request(app)
      .patch("/api/shop/products/5/stock")
      .set("Cookie", authCookie(2))
      .send({ stockQuantity: -1 });

    expect(res.status).toBe(422);
    expect(res.body.errors?.stockQuantity).toBeTruthy();
    expect(prismaMock.product.update).not.toHaveBeenCalled();
  });

  it("groups customer orders by phone, excludes cancelled/returned spend, and filters by q", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser(fullShopPermissions),
    );

    const now = Date.now();
    const orders = [
      {
        customerName: "Rahim",
        customerPhone: "01711111111",
        customerAddress: "Dhaka 1",
        deliveryArea: "Inside Dhaka",
        total: 100,
        status: "pending",
        createdAt: new Date(now - 1000),
      },
      {
        customerName: "Rahim Old",
        customerPhone: " 01711111111 ",
        customerAddress: "Old Dhaka",
        deliveryArea: "Inside Dhaka",
        total: 200,
        status: "cancelled",
        createdAt: new Date(now - 2000),
      },
      {
        customerName: "Karim",
        customerPhone: "01822222222",
        customerAddress: "Chattogram",
        deliveryArea: "Outside Dhaka",
        total: 300,
        status: "delivered",
        createdAt: new Date(now - 3000),
      },
      {
        customerName: "Karim",
        customerPhone: "01822222222",
        customerAddress: "Chattogram",
        deliveryArea: "Outside Dhaka",
        total: 50,
        status: "returned",
        createdAt: new Date(now - 4000),
      },
    ];

    prismaMock.order.findMany.mockResolvedValue(orders);

    const res = await request(app)
      .get("/api/shop/customers")
      .set("Cookie", authCookie(2));

    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(2);
    expect(res.body.data.summary).toEqual({
      totalCustomers: 2,
      repeatCustomers: 2,
      totalValidRevenue: 400,
    });

    const byPhone = new Map(
      res.body.data.items.map((item: { phone: string }) => [item.phone, item]),
    );
    const rahim = byPhone.get("01711111111");
    const karim = byPhone.get("01822222222");
    expect(rahim).toMatchObject({
      totalOrders: 2,
      validOrders: 1,
      cancelledOrders: 1,
      totalSpent: 100,
      name: "Rahim",
    });
    expect(karim).toMatchObject({
      totalOrders: 2,
      validOrders: 1,
      returnedOrders: 1,
      totalSpent: 300,
    });

    expect(prismaMock.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 7 },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    );

    // q filter — matches name case-insensitively.
    prismaMock.order.findMany.mockResolvedValue(orders);
    const filtered = await request(app)
      .get("/api/shop/customers?q=KARIM")
      .set("Cookie", authCookie(2));

    expect(filtered.status).toBe(200);
    expect(filtered.body.data.total).toBe(1);
    expect(filtered.body.data.items[0].phone).toBe("01822222222");
    // Summary still spans all shop customers, pre-pagination.
    expect(filtered.body.data.summary.totalCustomers).toBe(2);
  });

  it("returns 404 for customer details when the shop has no orders for that phone", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser(fullShopPermissions),
    );
    prismaMock.order.findMany.mockResolvedValue([]);

    const res = await request(app)
      .get("/api/shop/customers/details?phone=01711111111")
      .set("Cookie", authCookie(2));

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: "Customer not found" });
    expect(prismaMock.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 7, customerPhone: "01711111111" },
      }),
    );
  });

  it("summarizes reports per shop, excluding cancelled/returned from revenue", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser(fullShopPermissions),
    );
    prismaMock.order.findMany.mockResolvedValue([
      {
        total: 100,
        status: "pending",
        paymentMethod: "cod",
        paymentStatus: "unpaid",
      },
      {
        total: 200,
        status: "delivered",
        paymentMethod: "bkash",
        paymentStatus: "paid",
      },
      {
        total: 500,
        status: "cancelled",
        paymentMethod: "cod",
        paymentStatus: "unpaid",
      },
      {
        total: 300,
        status: "returned",
        paymentMethod: "cod",
        paymentStatus: "paid",
      },
    ]);

    const res = await request(app)
      .get("/api/shop/reports/summary?period=30d")
      .set("Cookie", authCookie(2));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      period: "30d",
      totalOrders: 4,
      validOrders: 2,
      validRevenue: 300,
      avgOrderValue: 150,
      deliveredOrders: 1,
      deliveredRevenue: 200,
      statusCounts: {
        pending: 1,
        confirmed: 0,
        shipped: 0,
        delivered: 1,
        returned: 1,
        cancelled: 1,
      },
      paymentBreakdown: {
        codOrders: 3,
        digitalOrders: 1,
        paidRevenue: 200,
        unpaidRevenue: 100,
      },
    });

    expect(prismaMock.order.findMany).toHaveBeenCalledWith({
      where: { shopId: 7, createdAt: { gte: expect.any(Date) } },
      select: {
        total: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
      },
    });
  });

  it("returns a continuous zero-filled Dhaka daily series for sales-trend", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser(fullShopPermissions),
    );

    const now = Date.now();
    prismaMock.order.findMany.mockResolvedValue([
      {
        total: 50,
        status: "pending",
        createdAt: new Date(now),
      },
      {
        total: 70,
        status: "delivered",
        createdAt: new Date(now - 3 * 24 * 60 * 60 * 1000),
      },
      {
        total: 999,
        status: "cancelled",
        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
    ]);

    const res = await request(app)
      .get("/api/shop/reports/sales-trend?period=7d")
      .set("Cookie", authCookie(2));

    expect(res.status).toBe(200);
    const items: {
      date: string;
      label: string;
      totalOrders: number;
      validOrders: number;
      revenue: number;
    }[] = res.body.data.items;

    expect(items).toHaveLength(7);
    for (const item of items) {
      expect(item.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(item.label.length).toBeGreaterThan(0);
    }
    expect(items.reduce((sum, item) => sum + item.totalOrders, 0)).toBe(3);
    expect(items.reduce((sum, item) => sum + item.validOrders, 0)).toBe(2);
    expect(items.reduce((sum, item) => sum + item.revenue, 0)).toBe(120);
    // Zero-filled days are present, not omitted.
    expect(items.filter((item) => item.totalOrders === 0)).toHaveLength(4);

    expect(prismaMock.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 7, createdAt: { gte: expect.any(Date) } },
      }),
    );
  });

  it("aggregates top products per shop, excludes invalid statuses, sorts by revenue", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeShopUser(fullShopPermissions),
    );
    prismaMock.orderItem.findMany.mockResolvedValue([
      {
        productId: 1,
        quantity: 2,
        lineTotal: 200,
        product: {
          id: 1,
          name: "Alpha",
          slug: "alpha",
          images: [],
          stockQuantity: 10,
        },
      },
      {
        productId: 2,
        quantity: 5,
        lineTotal: 150,
        product: {
          id: 2,
          name: "Beta",
          slug: "beta",
          images: [],
          stockQuantity: 3,
        },
      },
      {
        productId: 1,
        quantity: 1,
        lineTotal: 100,
        product: {
          id: 1,
          name: "Alpha",
          slug: "alpha",
          images: [],
          stockQuantity: 10,
        },
      },
    ]);

    const res = await request(app)
      .get("/api/shop/reports/top-products?period=30d&limit=10")
      .set("Cookie", authCookie(2));

    expect(res.status).toBe(200);
    expect(res.body.data.period).toBe("30d");
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.items[0]).toMatchObject({
      productId: 1,
      quantitySold: 3,
      revenue: 300,
    });
    expect(res.body.data.items[1]).toMatchObject({
      productId: 2,
      quantitySold: 5,
      revenue: 150,
    });

    expect(prismaMock.orderItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          order: {
            shopId: 7,
            createdAt: { gte: expect.any(Date) },
            status: { notIn: ["cancelled", "returned"] },
          },
        },
      }),
    );
  });
});
