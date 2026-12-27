import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const txMock = {
  product: { updateMany: vi.fn() },
  orderItem: { findMany: vi.fn() },
  order: { updateMany: vi.fn(), create: vi.fn(), findUnique: vi.fn() },
  shop: { update: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
};

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn() },
  product: { findMany: vi.fn() },
  courierSettings: { findUnique: vi.fn() },
  orderSettings: { findUnique: vi.fn() },
  marketingSettings: { findUnique: vi.fn() },
  coupon: { findUnique: vi.fn() },
  order: { findFirst: vi.fn() },
  smsTemplate: { findFirst: vi.fn() },
  smsGatewayAccount: { findUnique: vi.fn() },
  platformSmsConfig: { findUnique: vi.fn() },
  smsLog: { create: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
};

const dnsMock = { lookup: vi.fn() };

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("node:dns/promises", () => ({ lookup: dnsMock.lookup }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { encryptSecret } = await import("../src/lib/crypto.js");

const RAW_API_KEY = "live-sms-secret-key-1234";

const product = {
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

const orderSettings = {
  duplicateBlockEnabled: false,
  duplicateBlockMinutes: 15,
  deliveryInsideDhaka: 70,
  deliveryOutsideDhaka: 120,
  freeDeliveryAbove: 2000,
  statusSms: {
    pending: { enabled: true, template: "Pending Orders" },
    confirmed: { enabled: true, template: "Confirmed Orders" },
    shipped: { enabled: true, template: "Delivery Update" },
    delivered: { enabled: true, template: "Delivered Orders" },
    cancelled: { enabled: true, template: "Cancelled Orders" },
    returned: { enabled: true, template: "Returned Orders" },
  },
};

const courierSettings = {
  enabled: true,
  flatFeeEnabled: true,
  insideDhakaFee: 60,
  subDhakaFee: 100,
  outsideDhakaFee: 130,
  freeDeliveryAbove: 2000,
};

const shopAdmin = {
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
      settings: ["read", "update"],
    },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

const superAdmin = {
  id: 2,
  email: "platform@powerzenox.com",
  name: "Platform Admin",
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

function cookieFor(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function configuredGateway(overrides: Record<string, unknown> = {}) {
  return {
    enabled: true,
    endpointUrl: "https://sms.provider.com/send",
    apiKey: encryptSecret(RAW_API_KEY),
    senderId: "PowerZenox",
    authHeader: "bearer",
    requestConfig: null,
    smsMode: "own_gateway",
    ...overrides,
  };
}

function checkoutBody() {
  return {
    customerName: "Rahim Ahmed",
    customerPhone: "01712345678",
    customerAddress: "12 Main Road, Dhaka",
    deliveryArea: "Inside Dhaka",
    items: [{ productId: 101, quantity: 1 }],
  };
}

function detailOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 55,
    orderNumber: "100001",
    customerName: "Rahim Ahmed",
    customerPhone: "01712345678",
    customerAddress: "12 Main Road, Dhaka",
    notes: null,
    deliveryArea: "Inside Dhaka",
    deliveryCharge: 60,
    subtotal: 500,
    discount: 0,
    advance: 0,
    total: 560,
    source: "website",
    courier: null,
    courierNote: null,
    assignedToId: null,
    assignedTo: null,
    paymentMethod: "cod",
    paymentStatus: "unpaid",
    status: "pending",
    shopId: 7,
    shop: { id: 7, name: "Shop 7", slug: "shop-7" },
    createdAt: new Date("2026-12-02T09:00:00.000Z"),
    shipments: [],
    items: [
      {
        id: 1,
        productId: 101,
        quantity: 1,
        unitPrice: 500,
        lineTotal: 500,
        product: { name: "Product A", slug: "product-a", images: [] },
      },
    ],
    ...overrides,
  };
}

function mockSuccessfulCheckout(): void {
  prismaMock.product.findMany.mockResolvedValue([product]);
  prismaMock.courierSettings.findUnique.mockResolvedValue(courierSettings);
  prismaMock.orderSettings.findUnique.mockResolvedValue(orderSettings);
  prismaMock.order.findFirst.mockResolvedValue(null);
  prismaMock.marketingSettings.findUnique.mockResolvedValue(null);

  txMock.product.updateMany.mockResolvedValue({ count: 1 });
  txMock.order.findUnique.mockResolvedValue(null);
  txMock.shop.findUnique.mockResolvedValue({ orderFee: "2.00" });
  txMock.shop.updateMany.mockResolvedValue({ count: 1 });
  txMock.shop.update.mockResolvedValue({ lastOrderSeq: 1 });
  prismaMock.$transaction.mockImplementation(
    (callback: (tx: typeof txMock) => Promise<unknown>) =>
      Promise.resolve().then(() => callback(txMock))
  );
}

beforeEach(() => {
  vi.clearAllMocks();

  dnsMock.lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
  prismaMock.shop.findUnique.mockResolvedValue({ id: 7, name: "Shop 7", smsBalance: 0 });
  prismaMock.smsTemplate.findFirst.mockResolvedValue(null);
  prismaMock.smsLog.create.mockResolvedValue({ id: 1 });
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  prismaMock.smsLog.findMany.mockResolvedValue([]);
  prismaMock.smsLog.count.mockResolvedValue(0);
  prismaMock.platformSmsConfig.findUnique.mockResolvedValue({
    enabled: false,
    endpointUrl: null,
    apiKey: null,
    secretKey: null,
    senderId: null,
    authHeader: "bearer",
    requestConfig: null,
    shopSmsEnabled: false,
    smsRatePerPart: 0.5,
  });
  mockSuccessfulCheckout();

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
    }
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Order status auto-SMS", () => {
  it("sends a pending SMS after public checkout and records a sent log", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue(configuredGateway());
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app).post("/api/orders").send(checkoutBody());

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("pending");

    await vi.waitFor(() => {
      expect(prismaMock.smsLog.create).toHaveBeenCalledTimes(1);
    });

    const logArgs = prismaMock.smsLog.create.mock.calls[0]?.[0];
    expect(logArgs.data).toMatchObject({
      shopId: 7,
      orderId: 91,
      event: "pending",
      title: "Pending Orders",
      mobile: "01712345678",
      status: "sent",
      errorMessage: null,
    });
    expect(logArgs.data.message).toContain("Rahim Ahmed");
    expect(String(logArgs.data.message)).toContain("700001");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://sms.provider.com/send");
    expect(init.headers).toMatchObject({
      Authorization: `Bearer ${RAW_API_KEY}`,
    });
    expect(JSON.parse(String(init.body))).toMatchObject({
      to: "01712345678",
    });
    expect(JSON.stringify(res.body)).not.toContain(RAW_API_KEY);
  });

  it("sends one confirmed SMS on a status change but none for payment-only updates", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue(configuredGateway());
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    prismaMock.order.findFirst
      .mockResolvedValueOnce({
        id: 55,
        status: "pending",
        paymentStatus: "unpaid",
        shopId: 7,
      })
      .mockResolvedValueOnce(detailOrder({ status: "confirmed" }));
    txMock.order.updateMany.mockResolvedValue({ count: 1 });

    const confirmed = await request(app)
      .patch("/api/shop/orders/55/status")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ orderStatus: "confirmed" });

    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.status).toBe("confirmed");

    await vi.waitFor(() => {
      expect(prismaMock.smsLog.create).toHaveBeenCalledTimes(1);
    });

    const logArgs = prismaMock.smsLog.create.mock.calls[0]?.[0];
    expect(logArgs.data).toMatchObject({
      shopId: 7,
      orderId: 55,
      event: "confirmed",
      title: "Confirmed Orders",
      status: "sent",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      to: "01712345678",
    });

    prismaMock.order.findFirst
      .mockResolvedValueOnce({
        id: 55,
        status: "confirmed",
        paymentStatus: "unpaid",
        shopId: 7,
      })
      .mockResolvedValueOnce(
        detailOrder({ status: "confirmed", paymentStatus: "paid" })
      );

    const paid = await request(app)
      .patch("/api/shop/orders/55/status")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ paymentStatus: "paid" });

    expect(paid.status).toBe(200);
    expect(paid.body.data.paymentStatus).toBe("paid");

    // Payment-only changes must not trigger a second status SMS.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(prismaMock.smsLog.create).toHaveBeenCalledTimes(1);
  });

  it("still returns 201 and writes a failed log when the gateway is disabled", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue(
      configuredGateway({ enabled: false })
    );
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app).post("/api/orders").send(checkoutBody());

    expect(res.status).toBe(201);

    await vi.waitFor(() => {
      expect(prismaMock.smsLog.create).toHaveBeenCalledTimes(1);
    });

    const logArgs = prismaMock.smsLog.create.mock.calls[0]?.[0];
    expect(logArgs.data).toMatchObject({
      event: "pending",
      status: "failed",
      errorMessage: "SMS gateway is not enabled or configured.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still returns 201 and writes a failed log when the upstream gateway returns 500", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue(configuredGateway());
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("gateway exploded", {
        status: 500,
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app).post("/api/orders").send(checkoutBody());

    expect(res.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.waitFor(() => {
      expect(prismaMock.smsLog.create).toHaveBeenCalledTimes(1);
    });

    const logArgs = prismaMock.smsLog.create.mock.calls[0]?.[0];
    expect(logArgs.data).toMatchObject({
      event: "pending",
      status: "failed",
    });
    expect(logArgs.data.errorMessage).toContain("gateway exploded");
    expect(String(logArgs.data.errorMessage).length).toBeLessThanOrEqual(255);
    expect(JSON.stringify(logArgs.data)).not.toContain(RAW_API_KEY);
  });

  it("sends delivered/cancelled/returned SMS with distinct templates and no tracking-code sentence when empty", async () => {
    const cases = [
      { from: "confirmed", status: "shipped", title: "Delivery Update", fragment: "পাঠানো হয়েছে" },
      { from: "shipped", status: "delivered", title: "Delivered Orders", fragment: "ডেলিভারি হয়েছে" },
      { from: "pending", status: "cancelled", title: "Cancelled Orders", fragment: "বাতিল করা হয়েছে" },
      { from: "shipped", status: "returned", title: "Returned Orders", fragment: "রিটার্ন করা হয়েছে" },
    ] as const;

    for (const c of cases) {
      prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
      prismaMock.orderSettings.findUnique.mockResolvedValue(orderSettings);
      prismaMock.smsGatewayAccount.findUnique.mockResolvedValue(configuredGateway());
      prismaMock.smsTemplate.findFirst.mockResolvedValue(null);
      prismaMock.smsLog.create.mockResolvedValue({ id: 1 });
      prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
      prismaMock.shop.findUnique.mockResolvedValue({ id: 7, name: "Shop 7" });
      const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);

      prismaMock.order.findFirst
        .mockResolvedValueOnce({ id: 55, status: c.from, paymentStatus: "unpaid", shopId: 7 })
        .mockResolvedValueOnce(detailOrder({ status: c.status, shipments: [] }));
      txMock.order.updateMany.mockResolvedValue({ count: 1 });
      txMock.orderItem.findMany.mockResolvedValue([]);

      const res = await request(app)
        .patch("/api/shop/orders/55/status")
        .set("Cookie", cookieFor(shopAdmin.id))
        .send({ orderStatus: c.status });

      expect(res.status).toBe(200);
      await vi.waitFor(() => { expect(prismaMock.smsLog.create).toHaveBeenCalled(); });
      const logArgs = prismaMock.smsLog.create.mock.calls.at(-1)?.[0] as any;
      expect(logArgs.data).toMatchObject({ event: c.status, title: c.title, status: "sent" });
      expect(String(logArgs.data.message)).toContain(c.fragment);
      expect(String(logArgs.data.message)).not.toContain("{tracking_code}");
      expect(String(logArgs.data.message)).not.toContain("ট্র্যাকিং কোড");
    }
  });

  it("uses matching built-in template when custom name is a built-in name but no custom row exists, and omits empty tracking code for confirmed", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue(configuredGateway());
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    prismaMock.orderSettings.findUnique.mockResolvedValue({
      ...orderSettings,
      statusSms: { ...orderSettings.statusSms, confirmed: { enabled: true, template: "Confirmed Orders" } },
    });
    prismaMock.smsTemplate.findFirst.mockResolvedValue(null);
    prismaMock.order.findFirst
      .mockResolvedValueOnce({ id: 55, status: "pending", paymentStatus: "unpaid", shopId: 7 })
      .mockResolvedValueOnce(detailOrder({ status: "confirmed", shipments: [] }));
    txMock.order.updateMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .patch("/api/shop/orders/55/status")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ orderStatus: "confirmed" });

    expect(res.status).toBe(200);
    await vi.waitFor(() => { expect(prismaMock.smsLog.create).toHaveBeenCalled(); });
    const logArgs = prismaMock.smsLog.create.mock.calls.at(-1)?.[0] as any;
    expect(logArgs.data.title).toBe("Confirmed Orders");
    expect(String(logArgs.data.message)).toContain("কনফার্ম হয়েছে");
    expect(String(logArgs.data.message)).not.toContain("ট্র্যাকিং কোড");
    expect(String(logArgs.data.message)).not.toContain("{tracking_code}");
  });
});

