import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  order: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
    update: vi.fn(),
  },
  courierAccount: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  courierShipment: {
    create: vi.fn(),
  },
};

const dispatchOrderStatusSmsMock = vi.fn();

const auditLogMock = vi.fn();
const dispatchToCourierMock = vi.fn();
const dispatchSteadfastBulkMock = vi.fn();
const ensurePathaoAccessTokenMock = vi.fn();
const fetchCourierCitiesMock = vi.fn();
const fetchCourierZonesMock = vi.fn();
const fetchCourierAreasMock = vi.fn();
const fetchOrderDetailMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/auditLog.js", () => ({ logAudit: auditLogMock }));
vi.mock("../src/lib/courierDispatcher.js", () => ({
  dispatchToCourier: dispatchToCourierMock,
  dispatchSteadfastBulk: dispatchSteadfastBulkMock,
  ensurePathaoAccessToken: ensurePathaoAccessTokenMock,
  fetchCourierCities: fetchCourierCitiesMock,
  fetchCourierZones: fetchCourierZonesMock,
  fetchCourierAreas: fetchCourierAreasMock,
}));
vi.mock("../src/controllers/adminOrder.controller.js", () => ({
  fetchOrderDetail: fetchOrderDetailMock,
}));

vi.mock("../src/lib/orderSms.js", () => ({
  dispatchOrderStatusSms: dispatchOrderStatusSmsMock,
}));

const { dispatchSingleOrder, bulkDispatchOrders } = await import(
  "../src/controllers/adminCourierDispatch.controller.js"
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

function makeReq(overrides: Partial<Request> & { body?: unknown; params?: Record<string, string> }): Request {
  return {
    body: {},
    params: {},
    user: { id: 1, shopId: 10 },
    ...overrides,
  } as unknown as Request;
}

function makeOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 101,
    orderNumber: "ORD-101",
    status: "confirmed",
    customerName: "Rasel",
    customerPhone: "01700000000",
    customerAddress: "Dhaka",
    notes: null,
    courierNote: null,
    total: 1200,
    advance: 0,
    paymentStatus: "unpaid",
    deliveryArea: "inside_dhaka",
    shopId: 10,
    items: [{ product: { name: "Widget" }, quantity: 1, unitPrice: 1200 }],
    shipments: [],
    ...overrides,
  };
}

function makeAccount(overrides: Record<string, unknown> = {}) {
  return {
    id: 55,
    shopId: 10,
    slug: "steadfast",
    enabled: true,
    isSandbox: false,
    apiKey: "enc-key",
    secretKey: "enc-secret",
    clientId: null,
    clientSecret: null,
    username: null,
    password: null,
    storeId: null,
    accessToken: null,
    clientContext: null,
    ...overrides,
  };
}

