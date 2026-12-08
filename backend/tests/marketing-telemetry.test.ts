import request from "supertest";
import { createHash } from "node:crypto";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { encryptSecret } from "../src/lib/crypto.js";

type FetchInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
};

type MarketingRow = {
  shopId: number;
  facebookEnabled: boolean;
  facebookPixelId: string | null;
  facebookTestEventCode: string | null;
  facebookTokenEncrypted: string | null;
  tiktokEnabled: boolean;
  tiktokPixelId: string | null;
  tiktokTokenEncrypted: string | null;
  gtmEnabled: boolean;
  gtmContainerId: string | null;
};

const FB_TOKEN = "fb_access_token_for_tests_1234567890";
const TT_TOKEN = "tt_access_token_for_tests_1234567890";
const PHONE = "01712345678";
const NAME = "Rahim Ahmed";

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
  $transaction: vi.fn((callback: (tx: typeof txMock) => Promise<unknown>) =>
    Promise.resolve().then(() => callback(txMock)),
  ),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");

const fetchMock = vi.fn(
  async (_url: string, _init?: FetchInit) =>
    new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }),
);

let settings: MarketingRow;

function checkoutBody() {
  return {
    customerName: NAME,
    customerPhone: PHONE,
    customerAddress: "12 Main Road, Dhaka",
    deliveryArea: "Inside Dhaka",
    items: [{ productId: 101, quantity: 2 }],
  };
}

function hashedPhone(): string {
  return createHash("sha256").update("8801712345678", "utf8").digest("hex");
}