describe("GET /api/shop/settings/sms/logs", () => {
  it("lists logs for the authenticated shop and rejects super admins", async () => {
    prismaMock.smsLog.findMany.mockResolvedValue([
      {
        id: 1,
        orderId: 55,
        event: "confirmed",
        title: "Confirmed Orders",
        mobile: "01712345678",
        message: "Confirmed",
        status: "sent",
        errorMessage: null,
        createdAt: new Date("2026-12-02T09:00:00.000Z"),
      },
    ]);
    prismaMock.smsLog.count.mockResolvedValue(1);

    const res = await request(app)
      .get("/api/shop/settings/sms/logs?status=sent&page=2&limit=5")
      .set("Cookie", cookieFor(shopAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ total: 1, page: 2, limit: 5 });
    expect(res.body.data.items).toHaveLength(1);
    expect(prismaMock.smsLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 7, status: "sent" },
        skip: 5,
        take: 5,
      })
    );
    expect(prismaMock.smsLog.count).toHaveBeenCalledWith({
      where: { shopId: 7, status: "sent" },
    });

    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const forbidden = await request(app)
      .get("/api/shop/settings/sms/logs")
      .set("Cookie", cookieFor(superAdmin.id));

    expect(forbidden.status).toBe(403);
    expect(prismaMock.smsLog.findMany).toHaveBeenCalledTimes(1);
  });
});
