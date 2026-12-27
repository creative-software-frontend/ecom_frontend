import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

type ProductRow = {
  id: number;
  name: string;
  shopId: number;
  currentPrice: number;
  stockQuantity: number;
  isFreeShipping: boolean;
  maxOrderQty: number | null;
  isActive: boolean;
  isBlocked: boolean;
  shop: { id: number; status: string };
};

type CouponRow = {
  id: number;
  shopId: number;
  code: string;
  discountType: string;
  discountValue: number;
  used: number;
  usageLimit: number | null;
  maxDiscountValue: number | null;
  minPurchaseValue: number | null;
  expiresAt: Date | null;
  status: string;
};

const txMock = {
  product: { updateMany: vi.fn() },
  coupon: { updateMany: vi.fn() },
  order: { findUnique: vi.fn(), create: vi.fn() },
  shop: { update: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
};

const prismaMock = {
  product: { findMany: vi.fn() },
  courierSettings: { findUnique: vi.fn() },
  orderSettings: { findUnique: vi.fn() },
  order: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  coupon: { findUnique: vi.fn(), updateMany: vi.fn() },
  marketingSettings: { findUnique: vi.fn() },
  auditLog: { create: vi.fn() },
  shop: { updateMany: vi.fn() },
  user: { findFirst: vi.fn() },
  // Prisma rejects when a transaction callback throws (including CheckoutError).
  $transaction: vi.fn((callback: (tx: typeof txMock) => Promise<unknown>) =>
    Promise.resolve().then(() => callback(txMock)),
  ),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { mergeCheckoutItems } = await import("../src/lib/publicCheckout.js");

app.set("trust proxy", true);
let ipCounter = 10;
function nextIp() {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}
function postOrder(body: Record<string, unknown>) {
  return request(app).post("/api/orders").set("X-Forwarded-For", nextIp()).send(body);
}
function postCoupon(body: Record<string, unknown>) {
  return request(app).post("/api/orders/validate-coupon").set("X-Forwarded-For", nextIp()).send(body);
}


const productA: ProductRow = {
  id: 101,
  name: "Product A",
  shopId: 7,
  currentPrice: 500,
  stockQuantity: 10,
  isFreeShipping: false,
  maxOrderQty: null,
  isActive: true,
  isBlocked: false,
  shop: { id: 7, status: "active" },
};

const productB: ProductRow = {
  id: 102,
  name: "Product B",
  shopId: 7,
  currentPrice: 300,
  stockQuantity: 3,
  isFreeShipping: false,
  maxOrderQty: null,
  isActive: true,
  isBlocked: false,
  shop: { id: 7, status: "active" },
};

const courierSettings = {
  enabled: true,
  flatFeeEnabled: true,
  insideDhakaFee: 60,
  subDhakaFee: 100,
  outsideDhakaFee: 130,
  freeDeliveryAbove: 2000,
};

const orderSettings = {
  duplicateBlockEnabled: true,
  duplicateBlockMinutes: 15,
  deliveryInsideDhaka: 70,
  deliveryOutsideDhaka: 120,
  freeDeliveryAbove: 2000,
};

const coupon: CouponRow = {
  id: 5,
  shopId: 7,
  code: "SAVE10",
  discountType: "percentage",
  discountValue: 10,
  used: 0,
  usageLimit: 100,
  maxDiscountValue: 100,
  minPurchaseValue: null,
  expiresAt: new Date(Date.now() + 86_400_000),
  status: "active",
};

function mockProductRows(rows: readonly ProductRow[]): void {
  prismaMock.product.findMany.mockImplementation(
    async (args: { where: { id: { in: number[] } } }) => {
      const requested = new Set(args.where.id.in);
      return rows.filter(
        (row) => requested.has(row.id) && row.isActive && !row.isBlocked,
      );
    },
  );
}

function checkoutBody(overrides: Record<string, unknown> = {}) {
  return {
    customerName: "Rahim Ahmed",
    customerPhone: "01712345678",
    customerAddress: "12 Main Road, Dhaka",
    deliveryArea: "Inside Dhaka",
    items: [{ productId: 101, quantity: 1 }],
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();

  mockProductRows([productA, productB]);
  prismaMock.courierSettings.findUnique.mockResolvedValue(courierSettings);
  prismaMock.orderSettings.findUnique.mockResolvedValue(orderSettings);
  prismaMock.order.findFirst.mockResolvedValue(null);
  prismaMock.coupon.findUnique.mockResolvedValue(null);
  prismaMock.marketingSettings.findUnique.mockResolvedValue(null);

  txMock.product.updateMany.mockResolvedValue({ count: 1 });
  txMock.coupon.updateMany.mockResolvedValue({ count: 1 });
  txMock.order.findUnique.mockResolvedValue(null);
  txMock.shop.findUnique.mockResolvedValue({ orderFee: "2.00" });
  txMock.shop.updateMany.mockResolvedValue({ count: 1 });
  let seq = 0;
  txMock.shop.update.mockImplementation(async () => {
    seq += 1;
    return { lastOrderSeq: seq };
  });
  txMock.order.create.mockImplementation(
    async (args: { data: Record<string, unknown> }) => {
      const data = args.data;
      return {
        id: 91,
        orderNumber: data.orderNumber,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        deliveryArea: data.deliveryArea,
        subtotal: data.subtotal,
        deliveryCharge: data.deliveryCharge,
        discount: data.discount,
        total: data.total,
        status: data.status,
        paymentStatus: data.paymentStatus,
        paymentMethod: data.paymentMethod,
        source: data.source,
        shopId: data.shopId,
      };
    },
  );

  prismaMock.$transaction.mockImplementation((callback) =>
    Promise.resolve().then(() => callback(txMock)),
  );
});

describe("POST /api/orders — public checkout", () => {
  it("422 for a bad BD phone and for an empty items array", async () => {
    const badPhone = await postOrder(checkoutBody({ customerPhone: "12345" }));

    expect(badPhone.status).toBe(422);
    expect(badPhone.body.errors.customerPhone).toMatch(/valid BD mobile/i);

    const emptyItems = await postOrder(checkoutBody({ items: [] }));

    expect(emptyItems.status).toBe(422);
    expect(emptyItems.body.errors.items).toBe("Add at least one product");
  });

  it("400 when items come from more than one shop", async () => {
    prismaMock.product.findMany.mockResolvedValueOnce([
      productA,
      { ...productB, shopId: 8, shop: { id: 8, status: "active" } },
    ]);

    const res = await postOrder(
        checkoutBody({
          items: [
            { productId: 101, quantity: 1 },
            { productId: 102, quantity: 1 },
          ],
        }),
      );

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("All items must be from the same shop.");
  });

  it("422 for an inactive shop and for blocked/unavailable products", async () => {
    prismaMock.product.findMany.mockResolvedValueOnce([
      { ...productA, shop: { id: 7, status: "inactive" } },
    ]);

    const inactiveShop = await postOrder(checkoutBody());

    expect(inactiveShop.status).toBe(422);
    expect(inactiveShop.body.message).toBe(
      "This shop is currently not accepting orders.",
    );

    // Product 102 is blocked, so the DB returns fewer rows than requested.
    prismaMock.product.findMany.mockResolvedValueOnce([productA]);
    const blockedProduct = await postOrder(
        checkoutBody({
          items: [
            { productId: 101, quantity: 1 },
            { productId: 102, quantity: 1 },
          ],
        }),
      );

    expect(blockedProduct.status).toBe(422);
    expect(blockedProduct.body.errors.items).toBe(
      "One or more products are unavailable.",
    );
  });

  it("ignores spoofed prices and computes CourierSettings fees and free delivery", async () => {
    const spoofed = {
      unitPrice: 1,
      deliveryCharge: 1,
      discount: 999,
      total: 1,
      shopId: 999,
      status: "paid",
      advance: 5000,
    };

    const paid = await postOrder(
        checkoutBody({
          ...spoofed,
          items: [{ productId: 101, quantity: 2 }],
        }),
      );

    expect(paid.status).toBe(201);
    expect(paid.body.data.orderNumber).toMatch(/^\d{6,}$/);
    expect(paid.body.data).toMatchObject({
      shopId: 7,
      orderNumber: "700001",
      subtotal: 1000,
      deliveryCharge: 60,
      discount: 0,
      total: 1060,
      status: "pending",
      source: "website",
    });

    const freeDelivery = await postOrder(
        checkoutBody({
          ...spoofed,
          items: [{ productId: 101, quantity: 4 }],
        }),
      );

    expect(freeDelivery.status).toBe(201);
    expect(freeDelivery.body.data).toMatchObject({
      orderNumber: "700002",
      subtotal: 2000,
      deliveryCharge: 0,
      total: 2000,
    });
  });

  it("429 for a duplicate phone inside the configured block window", async () => {
    prismaMock.order.findFirst.mockResolvedValue({ id: 55 });

    const res = await postOrder(checkoutBody());

    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/recent order was already placed/i);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("applies a coupon atomically and aborts the whole order on insufficient stock", async () => {
    prismaMock.coupon.findUnique.mockResolvedValue(coupon);

    const discounted = await postOrder(checkoutBody({ couponCode: " save10 " }));

    expect(discounted.status).toBe(201);
    expect(discounted.body.data).toMatchObject({
      subtotal: 500,
      deliveryCharge: 60,
      discount: 50,
      total: 510,
    });
    expect(txMock.coupon.updateMany).toHaveBeenCalledWith({
      where: {
        id: 5,
        shopId: 7,
        status: "active",
        used: 0,
      },
      data: { used: { increment: 1 } },
    });

    vi.mocked(txMock.order.create).mockClear();
    vi.mocked(txMock.coupon.updateMany).mockClear();
    prismaMock.order.findFirst.mockResolvedValue(null);
    txMock.product.updateMany.mockImplementation(
      async (args: { where: { id: number } }) => ({
        count: args.where.id === 102 ? 0 : 1,
      }),
    );

    const outOfStock = await postOrder(
        checkoutBody({
          couponCode: "SAVE10",
          items: [
            { productId: 101, quantity: 1 },
            { productId: 102, quantity: 1 },
          ],
        }),
      );

    expect(outOfStock.status).toBe(422);
    expect(outOfStock.body.errors.items).toMatch(/insufficient stock/i);
    expect(txMock.order.create).not.toHaveBeenCalled();
    expect(txMock.coupon.updateMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/orders/validate-coupon — public coupon preview", () => {
  const couponPayload = {
    couponCode: "save10",
    items: [{ productId: 101, quantity: 1 }],
  };

  it("200 with discountAmount for a valid coupon", async () => {
    prismaMock.coupon.findUnique.mockResolvedValue(coupon);

    const res = await postCoupon(couponPayload);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      code: "SAVE10",
      discountType: "percentage",
      discountValue: 10,
      discountAmount: 50,
      subtotal: 500,
    });
    expect(txMock.coupon.updateMany).not.toHaveBeenCalled();
  });

  it("422 when the cart is below minPurchaseValue", async () => {
    prismaMock.coupon.findUnique.mockResolvedValue({
      ...coupon,
      minPurchaseValue: 1000,
    });

    const res = await postCoupon(couponPayload);

    expect(res.status).toBe(422);
    expect(res.body.errors.couponCode).toMatch(/minimum purchase/i);
  });

  it("422 for an expired coupon", async () => {
    prismaMock.coupon.findUnique.mockResolvedValue({
      ...coupon,
      expiresAt: new Date(Date.now() - 1000),
    });

    const res = await postCoupon(couponPayload);

    expect(res.status).toBe(422);
    expect(res.body.errors.couponCode).toMatch(/expired/i);
  });
});

describe("POST /api/orders — pay-per-order fee", () => {
  it("deducts shop order fee atomically and snapshots it on the order", async () => {
    txMock.shop.findUnique.mockResolvedValue({ orderFee: "2.50" });

    const res = await postOrder(checkoutBody());

    expect(res.status).toBe(201);
    expect(txMock.shop.findUnique).toHaveBeenCalledWith({
      where: { id: 7 },
      select: { orderFee: true },
    });
    expect(txMock.shop.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 7 }),
        data: { accountBalance: { decrement: expect.anything() } },
      }),
    );
    const createArg = txMock.order.create.mock.calls[0]?.[0] as { data: { orderFee: unknown } };
    expect(String(createArg.data.orderFee)).toBe("2.5");
  });

  it("returns generic 422 and auto-suspends shop outside tx when balance is insufficient", async () => {
    txMock.shop.findUnique.mockResolvedValue({ orderFee: "2.00" });
    txMock.shop.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.shop.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.user.findFirst.mockResolvedValue({ id: 1 });

    const res = await postOrder(checkoutBody());

    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      success: false,
      message: "This shop is currently not accepting orders.",
    });
    expect(txMock.order.create).not.toHaveBeenCalled();
    expect(prismaMock.shop.updateMany).toHaveBeenCalledWith({
      where: { id: 7, status: "active" },
      data: { status: "inactive" },
    });
  });
});

describe("mergeCheckoutItems", () => {
  it("keeps distinct variantIds separate and sums identical (productId, variantId) pairs", () => {
    expect(
      mergeCheckoutItems([
        { productId: 101, quantity: 1, variantId: 1 },
        { productId: 101, quantity: 2, variantId: 2 },
        { productId: 101, quantity: 3, variantId: 1 },
        { productId: 102, quantity: 1 },
        { productId: 102, quantity: 4 },
      ]),
    ).toEqual([
      { productId: 101, quantity: 4, variantId: 1 },
      { productId: 101, quantity: 2, variantId: 2 },
      { productId: 102, quantity: 5 },
    ]);
  });

  it("stays backward-compatible for callers without variantId", () => {
    expect(
      mergeCheckoutItems([
        { productId: 101, quantity: 2 },
        { productId: 101, quantity: 3 },
      ]),
    ).toEqual([{ productId: 101, quantity: 5 }]);
  });
});

