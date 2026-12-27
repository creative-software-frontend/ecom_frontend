import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

const txMock = {
  order: { updateMany: vi.fn() },
  orderItem: { findMany: vi.fn() },
  product: { updateMany: vi.fn() },
  productVariant: { updateMany: vi.fn() },
};

const prismaMock = {
  order: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn() },
  $transaction: vi.fn(),
};

const auditLogMock = vi.fn();
const dispatchOrderStatusSmsMock = vi.fn();
const createAdminOrderMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/auditLog.js", () => ({ logAudit: auditLogMock }));
vi.mock("../src/lib/orderSms.js", () => ({
  dispatchOrderStatusSms: dispatchOrderStatusSmsMock,
}));
vi.mock("../src/lib/createAdminOrder.js", () => ({
  createAdminOrder: createAdminOrderMock,
}));

const { superUpdateOrderStatus, superCreateOrder } = await import(
  "../src/controllers/adminSuperOrder.controller.js"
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

function makeReq(body: unknown): Request {
  return { body, params: { id: "7" }, user: { id: 1 } } as unknown as Request;
}

const currentOrder = {
  id: 7,
  status: "confirmed",
  paymentStatus: "unpaid",
  shopId: 3,
};

describe("Super admin order guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.order.findUnique.mockResolvedValue(currentOrder);
    txMock.order.updateMany.mockResolvedValue({ count: 1 });
    txMock.orderItem.findMany.mockResolvedValue([
      { productId: 10, quantity: 2, variantId: null },
    ]);
    txMock.product.updateMany.mockResolvedValue({ count: 1 });
    txMock.productVariant.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.$transaction.mockImplementation(
      async (callback: (tx: typeof txMock) => unknown) => callback(txMock),
    );
    prismaMock.shop.findUnique.mockResolvedValue({ id: 3 });
    createAdminOrderMock.mockResolvedValue({
      ok: true,
      order: {
        id: 7,
        orderNumber: "ORD-7",
        total: 500,
        source: "manual",
        shopId: 3,
      },
    });
  });

  it("restores cancelled-order stock only in the order's shop", async () => {
    const { res, mock } = makeRes();

    await superUpdateOrderStatus(
      makeReq({ orderStatus: "cancelled" }),
      res,
    );

    expect(txMock.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: 7,
        status: "confirmed",
        paymentStatus: "unpaid",
      },
      data: { status: "cancelled" },
    });
    expect(txMock.product.updateMany).toHaveBeenCalledWith({
      where: { id: 10, shopId: 3 },
      data: { stockQuantity: { increment: 2 }, inStock: true },
    });
    expect(dispatchOrderStatusSmsMock).not.toHaveBeenCalled();
    expect(txMock.productVariant.updateMany).not.toHaveBeenCalled();
    expect(mock.json).toHaveBeenCalled();
  });

  it("restores productVariant.stock when variantId is set, without touching product.stockQuantity", async () => {
    txMock.orderItem.findMany.mockResolvedValue([
      { productId: 10, quantity: 3, variantId: 44 },
    ]);
    const { res } = makeRes();

    await superUpdateOrderStatus(
      makeReq({ orderStatus: "cancelled" }),
      res,
    );

    expect(txMock.productVariant.updateMany).toHaveBeenCalledWith({
      where: { id: 44, productId: 10 },
      data: { stock: { increment: 3 } },
    });
    expect(txMock.product.updateMany).not.toHaveBeenCalled();
  });

  it("restores both variant and single lines in the same cancelled order", async () => {
    txMock.orderItem.findMany.mockResolvedValue([
      { productId: 10, quantity: 3, variantId: 44 },
      { productId: 11, quantity: 2, variantId: null },
    ]);
    const { res } = makeRes();

    await superUpdateOrderStatus(
      makeReq({ orderStatus: "cancelled" }),
      res,
    );

    expect(txMock.productVariant.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.productVariant.updateMany).toHaveBeenCalledWith({
      where: { id: 44, productId: 10 },
      data: { stock: { increment: 3 } },
    });
    expect(txMock.product.updateMany).toHaveBeenCalledTimes(1);
    expect(txMock.product.updateMany).toHaveBeenCalledWith({
      where: { id: 11, shopId: 3 },
      data: { stockQuantity: { increment: 2 }, inStock: true },
    });
  });

  it("returns 409 without restoring stock when the atomic claim fails", async () => {
    txMock.order.updateMany.mockResolvedValue({ count: 0 });
    const { res, mock } = makeRes();

    await superUpdateOrderStatus(
      makeReq({ orderStatus: "cancelled" }),
      res,
    );

    expect(txMock.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: 7,
        status: "confirmed",
        paymentStatus: "unpaid",
      },
      data: { status: "cancelled" },
    });
    expect(txMock.orderItem.findMany).not.toHaveBeenCalled();
    expect(txMock.product.updateMany).not.toHaveBeenCalled();
    expect(txMock.productVariant.updateMany).not.toHaveBeenCalled();
    expect(mock.status).toHaveBeenCalledWith(409);
    expect(mock.json).toHaveBeenCalledWith({
      success: false,
      message: "Conflict updating order status",
    });
  });

  it("keeps payment status toggleable for returned orders", async () => {
    const { res, mock } = makeRes();

    await superUpdateOrderStatus(
      makeReq({ orderStatus: "shipped", paymentStatus: "paid" }),
      res,
    );

    expect(txMock.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: 7,
        status: "confirmed",
        paymentStatus: "unpaid",
      },
      data: { status: "shipped", paymentStatus: "paid" },
    });
    expect(txMock.product.updateMany).not.toHaveBeenCalled();
    expect(mock.json).toHaveBeenCalled();
  });

  it("keeps deductFee false for super admin manual orders", async () => {
    const { res } = makeRes();
    const req = {
      body: {
        shopId: 3,
        customerName: "Customer",
        customerPhone: "01700000000",
        customerAddress: "Dhaka",
        deliveryArea: "Inside Dhaka",
        shippingZoneId: "inside-dhaka",
        items: [{ productId: 10, quantity: 1 }],
      },
    } as unknown as Request;

    prismaMock.order.findUnique.mockResolvedValue({
      ...currentOrder,
      items: [],
      shipments: [],
      shop: { id: 3, name: "Shop", slug: "shop" },
    });

    await superCreateOrder(req, res);

    expect(createAdminOrderMock).toHaveBeenCalledWith(req, 3, {
      deductFee: false,
    });
  });
});
