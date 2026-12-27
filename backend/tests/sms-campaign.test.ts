import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn() },
  order: { findMany: vi.fn() },
  smsGatewayAccount: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  platformSmsConfig: { findUnique: vi.fn() },
  smsLog: { create: vi.fn(), createMany: vi.fn() },
  auditLog: { create: vi.fn() },
};

const dnsMock = {
  lookup: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("node:dns/promises", () => ({ lookup: dnsMock.lookup }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { encryptSecret } = await import("../src/lib/crypto.js");

const RAW_API_KEY = "live-sms-secret-key-1234";

type GatewayRow = {
  id: number;
  shopId: number;
  enabled: boolean;
  isLocked: boolean;
  smsMode: string;
  endpointUrl: string | null;
  apiKey: string | null;
  senderId: string | null;
  authHeader: string;
  requestConfig: unknown;
  status: string;
  statusMessage: string | null;
  testedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function gatewayRow(overrides: Partial<GatewayRow> = {}): GatewayRow {
  return {
    id: 21,
    shopId: 7,
    enabled: true,
    isLocked: false,
    smsMode: "own_gateway",
    endpointUrl: "https://sms.provider.com/send",
    apiKey: encryptSecret(RAW_API_KEY),
    senderId: "PowerZenox",
    authHeader: "bearer",
    requestConfig: null,
    status: "connected",
    statusMessage: null,
    testedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function cookieFor(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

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
    permissions: { settings: ["read", "update"] },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

const settingsReadOnly = {
  id: 2,
  email: "viewer@shop.com",
  name: "Viewer",
  status: "active",
  shopId: 7,
  roleId: 4,
  role: {
    id: 4,
    name: "viewer",
    displayName: "Viewer",
    permissions: { settings: ["read"] },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

function makeOrder(args: {
  id: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  total: number;
  productNames: string[];
  trackingCode?: string | null;
}) {
  return {
    id: args.id,
    orderNumber: args.orderNumber,
    customerName: args.customerName,
    customerPhone: args.customerPhone,
    total: args.total,
    items: args.productNames.map((name) => ({ product: { name } })),
    shipments: args.trackingCode
      ? [{ trackingCode: args.trackingCode }]
      : [],
  };
}

describe("SMS campaign audience and broadcast", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dnsMock.lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.shop.findUnique.mockResolvedValue({ id: 7, name: "Shop 7", smsBalance: 0 });
    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(gatewayRow());
    prismaMock.smsGatewayAccount.findUnique = vi.fn();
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
    prismaMock.smsLog.createMany.mockResolvedValue({ count: 0 });
    prismaMock.smsLog.create.mockResolvedValue({ id: 1 });
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("deduplicates repeat orders from the same phone within shopId for audience (including BD format variants)", async () => {
    prismaMock.order.findMany.mockResolvedValue([
      makeOrder({
        id: 102,
        orderNumber: "PZ-102",
        customerName: "Rahim Latest",
        customerPhone: "01712345678",
        total: 900,
        productNames: ["Latest Product"],
        trackingCode: "TRK-LATEST",
      }),
      makeOrder({
        id: 101,
        orderNumber: "PZ-101",
        customerName: "Rahim Old",
        customerPhone: "8801712345678",
        total: 500,
        productNames: ["Old Product"],
        trackingCode: "TRK-OLD",
      }),
      makeOrder({
        id: 100,
        orderNumber: "PZ-100",
        customerName: "Rahim Oldest",
        customerPhone: "+8801712345678",
        total: 400,
        productNames: ["Oldest Product"],
        trackingCode: "TRK-OLDEST",
      }),
      makeOrder({
        id: 103,
        orderNumber: "PZ-103",
        customerName: "Karim",
        customerPhone: "01812345678",
        total: 700,
        productNames: ["Another Product"],
        trackingCode: "TRK-K",
      }),
    ]);

    const res = await request(app)
      .get("/api/shop/settings/sms/campaign/audience?source=all&days=30")
      .set("Cookie", cookieFor(shopAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      totalRecipients: 2,
      maxBatchSize: 100,
      exceedsLimit: false,
      sample: {
        name: "Rahim Latest",
        orderNumber: "PZ-102",
        productName: "Latest Product",
        trackingCode: "TRK-LATEST",
      },
    });
    expect(prismaMock.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          shopId: 7,
          status: { not: "cancelled" },
        }),
        orderBy: { createdAt: "desc" },
      }),
    );
  });

  it("returns 422 when gateway is disabled/unconfigured and when recipients exceed 100", async () => {
    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(
      gatewayRow({ enabled: false }),
    );

    const disabledRes = await request(app)
      .post("/api/shop/settings/sms/campaign/broadcast")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        message: "Hello {name}",
        source: "all",
        days: "7",
      });

    expect(disabledRes.status).toBe(422);
    expect(disabledRes.body.message).toBe(
      "Configure and enable your SMS gateway before broadcasting.",
    );

    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(gatewayRow());
    const manyOrders = Array.from({ length: 101 }, (_, i) =>
      makeOrder({
        id: i + 1,
        orderNumber: `PZ-${i + 1}`,
        customerName: `Customer ${i + 1}`,
        customerPhone: `017${String(10000000 + i).slice(0, 8)}`,
        total: 100,
        productNames: ["Product"],
        trackingCode: `TRK-${i + 1}`,
      }),
    );
    prismaMock.order.findMany.mockResolvedValue(manyOrders);

    const tooManyRes = await request(app)
      .post("/api/shop/settings/sms/campaign/broadcast")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        message: "Hello {name}",
        source: "all",
        days: "7",
      });

    expect(tooManyRes.status).toBe(422);
    expect(tooManyRes.body.message).toBe(
      "Broadcast batch is limited to 100 recipients at a time. Narrow your filters.",
    );
  });

  it("returns 403 for shop user lacking settings:update on broadcast", async () => {
    prismaMock.user.findUnique.mockResolvedValue(settingsReadOnly);

    const res = await request(app)
      .post("/api/shop/settings/sms/campaign/broadcast")
      .set("Cookie", cookieFor(settingsReadOnly.id))
      .send({
        message: "Hello {name}",
        source: "all",
        days: "7",
      });

    expect(res.status).toBe(403);
    expect(prismaMock.smsGatewayAccount.upsert).not.toHaveBeenCalled();
    expect(prismaMock.order.findMany).not.toHaveBeenCalled();
  });

  it("renders per-customer placeholders, dispatches via fetch, writes campaign logs incrementally, and returns counts", async () => {
    prismaMock.order.findMany.mockResolvedValue([
      makeOrder({
        id: 201,
        orderNumber: "PZ-201",
        customerName: "Rahim",
        customerPhone: "01711111111",
        total: 560,
        productNames: ["Oil"],
        trackingCode: "TRK-201",
      }),
      makeOrder({
        id: 202,
        orderNumber: "PZ-202",
        customerName: "Karim",
        customerPhone: "01822222222",
        total: 780,
        productNames: ["Capsule"],
        trackingCode: "TRK-202",
      }),
    ]);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    prismaMock.smsLog.create.mockResolvedValue({ id: 1 });

    const res = await request(app)
      .post("/api/shop/settings/sms/campaign/broadcast")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        title: "Promo Blast",
        message:
          "Hi {name} from {shop_name}, order {order_id} for {product_name} ({tracking_code}) total {total}",
        source: "all",
        days: "30",
      });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      totalRecipients: 2,
      sentCount: 2,
      failedCount: 0,
      smsMode: "own_gateway",
      chargedAmount: 0,
      remainingSmsBalance: 0,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const bodies = fetchMock.mock.calls.map((call) => {
      const init = call[1] as RequestInit;
      return JSON.parse(String(init.body)) as { to: string; message: string };
    });

    expect(bodies).toEqual(
      expect.arrayContaining([
        {
          to: "01711111111",
          message:
            "Hi Rahim from Shop 7, order PZ-201 for Oil (TRK-201) total 560",
          sender_id: "PowerZenox",
        },
        {
          to: "01822222222",
          message:
            "Hi Karim from Shop 7, order PZ-202 for Capsule (TRK-202) total 780",
          sender_id: "PowerZenox",
        },
      ]),
    );

    expect(prismaMock.smsLog.create).toHaveBeenCalledTimes(2);
    expect(prismaMock.smsLog.createMany).not.toHaveBeenCalled();
    const createArgs = prismaMock.smsLog.create.mock.calls.map((call) => (call[0] as { data: Record<string, unknown> }).data);
    expect(createArgs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          shopId: 7,
          orderId: 201,
          event: "campaign",
          title: "Promo Blast",
          mobile: "01711111111",
          status: "sent",
          errorMessage: null,
        }),
        expect.objectContaining({
          shopId: 7,
          orderId: 202,
          event: "campaign",
          title: "Promo Blast",
          mobile: "01822222222",
          status: "sent",
          errorMessage: null,
        }),
      ]),
    );

    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "sms.campaign_broadcast",
          entityType: "sms_gateway_account",
          entityId: "21",
          shopId: 7,
          metadata: expect.objectContaining({
            totalRecipients: 2,
            sentCount: 2,
            failedCount: 0,
          }),
        }),
      }),
    );
  });


  it("rejects duplicate template names (409) but allows saving a custom template with a built-in name", async () => {
    const { createSmsTemplate, updateSmsTemplate } = await import("../src/controllers/smsTemplate.controller.js");

    const smsTemplateMock = { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() };
    (prismaMock as unknown as { smsTemplate: typeof smsTemplateMock }).smsTemplate = smsTemplateMock;

    const makeRes = () => {
      const body: { status?: number; payload?: unknown } = {};
      const res = {
        status(code: number) {
          body.status = code;
          return this;
        },
        json(payload: unknown) {
          body.payload = payload;
          return this;
        },
      };
      return { res, body };
    };

    smsTemplateMock.findFirst.mockResolvedValueOnce({ id: 99 });
    const dup = makeRes();
    await createSmsTemplate(
      { user: { shopId: 7 }, body: { name: "Promo", message: "Hi" } } as unknown as import("express").Request,
      dup.res as unknown as import("express").Response,
    );
    expect(dup.body.status).toBe(409);

    smsTemplateMock.findFirst.mockResolvedValueOnce(null);
    smsTemplateMock.create.mockResolvedValueOnce({ id: 5, name: "Confirmed Orders", message: "custom" });
    const ok = makeRes();
    await createSmsTemplate(
      { user: { shopId: 7 }, body: { name: "Confirmed Orders", message: "custom" } } as unknown as import("express").Request,
      ok.res as unknown as import("express").Response,
    );
    expect(ok.body.status).toBe(201);
    expect((ok.body.payload as { data: { name: string } }).data.name).toBe("Confirmed Orders");

    smsTemplateMock.findFirst
      .mockResolvedValueOnce({ id: 5 })
      .mockResolvedValueOnce({ id: 6 });
    const upd = makeRes();
    await updateSmsTemplate(
      { user: { shopId: 7 }, params: { id: "5" }, body: { name: "Other", message: "x" } } as unknown as import("express").Request,
      upd.res as unknown as import("express").Response,
    );
    expect(upd.body.status).toBe(409);
  });
});
