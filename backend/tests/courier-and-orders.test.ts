import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const txMock = {
  product: { findMany: vi.fn(), updateMany: vi.fn() },
  productVariant: { updateMany: vi.fn() },
  order: {
    findUnique: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
  },
  orderItem: { findMany: vi.fn() },
  shop: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
};

const prismaMock = {
  user: { findUnique: vi.fn(), findFirst: vi.fn() },
  courierAccount: { findUnique: vi.fn() },
  courierSettings: { findUnique: vi.fn() },
  orderSettings: { findUnique: vi.fn() },
  shop: { updateMany: vi.fn() },
  order: { findFirst: vi.fn() },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { encryptSecret } = await import("../src/lib/crypto.js");

function shopAdminCookie() {
  const token = jwt.sign({ id: 1 }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const activeShopAdmin = {
  id: 1,
  email: "owner@shop.com",
  name: "Shop Owner",
  status: "active",
  shopId: 7,
  roleId: 3,
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: {
      orders: ["read", "create", "update"],
      courier: ["read", "update"],
    },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

describe("Courier dispatch, manual shop orders & status invariants", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(activeShopAdmin);
    prismaMock.orderSettings.findUnique.mockResolvedValue(null);
    prismaMock.courierSettings.findUnique.mockResolvedValue({
      insideDhakaFee: 60,
      subDhakaFee: 100,
      outsideDhakaFee: 130,
    });
    txMock.order.findUnique.mockResolvedValue(null);
    txMock.shop.findUnique.mockResolvedValue({ orderFee: "2.00" });
    txMock.shop.updateMany.mockResolvedValue({ count: 1 });
    txMock.shop.update.mockResolvedValue({ lastOrderSeq: 1 });
    prismaMock.$transaction.mockImplementation((arg: unknown) =>
      Array.isArray(arg)
        ? Promise.all(arg)
        : typeof arg === "function"
          ? Promise.resolve().then(() =>
              (arg as (tx: typeof txMock) => unknown)(txMock),
            )
          : Promise.resolve(arg),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects bulk dispatch for RedX with 422", async () => {
    const res = await request(app)
      .post("/api/shop/orders/bulk-dispatch")
      .set("Cookie", shopAdminCookie())
      .send({ orderIds: [1, 2], courierSlug: "redx" });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  it("requires confirmFirst when dispatching a pending order (422)", async () => {
    prismaMock.order.findFirst.mockResolvedValue({
      id: 55,
      shopId: 7,
      status: "pending",
      orderNumber: "PZ-100055",
      items: [],
      shipments: [],
    });

    const res = await request(app)
      .post("/api/shop/orders/55/dispatch")
      .set("Cookie", shopAdminCookie())
      .send({ courierSlug: "steadfast", confirmFirst: false });

    expect(res.status).toBe(422);
    expect(res.body.errors?.confirmFirst).toBeTruthy();
  });

  it("parses RedX /areas payloads larger than 64KB without truncating to []", async () => {
    prismaMock.courierAccount.findUnique.mockResolvedValue({
      id: 1,
      shopId: 7,
      slug: "redx",
      enabled: true,
      isSandbox: false,
      storeId: "1234",
      accessToken: encryptSecret("test-redx-token"),
    });

    // > 80KB JSON response (previously broken by 64KB slice)
    const manyAreas = Array.from({ length: 800 }, (_, i) => ({
      id: i + 1,
      name: `Sample Delivery Area Number ${i + 1} Dhaka`,
      district_name: "Dhaka",
    }));
    const bigJson = JSON.stringify({ areas: manyAreas });
    expect(bigJson.length).toBeGreaterThan(64_000);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(bigJson, { status: 200 })),
    );

    const res = await request(app)
      .get("/api/shop/courier/locations/redx/areas")
      .set("Cookie", shopAdminCookie());

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(800);
  });

  it("returns 422 instead of silent [] when courier returns invalid JSON", async () => {
    prismaMock.courierAccount.findUnique.mockResolvedValue({
      id: 1,
      shopId: 7,
      slug: "redx",
      enabled: true,
      isSandbox: false,
      storeId: "1234",
      accessToken: encryptSecret("test-redx-token"),
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{broken-json", { status: 200 })),
    );

    const res = await request(app)
      .get("/api/shop/courier/locations/redx/areas")
      .set("Cookie", shopAdminCookie());

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  it("rolls back the transaction when a second item fails stock on manual order create", async () => {
    txMock.product.findMany.mockResolvedValue([
      { id: 101, name: "Item A", currentPrice: 500, stockQuantity: 10 },
      { id: 102, name: "Item B", currentPrice: 300, stockQuantity: 1 },
    ]);
    txMock.product.updateMany.mockImplementation(
      async (args: { where: { id: number } }) => ({
        count: args.where.id === 102 ? 0 : 1,
      }),
    );

    let txRejected = false;
    prismaMock.$transaction.mockImplementationOnce(async (cb: unknown) => {
      try {
        return await (cb as (tx: typeof txMock) => Promise<unknown>)(txMock);
      } catch (err) {
        txRejected = true;
        throw err;
      }
    });

    const res = await request(app)
      .post("/api/shop/orders")
      .set("Cookie", shopAdminCookie())
      .send({
        customerName: "Rahim",
        customerPhone: "01712345678",
        customerAddress: "Dhaka 1212",
        shippingZoneId: "inside-dhaka",
        items: [
          { productId: 101, quantity: 2 },
          { productId: 102, quantity: 5 },
        ],
      });

    expect(res.status).toBe(422);
    expect(res.body.errors?.items).toMatch(/Insufficient stock/i);
    expect(txRejected).toBe(true);
    expect(txMock.order.create).not.toHaveBeenCalled();
  });

  it("rejects assignedToId belonging to another shop or inactive user (422)", async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/shop/orders")
      .set("Cookie", shopAdminCookie())
      .send({
        customerName: "Rahim",
        customerPhone: "01712345678",
        customerAddress: "Dhaka 1212",
        shippingZoneId: "inside-dhaka",
        assignedToId: 999,
        items: [{ productId: 101, quantity: 1 }],
      });

    expect(res.status).toBe(422);
    expect(res.body.errors?.assignedToId).toBeTruthy();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("restores stock atomically on cancel and locks paymentStatus afterwards", async () => {
    const detailRow = (status: string, paymentStatus = "unpaid") => ({
      id: 55,
      orderNumber: "700055",
      customerName: "Rahim",
      customerPhone: "01712345678",
      customerAddress: "Dhaka",
      notes: null,
      deliveryArea: "Inside Dhaka",
      deliveryCharge: 60,
      subtotal: 500,
      discount: 0,
      advance: 0,
      total: 560,
      source: "whatsapp",
      externalOrderId: null,
      externalRemark: null,
      courier: null,
      courierNote: null,
      assignedToId: 1,
      assignedTo: { id: 1, name: "Shop Owner" },
      paymentMethod: "cod",
      paymentStatus,
      status,
      shopId: 7,
      shop: { id: 7, name: "Shop 7", slug: "shop-7" },
      createdAt: new Date("2026-12-02T09:00:00.000Z"),
      shipments: [],
      items: [
        {
          id: 1,
          productId: 101,
          quantity: 2,
          unitPrice: 250,
          lineTotal: 500,
          product: { name: "Item A", slug: "item-a", images: [] },
        },
      ],
    });

    prismaMock.order.findFirst
      .mockResolvedValueOnce({
        id: 55,
        status: "pending",
        paymentStatus: "unpaid",
        shopId: 7,
      })
      .mockResolvedValueOnce(detailRow("cancelled", "unpaid"));
    txMock.order.updateMany.mockResolvedValue({ count: 1 });
    txMock.orderItem.findMany.mockResolvedValue([
      { productId: 101, quantity: 2, variantId: null },
    ]);
    txMock.product.updateMany.mockResolvedValue({ count: 1 });
    txMock.productVariant.updateMany.mockResolvedValue({ count: 1 });

    const cancelRes = await request(app)
      .patch("/api/shop/orders/55/status")
      .set("Cookie", shopAdminCookie())
      .send({ orderStatus: "cancelled" });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe("cancelled");
    expect(txMock.product.updateMany).toHaveBeenCalledWith({
      where: { id: 101, shopId: 7 },
      data: { stockQuantity: { increment: 2 }, inStock: true },
    });

    // Cancelled orders lock paymentStatus
    prismaMock.order.findFirst.mockResolvedValueOnce({
      id: 55,
      status: "cancelled",
      paymentStatus: "unpaid",
      shopId: 7,
    });
    const payRes = await request(app)
      .patch("/api/shop/orders/55/status")
      .set("Cookie", shopAdminCookie())
      .send({ paymentStatus: "paid" });

    expect(payRes.status).toBe(422);
    expect(payRes.body.errors?.paymentStatus).toMatch(/cancelled/i);
  });

  it("restores productVariant.stock on cancel when orderItem.variantId is set", async () => {
    prismaMock.order.findFirst
      .mockResolvedValueOnce({
        id: 57,
        status: "pending",
        paymentStatus: "unpaid",
        shopId: 7,
      })
      .mockResolvedValueOnce({
        id: 57,
        orderNumber: "700057",
        customerName: "Rahim",
        customerPhone: "01712345678",
        customerAddress: "Dhaka",
        notes: null,
        deliveryArea: "Inside Dhaka",
        deliveryCharge: 60,
        subtotal: 500,
        discount: 0,
        advance: 0,
        total: 560,
        source: "wordpress",
        externalOrderId: null,
        externalRemark: null,
        courier: null,
        courierNote: null,
        assignedToId: null,
        assignedTo: null,
        paymentMethod: "cod",
        paymentStatus: "unpaid",
        status: "cancelled",
        shopId: 7,
        shop: { id: 7, name: "Shop 7", slug: "shop-7" },
        createdAt: new Date("2026-12-02T09:00:00.000Z"),
        shipments: [],
        items: [
          {
            id: 1,
            productId: 101,
            quantity: 2,
            unitPrice: 250,
            lineTotal: 500,
            product: { name: "Item A", slug: "item-a", images: [] },
          },
        ],
      });
    txMock.order.updateMany.mockResolvedValue({ count: 1 });
    txMock.orderItem.findMany.mockResolvedValue([
      { productId: 101, quantity: 2, variantId: 44 },
      { productId: 102, quantity: 1, variantId: null },
    ]);
    txMock.product.updateMany.mockResolvedValue({ count: 1 });
    txMock.productVariant.updateMany.mockResolvedValue({ count: 1 });

    const cancelRes = await request(app)
      .patch("/api/shop/orders/57/status")
      .set("Cookie", shopAdminCookie())
      .send({ orderStatus: "cancelled" });

    expect(cancelRes.status).toBe(200);
    expect(txMock.orderItem.findMany).toHaveBeenCalledWith({
      where: { orderId: 57 },
      select: { productId: true, quantity: true, variantId: true },
    });
    expect(txMock.productVariant.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.productVariant.updateMany).toHaveBeenCalledWith({
      where: { id: 44, productId: 101 },
      data: { stock: { increment: 2 } },
    });
    expect(txMock.product.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.product.updateMany).toHaveBeenCalledWith({
      where: { id: 102, shopId: 7 },
      data: { stockQuantity: { increment: 1 }, inStock: true },
    });
  });

  it("allows paymentStatus toggle on returned orders (unlike cancelled)", async () => {
    prismaMock.order.findFirst
      .mockResolvedValueOnce({
        id: 56,
        status: "returned",
        paymentStatus: "unpaid",
        shopId: 7,
      })
      .mockResolvedValueOnce({
        id: 56,
        orderNumber: "700056",
        customerName: "Karim",
        customerPhone: "01812345678",
        customerAddress: "Dhaka",
        notes: null,
        deliveryArea: "Inside Dhaka",
        deliveryCharge: 60,
        subtotal: 500,
        discount: 0,
        advance: 0,
        total: 560,
        source: "whatsapp",
        externalOrderId: null,
        externalRemark: null,
        courier: null,
        courierNote: null,
        assignedToId: 1,
        assignedTo: { id: 1, name: "Shop Owner" },
        paymentMethod: "cod",
        paymentStatus: "paid",
        status: "returned",
        shopId: 7,
        shop: { id: 7, name: "Shop 7", slug: "shop-7" },
        createdAt: new Date("2026-12-02T09:00:00.000Z"),
        shipments: [],
        items: [],
      });
    txMock.order.updateMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .patch("/api/shop/orders/56/status")
      .set("Cookie", shopAdminCookie())
      .send({ paymentStatus: "paid" });

    expect(res.status).toBe(200);
    expect(res.body.data.paymentStatus).toBe("paid");
    expect(txMock.product.updateMany).not.toHaveBeenCalled();
  });

  it("forbids DELETE on shop orders (no route exposed)", async () => {
    const res = await request(app)
      .delete("/api/shop/orders/55")
      .set("Cookie", shopAdminCookie());

    expect(res.status).toBe(404);
  });
});