type DispatchResultMock = {
  ok: boolean;
  message: string;
  consignmentId: string | null;
  trackingCode: string | null;
  courierStatus: string | null;
  deliveryFee: number | null;
  rawResponse: unknown;
  encryptedAccessToken?: string | null;
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("adminCourierDispatch.controller", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.courierShipment.create.mockResolvedValue({
      id: 900,
      orderId: 101,
      courierSlug: "steadfast",
    });
    prismaMock.order.update.mockResolvedValue({});
    prismaMock.courierAccount.update.mockResolvedValue({});
    fetchOrderDetailMock.mockResolvedValue({ id: 101, status: "confirmed" });
  });

  it("rejects super admin (shopId null) with 403", async () => {
    const { res, mock } = makeRes();
    await dispatchSingleOrder(makeReq({ user: { id: 1, shopId: null } as never, params: { id: "101" } }), res);
    expect(mock.status).toHaveBeenCalledWith(403);
    expect(mock.json.mock.calls[0][0].message).toMatch(/Shop-scoped endpoint/);
  });

  it("returns 404 for missing/cross-shop order", async () => {
    prismaMock.order.findFirst.mockResolvedValue(null);
    const { res, mock } = makeRes();
    await dispatchSingleOrder(
      makeReq({ params: { id: "101" }, body: { courierSlug: "steadfast" } }),
      res,
    );
    expect(mock.status).toHaveBeenCalledWith(404);
  });

  it("returns 422 for final status orders", async () => {
    prismaMock.order.findFirst.mockResolvedValue(makeOrder({ status: "delivered" }));
    const { res, mock } = makeRes();
    await dispatchSingleOrder(
      makeReq({ params: { id: "101" }, body: { courierSlug: "steadfast" } }),
      res,
    );
    expect(mock.status).toHaveBeenCalledWith(422);
    expect(mock.json.mock.calls[0][0].message).toMatch(/final status/);
  });

  it("returns 409 when active shipment exists", async () => {
    prismaMock.order.findFirst.mockResolvedValue(
      makeOrder({ shipments: [{ id: 1, consignmentId: "C1" }] }),
    );
    const { res, mock } = makeRes();
    await dispatchSingleOrder(
      makeReq({ params: { id: "101" }, body: { courierSlug: "steadfast" } }),
      res,
    );
    expect(mock.status).toHaveBeenCalledWith(409);
    expect(mock.json.mock.calls[0][0].message).toMatch(/active courier shipment/);
  });

  it("returns 422 for pending order without confirmFirst, confirms when confirmFirst true and triggers confirmed SMS", async () => {
    prismaMock.order.findFirst.mockResolvedValue(makeOrder({ status: "pending" }));
    prismaMock.courierAccount.findUnique.mockResolvedValue(makeAccount());

    const { res: res1, mock: mock1 } = makeRes();
    await dispatchSingleOrder(
      makeReq({ params: { id: "101" }, body: { courierSlug: "steadfast", confirmFirst: false } }),
      res1,
    );
    expect(mock1.status).toHaveBeenCalledWith(422);
    expect(mock1.json.mock.calls[0][0].errors.confirmFirst).toBeTruthy();

    // now with confirmFirst true
    vi.clearAllMocks();
    prismaMock.order.findFirst.mockResolvedValue(makeOrder({ status: "pending" }));
    prismaMock.courierAccount.findUnique.mockResolvedValue(makeAccount());
    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.courierShipment.create.mockResolvedValue({ id: 900, orderId: 101 });
    prismaMock.order.update.mockResolvedValue({});
    fetchOrderDetailMock.mockResolvedValue({ id: 101, status: "confirmed" });
    dispatchToCourierMock.mockResolvedValue({
      ok: true,
      message: "ok",
      consignmentId: "C-1",
      trackingCode: "T-1",
      courierStatus: "in_review",
      deliveryFee: 60,
      rawResponse: { ok: true },
    });

    const { res: res2, mock: mock2 } = makeRes();
    await dispatchSingleOrder(
      makeReq({ params: { id: "101" }, body: { courierSlug: "steadfast", confirmFirst: true } }),
      res2,
    );
    expect(prismaMock.order.updateMany).toHaveBeenCalledWith({
      where: { id: 101, shopId: 10, status: "pending" },
      data: { status: "confirmed" },
    });
    expect(dispatchOrderStatusSmsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        shopId: 10,
        orderId: 101,
        orderNumber: "ORD-101",
        status: "confirmed",
      })
    );
    expect(mock2.status).toHaveBeenCalledWith(201);
  });

  it("does not trigger confirmed SMS when pending->confirmed update does not apply", async () => {
    prismaMock.order.findFirst.mockResolvedValue(makeOrder({ status: "pending" }));
    prismaMock.courierAccount.findUnique.mockResolvedValue(makeAccount());
    prismaMock.order.updateMany.mockResolvedValue({ count: 0 });

    const { res, mock } = makeRes();
    await dispatchSingleOrder(
      makeReq({ params: { id: "101" }, body: { courierSlug: "steadfast", confirmFirst: true } }),
      res,
    );

    expect(mock.status).toHaveBeenCalledWith(409);
    expect(dispatchOrderStatusSmsMock).not.toHaveBeenCalled();
  });

  it("prevents concurrent double-dispatch on same order and releases lock after completion", async () => {
    const order = makeOrder({ status: "confirmed" });
    prismaMock.order.findFirst.mockResolvedValue(order);
    prismaMock.courierAccount.findUnique.mockResolvedValue(makeAccount());

    const gate = deferred<DispatchResultMock>();
    dispatchToCourierMock.mockReturnValueOnce(gate.promise);

    const reqA = makeReq({ params: { id: "202" }, body: { courierSlug: "steadfast", confirmFirst: false } });
    const reqB = makeReq({ params: { id: "202" }, body: { courierSlug: "steadfast", confirmFirst: false } });
    const { res: resA, mock: mockA } = makeRes();
    const { res: resB, mock: mockB } = makeRes();

    const pA = dispatchSingleOrder(reqA, resA);
    // allow first request to reach the awaited courier call
    await Promise.resolve();
    await Promise.resolve();
    const pB = dispatchSingleOrder(reqB, resB);
    await pB;

    expect(mockB.status).toHaveBeenCalledWith(409);
    expect(mockB.json.mock.calls[0][0].message).toMatch(/already in progress/i);
    expect(dispatchToCourierMock).toHaveBeenCalledTimes(1);

    gate.resolve({
      ok: true,
      message: "ok",
      consignmentId: "C-202",
      trackingCode: "T-202",
      courierStatus: "in_review",
      deliveryFee: 60,
      rawResponse: { ok: true },
    });
    await pA;
    expect(mockA.status).toHaveBeenCalledWith(201);

    // lock released: a later attempt should be able to proceed (will fail at active shipment check / re-fetch path depending on mock)
    vi.clearAllMocks();
    prismaMock.order.findFirst.mockResolvedValue(makeOrder({ id: 202, status: "confirmed", shipments: [{ id: 9, consignmentId: "EXIST" }] }));
    const { res: resC, mock: mockC } = makeRes();
    await dispatchSingleOrder(makeReq({ params: { id: "202" }, body: { courierSlug: "steadfast" } }), resC);
    expect(mockC.status).toHaveBeenCalledWith(409);
    expect(mockC.json.mock.calls[0][0].message).toMatch(/active courier shipment/i);
  });

  it("bulkDispatchOrders rejects redx with 422", async () => {
    const { res, mock } = makeRes();
    await bulkDispatchOrders(makeReq({ body: { orderIds: [1], courierSlug: "redx" } }), res);
    expect(mock.status).toHaveBeenCalledWith(422);
  });

  it("bulk pathao refreshes token once (first item) and reuses it for remaining items", async () => {
    const account = makeAccount({
      slug: "pathao",
      apiKey: null,
      secretKey: null,
      clientId: "cid",
      clientSecret: "csecret",
      username: "u",
      password: "p",
      storeId: "s1",
      accessToken: "expired-token",
    });
    prismaMock.courierAccount.findUnique.mockResolvedValue(account);
    prismaMock.order.findMany.mockResolvedValue([
      makeOrder({ id: 1, orderNumber: "ORD-1" }),
      makeOrder({ id: 2, orderNumber: "ORD-2" }),
      makeOrder({ id: 3, orderNumber: "ORD-3" }),
    ]);

    const seenTokens: Array<string | null> = [];
    dispatchToCourierMock.mockImplementation(async (acct: { accessToken: string | null }, order: { orderNumber: string }) => {
      seenTokens.push(acct.accessToken);
      // first call sees expired token and refreshes; others must see refreshed token
      if (order.orderNumber === "ORD-1") {
        return {
          ok: true,
          message: "ok",
          consignmentId: "C1",
          trackingCode: "T1",
          courierStatus: "pending",
          deliveryFee: 60,
          rawResponse: { ok: true },
          encryptedAccessToken: "fresh-token",
        };
      }
      return {
        ok: true,
        message: "ok",
        consignmentId: `C-${order.orderNumber}`,
        trackingCode: `T-${order.orderNumber}`,
        courierStatus: "pending",
        deliveryFee: 60,
        rawResponse: { ok: true },
        encryptedAccessToken: null,
      };
    });

    const { res, mock } = makeRes();
    await bulkDispatchOrders(
      makeReq({ body: { orderIds: [1, 2, 3], courierSlug: "pathao", confirmFirst: false } }),
      res,
    );

    expect(mock.status).not.toHaveBeenCalledWith(500);
    const body = mock.json.mock.calls[0][0];
    expect(body.success).toBe(true);
    expect(body.data.succeededCount).toBe(3);

    // first call happened with original token
    expect(seenTokens[0]).toBe("expired-token");
    // remaining calls must see refreshed token (no stampede)
    expect(seenTokens[1]).toBe("fresh-token");
    expect(seenTokens[2]).toBe("fresh-token");

    // token persisted
    expect(prismaMock.courierAccount.update).toHaveBeenCalledWith({
      where: { id: 55 },
      data: { accessToken: "fresh-token" },
    });
  });

  it("bulkDispatchOrders skips an order currently locked in-flight", async () => {
    // Lock order 303 by starting a single dispatch that hangs.
    const order = makeOrder({ id: 303, orderNumber: "ORD-303" });
    prismaMock.order.findFirst.mockResolvedValue(order);
    prismaMock.courierAccount.findUnique.mockResolvedValue(makeAccount());

    const gate = deferred<DispatchResultMock>();
    dispatchToCourierMock.mockReturnValueOnce(gate.promise);

    const { res: resA } = makeRes();
    const pA = dispatchSingleOrder(
      makeReq({ params: { id: "303" }, body: { courierSlug: "steadfast" } }),
      resA,
    );
    await Promise.resolve();
    await Promise.resolve();

    // Now bulk dispatch including 303 should record in-flight error for 303.
    prismaMock.courierAccount.findUnique.mockResolvedValue(makeAccount({ slug: "steadfast" }));
    prismaMock.order.findMany.mockResolvedValue([
      makeOrder({ id: 303, orderNumber: "ORD-303" }),
      makeOrder({ id: 304, orderNumber: "ORD-304" }),
    ]);
    dispatchSteadfastBulkMock.mockResolvedValueOnce([
      {
        ok: true, message: "ok", consignmentId: "C304", trackingCode: "T304",
        courierStatus: "in_review", deliveryFee: 60, rawResponse: { ok: true },
        invoice: "ORD-304",
      },
    ]);

    const { res: resBulk, mock: mockBulk } = makeRes();
    await bulkDispatchOrders(
      makeReq({ body: { orderIds: [303, 304], courierSlug: "steadfast", confirmFirst: false } }),
      resBulk,
    );

    const body = mockBulk.json.mock.calls[0][0];
    const results = body.data.results as Array<{orderId:number; ok:boolean; error?:string}>;
    const r303 = results.find((r) => r.orderId === 303);
    const r304 = results.find((r) => r.orderId === 304);
    expect(r303.ok).toBe(false);
    expect(r303.error).toMatch(/already in progress/i);
    expect(r304.ok).toBe(true);

    // only one dispatch call for 303 (single) and one bulk call for 304
    expect(dispatchToCourierMock).toHaveBeenCalledTimes(1);
    expect(dispatchSteadfastBulkMock).toHaveBeenCalledTimes(1);

    gate.resolve({ ok: true, message: "ok", consignmentId: "C303", trackingCode: "T303", courierStatus: "in_review", deliveryFee: 60, rawResponse: { ok: true } });
    await pA;
  });
});