function findFetchCall(match: string): [string, FetchInit?] {
  const call = fetchMock.mock.calls.find(([url]) => url.includes(match));
  if (!call) throw new Error(`No fetch call to ${match}`);
  return call;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);

  settings = {
    shopId: 7,
    facebookEnabled: false,
    facebookPixelId: null,
    facebookTestEventCode: null,
    facebookTokenEncrypted: null,
    tiktokEnabled: false,
    tiktokPixelId: null,
    tiktokTokenEncrypted: null,
    gtmEnabled: false,
    gtmContainerId: null,
  };

  prismaMock.marketingSettings.findUnique.mockImplementation(async () => settings);
  prismaMock.product.findMany.mockImplementation(
    async (args: { where: { id: { in: number[] } } }) => {
      const requested = new Set(args.where.id.in);
      return [
        {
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
        },
      ].filter((row) => requested.has(row.id));
    },
  );
  prismaMock.courierSettings.findUnique.mockResolvedValue({
    enabled: true,
    flatFeeEnabled: true,
    insideDhakaFee: 60,
    subDhakaFee: 100,
    outsideDhakaFee: 130,
    freeDeliveryAbove: 2000,
  });
  prismaMock.orderSettings.findUnique.mockResolvedValue(null);
  prismaMock.order.findFirst.mockResolvedValue(null);
  prismaMock.coupon.findUnique.mockResolvedValue(null);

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
    async (args: { data: Record<string, unknown> }) => ({
      id: 91,
      orderNumber: args.data.orderNumber,
      total: args.data.total,
      shopId: args.data.shopId,
    }),
  );
  prismaMock.$transaction.mockImplementation((callback) =>
    Promise.resolve().then(() => callback(txMock)),
  );

  fetchMock.mockImplementation(
    async (_url: string, _init?: FetchInit) =>
      new Response("{}", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("server-side purchase telemetry", () => {
  it("sends a Meta CAPI Purchase with hashed PII, event_id and test_event_code", async () => {
    settings.facebookEnabled = true;
    settings.facebookPixelId = " 1234567890 ";
    settings.facebookTestEventCode = " TEST-EVENT-123 ";
    settings.facebookTokenEncrypted = encryptSecret(FB_TOKEN);

    const res = await request(app).post("/api/orders").send(checkoutBody());
    expect(res.status).toBe(201);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    const [url, init] = findFetchCall("graph.facebook.com/v21.0/");
    expect(url).toContain(`/events?access_token=${encodeURIComponent(FB_TOKEN)}`);
    expect(init?.method).toBe("POST");

    const body = JSON.parse(init?.body ?? "{}") as {
      test_event_code?: string;
      data: Array<{
        event_name: string;
        event_id: string;
        action_source: string;
        user_data: { ph: string[]; fn: string[]; country: string[] };
        custom_data: {
          currency: string;
          value: number;
          order_id: string;
          content_ids: string[];
          num_items: number;
        };
      }>;
    };
    const event = body.data[0];
    if (!event) throw new Error("Missing CAPI event");

    expect(body.test_event_code).toBe("TEST-EVENT-123");
    expect(event.event_name).toBe("Purchase");
    expect(event.event_id).toBe(res.body.data.orderNumber);
    expect(event.action_source).toBe("website");
    expect(event.user_data.ph).toEqual([hashedPhone()]);
    expect(event.user_data.fn).toEqual([
      createHash("sha256").update(NAME.toLowerCase(), "utf8").digest("hex"),
    ]);
    expect(event.user_data.country).toEqual([
      createHash("sha256").update("bd", "utf8").digest("hex"),
    ]);
    expect(event.custom_data).toMatchObject({
      currency: "BDT",
      value: 1060,
      order_id: res.body.data.orderNumber,
      content_ids: ["101"],
      num_items: 2,
    });
  });

  it("sends a TikTok CompletePayment with the Access-Token header and event_id", async () => {
    settings.tiktokEnabled = true;
    settings.tiktokPixelId = " TT-PIXEL-01 ";
    settings.tiktokTokenEncrypted = encryptSecret(TT_TOKEN);

    const res = await request(app).post("/api/orders").send(checkoutBody());
    expect(res.status).toBe(201);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    const [url, init] = findFetchCall("business-api.tiktok.com");
    expect(url).toBe("https://business-api.tiktok.com/open_api/v1.3/event/track/");
    expect(url).not.toContain(TT_TOKEN);
    expect(init?.headers?.["Access-Token"]).toBe(TT_TOKEN);

    const body = JSON.parse(init?.body ?? "{}") as {
      event_source: string;
      event_source_id: string;
      data: Array<{
        event: string;
        event_id: string;
        user: { phone_number: string };
        properties: { currency: string; value: number; order_id: string };
      }>;
    };
    const event = body.data[0];
    if (!event) throw new Error("Missing TikTok event");

    expect(body.event_source).toBe("web");
    expect(body.event_source_id).toBe("TT-PIXEL-01");
    expect(event.event).toBe("CompletePayment");
    expect(event.event_id).toBe(res.body.data.orderNumber);
    expect(event.user.phone_number).toBe(hashedPhone());
    expect(event.properties).toMatchObject({
      currency: "BDT",
      value: 1060,
      order_id: res.body.data.orderNumber,
    });
  });

  it("still returns 201 when Meta and TikTok requests fail, without logging secrets", async () => {
    settings.facebookEnabled = true;
    settings.facebookPixelId = "1234567890";
    settings.facebookTokenEncrypted = encryptSecret(FB_TOKEN);
    settings.tiktokEnabled = true;
    settings.tiktokPixelId = "TT-PIXEL-01";
    settings.tiktokTokenEncrypted = encryptSecret(TT_TOKEN);

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    fetchMock.mockImplementation(async (url: string, _init?: FetchInit) => {
      if (url.includes("graph.facebook.com")) {
        throw new Error(`Upstream failed for access_token=${FB_TOKEN}`);
      }
      return new Response("{}", { status: 500 });
    });

    const res = await request(app).post("/api/orders").send(checkoutBody());
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    const logged = errorSpy.mock.calls
      .map((args) => args.map(String).join(" "))
      .join("\n");
    expect(logged).not.toContain(FB_TOKEN);
    expect(logged).not.toContain(TT_TOKEN);
    expect(logged).not.toContain("access_token=" + FB_TOKEN);
    expect(logged).toContain("HTTP 500");
  });
});
