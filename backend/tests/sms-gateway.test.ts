import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn() },
  smsGatewayAccount: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
  },
  platformSmsConfig: { findUnique: vi.fn() },
  smsLog: { create: vi.fn() },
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
const { sendTestSms } = await import("../src/lib/smsGatewayTester.js");

type GatewayRow = {
  id: number;
  shopId: number;
  enabled: boolean;
  isLocked: boolean;
  smsMode: string;
  endpointUrl: string | null;
  apiKey: string | null;
  secretKey: string | null;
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
    enabled: false,
    isLocked: false,
    smsMode: "own_gateway",
    endpointUrl: null,
    apiKey: null,
    secretKey: null,
    senderId: null,
    authHeader: "bearer",
    requestConfig: null,
    status: "not_connected",
    statusMessage: null,
    testedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function mergedUpdate(base: GatewayRow) {
  return ({ data }: { data: Record<string, unknown> }): GatewayRow => ({
    ...base,
    ...(data as Partial<GatewayRow>),
    updatedAt: new Date(),
  });
}

function cookieFor(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

/** Public resolver default so a valid hostname passes the SSRF guard. */
function resolvePublic(): void {
  dnsMock.lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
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
    permissions: { settings: ["read", "update", "delete"] },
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

const RAW_API_KEY = "super-secret-live-key-1234";
const RAW_SECRET_KEY = "provider-secret-9999";
const shopBase = "/api/shop/settings/sms/gateway";
const superBase = "/api/admin/super/shops/5/sms-gateway";

const LOCK_MESSAGE =
  "SMS gateway credentials are locked by platform administration. Contact support to unlock.";

function configuredRow(overrides: Partial<GatewayRow> = {}): GatewayRow {
  return gatewayRow({
    endpointUrl: "https://sms.provider.com/send",
    apiKey: encryptSecret(RAW_API_KEY),
    senderId: "PowerZenox",
    status: "ready",
    ...overrides,
  });
}

describe("Custom HTTP REST SMS gateway", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.shop.findUnique.mockResolvedValue({ id: 5, smsBalance: 0 });
    prismaMock.platformSmsConfig.findUnique.mockResolvedValue({
      enabled: false,
      endpointUrl: null,
      apiKey: null,
      shopSmsEnabled: false,
      smsRatePerPart: 0.5,
    });
    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(gatewayRow());
    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate(gatewayRow()),
    );
    resolvePublic();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects private, link-local and privately-resolving endpoints (422)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    for (const endpointUrl of [
      "https://127.0.0.1/sms",
      "https://169.254.169.254/sms",
    ]) {
      const res = await request(app)
        .put(shopBase)
        .set("Cookie", cookieFor(shopAdmin.id))
        .send({ endpointUrl });

      expect(res.status).toBe(422);
      expect(res.body.errors.endpointUrl).toContain("public HTTPS host");
    }

    detectHost("10.0.0.5", 4);
    const privateRes = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ endpointUrl: "https://sms.provider.com/send" });

    expect(privateRes.status).toBe(422);
    expect(privateRes.body.errors.endpointUrl).toContain("public HTTPS host");
    expect(prismaMock.smsGatewayAccount.update).not.toHaveBeenCalled();
  });


  it("saves secretKey encrypted, returns safe previews, and disconnect clears secrets/config", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.smsGatewayAccount.update.mockImplementation(mergedUpdate(gatewayRow()));

    const secretKey = "provider-secret-9999";
    const saveRes = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        enabled: true,
        endpointUrl: "https://sms.provider.com/send",
        apiKey: RAW_API_KEY,
        secretKey,
        senderId: "PowerZenox",
        authHeader: "payload",
        requestConfig: {
          allowHttp: false,
          httpMethod: "POST",
          contentType: "json",
          phoneFormat: "880",
          fieldMap: {
            to: "toUser",
            message: "messageContent",
            senderId: "callerID",
            apiKey: "apikey",
            secretKey: "secretkey",
          },
          extraParams: [{ key: "masking", value: "NOMASK" }],
          successCheck: { statusField: "Status", successValue: "0", errorField: "StatusDescription" },
        },
      });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.hasApiKey).toBe(true);
    expect(saveRes.body.data.hasSecretKey).toBe(true);
    expect(saveRes.body.data.apiKeyPreview).toBe("••••1234");
    expect(saveRes.body.data.secretKeyPreview).toBe("••••9999");
    expect(JSON.stringify(saveRes.body)).not.toContain(RAW_API_KEY);
    expect(JSON.stringify(saveRes.body)).not.toContain(secretKey);

    const updateArgs = prismaMock.smsGatewayAccount.update.mock.calls[0]?.[0];
    expect(String(updateArgs.data.apiKey)).toMatch(/^v1:/);
    expect(String(updateArgs.data.secretKey)).toMatch(/^v1:/);
    expect(updateArgs.data.secretKey).not.toBe(secretKey);
    expect(updateArgs.data.requestConfig).toMatchObject({
      httpMethod: "POST",
      phoneFormat: "880",
      fieldMap: { to: "toUser", apiKey: "apikey", secretKey: "secretkey" },
    });

    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(
      gatewayRow({
        endpointUrl: "https://sms.provider.com/send",
        apiKey: encryptSecret(RAW_API_KEY),
        secretKey: encryptSecret(secretKey),
        requestConfig: { allowHttp: false },
      }),
    );
    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate(gatewayRow({ endpointUrl: null, apiKey: null, secretKey: null, requestConfig: null })),
    );

    const disconnectRes = await request(app)
      .delete(`${shopBase}/credentials`)
      .set("Cookie", cookieFor(shopAdmin.id));

    expect(disconnectRes.status).toBe(200);
    expect(disconnectRes.body.data.hasApiKey).toBe(false);
    expect(disconnectRes.body.data.hasSecretKey).toBe(false);
    expect(disconnectRes.body.data.requestConfig.allowHttp).toBe(false);

    const disconnectArgs = prismaMock.smsGatewayAccount.update.mock.calls.at(-1)?.[0];
    expect(disconnectArgs.data.apiKey).toBeNull();
    expect(disconnectArgs.data.secretKey).toBeNull();
  });

  it("rejects http endpoint unless allowHttp is enabled, but still blocks unsafe HTTP targets", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    const httpBlocked = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ endpointUrl: "http://sms.provider.com/send" });

    expect(httpBlocked.status).toBe(422);
    expect(httpBlocked.body.errors.endpointUrl).toContain("Allow HTTP");

    resolvePublic();
    prismaMock.smsGatewayAccount.update.mockImplementation(mergedUpdate(gatewayRow()));
    const httpAllowed = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        endpointUrl: "http://sms.provider.com:5683/sendtext",
        requestConfig: { allowHttp: true },
      });
    expect(httpAllowed.status).toBe(200);

    for (const endpointUrl of [
      "http://127.0.0.1/send",
      "http://localhost/send",
    ]) {
      const res = await request(app)
        .put(shopBase)
        .set("Cookie", cookieFor(shopAdmin.id))
        .send({ endpointUrl, requestConfig: { allowHttp: true } });
      expect(res.status).toBe(422);
      expect(res.body.errors.endpointUrl).toContain("public HTTP or HTTPS host");
    }

    detectHost("10.0.0.5", 4);
    const privateDns = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ endpointUrl: "http://sms.provider.com/send", requestConfig: { allowHttp: true } });
    expect(privateDns.status).toBe(422);

    detectHost("169.254.169.254", 4);
    const metadata = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ endpointUrl: "http://sms.provider.com/send", requestConfig: { allowHttp: true } });
    expect(metadata.status).toBe(422);
  });

  it("supports payload auth + custom mapping + phone format + success check and redacts secrets on mismatch", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const secretKey = "provider-secret-9999";
    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(
      configuredRow({
        authHeader: "payload",
        secretKey: encryptSecret(secretKey),
        requestConfig: {
          allowHttp: false,
          httpMethod: "POST",
          contentType: "json",
          phoneFormat: "880",
          fieldMap: {
            to: "toUser",
            message: "messageContent",
            senderId: "callerID",
            apiKey: "apikey",
            secretKey: "secretkey",
          },
          extraParams: [{ key: "masking", value: "NOMASK" }],
          successCheck: { statusField: "Status", successValue: "0", errorField: "Text" },
        },
      }),
    );

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ Status: "0", Text: "ACCEPTD" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate(configuredRow({ status: "connected", authHeader: "payload" })),
    );

    const okRes = await request(app)
      .post(`${shopBase}/test`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ mobile: "01712345678", message: "Hello" });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://sms.provider.com/send");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBeUndefined();
    expect(init.headers["X-API-Key"]).toBeUndefined();
    expect(JSON.parse(String(init.body))).toEqual({
      toUser: "8801712345678",
      messageContent: "Hello",
      callerID: "PowerZenox",
      apikey: RAW_API_KEY,
      secretkey: secretKey,
      masking: "NOMASK",
    });

    const failFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ Status: "-1", Text: "Invalid Secret Key" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", failFetch);
    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate(configuredRow({ status: "error", authHeader: "payload" })),
    );

    const failRes = await request(app)
      .post(`${shopBase}/test`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ mobile: "01712345678", message: "Hello" });

    expect(failRes.status).toBe(200);
    expect(failRes.body.data.ok).toBe(false);
    expect(failRes.body.data.message).toContain("Invalid Secret Key");
    expect(JSON.stringify(failRes.body)).not.toContain(RAW_API_KEY);
    expect(JSON.stringify(failRes.body)).not.toContain(secretKey);
  });

  it("supports GET query and form-urlencoded modes and redacts secrets in GET failures", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(
      configuredRow({
        requestConfig: {
          allowHttp: false,
          httpMethod: "GET",
          contentType: "json",
          phoneFormat: "local",
          fieldMap: { to: "to", message: "text", senderId: "sender", apiKey: "key", secretKey: "secret" },
          extraParams: [],
          successCheck: { statusField: "", successValue: "", errorField: "" },
        },
      }),
    );
    const getFetch = vi.fn().mockResolvedValue(new Response("OK", { status: 200 }));
    vi.stubGlobal("fetch", getFetch);
    prismaMock.smsGatewayAccount.update.mockImplementation(mergedUpdate(configuredRow({ status: "connected" })));

    const getRes = await request(app)
      .post(`${shopBase}/test`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ mobile: "01712345678", message: "Hi" });
    expect(getRes.status).toBe(200);
    const [getUrl, getInit] = getFetch.mock.calls[0] ?? [];
    expect(String(getUrl)).toContain("to=01712345678");
    expect(String(getUrl)).toContain("text=Hi");
    expect(String(getUrl)).toContain("sender=PowerZenox");
    expect(getInit.method).toBe("GET");
    expect(getInit.body).toBeUndefined();

    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(
      configuredRow({
        authHeader: "payload",
        secretKey: encryptSecret("provider-secret-9999"),
        requestConfig: {
          allowHttp: false,
          httpMethod: "GET",
          contentType: "json",
          phoneFormat: "local",
          fieldMap: { to: "to", message: "text", senderId: "sender", apiKey: "key", secretKey: "secret" },
          extraParams: [],
          successCheck: { statusField: "", successValue: "", errorField: "" },
        },
      }),
    );
    const badGetFetch = vi.fn().mockResolvedValue(
      new Response(`bad key ${RAW_API_KEY} secret provider-secret-9999`, { status: 400 }),
    );
    vi.stubGlobal("fetch", badGetFetch);
    prismaMock.smsGatewayAccount.update.mockImplementation(mergedUpdate(configuredRow({ status: "error" })));
    const badGetRes = await request(app)
      .post(`${shopBase}/test`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ mobile: "01712345678", message: "Hi" });
    expect(badGetRes.status).toBe(200);
    expect(badGetRes.body.data.ok).toBe(false);
    expect(JSON.stringify(badGetRes.body)).not.toContain(RAW_API_KEY);
    expect(JSON.stringify(badGetRes.body)).not.toContain("provider-secret-9999");

    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(
      configuredRow({
        requestConfig: {
          allowHttp: false,
          httpMethod: "POST",
          contentType: "form",
          phoneFormat: "local",
          fieldMap: { to: "to", message: "message", senderId: "sender_id", apiKey: "api_key", secretKey: "secret_key" },
          extraParams: [],
          successCheck: { statusField: "", successValue: "", errorField: "" },
        },
      }),
    );
    const formFetch = vi.fn().mockResolvedValue(new Response("OK", { status: 200 }));
    vi.stubGlobal("fetch", formFetch);
    prismaMock.smsGatewayAccount.update.mockImplementation(mergedUpdate(configuredRow({ status: "connected" })));
    const formRes = await request(app)
      .post(`${shopBase}/test`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ mobile: "01712345678", message: "Hi form" });
    expect(formRes.status).toBe(200);
    const [, formInit] = formFetch.mock.calls[0] ?? [];
    expect(formInit.headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(String(formInit.body)).toContain("to=01712345678");
    expect(String(formInit.body)).toContain("message=Hi+form");
  });

  it("rejects disabling allowHttp when existing endpoint is http", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(
      gatewayRow({
        endpointUrl: "http://sms.provider.com:5683/sendtext",
        apiKey: encryptSecret(RAW_API_KEY),
        requestConfig: { allowHttp: true },
      }),
    );

    const res = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ requestConfig: { allowHttp: false } });

    expect(res.status).toBe(422);
    expect(res.body.errors.endpointUrl).toContain("public HTTPS host");
  });
  it("encrypts the API key on save and never returns the plaintext", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate(gatewayRow()),
    );

    const res = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        enabled: true,
        endpointUrl: "https://sms.provider.com/send",
        apiKey: RAW_API_KEY,
        senderId: "PowerZenox",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.hasApiKey).toBe(true);
    expect(res.body.data.apiKeyPreview).toBe("••••1234");
    expect(res.body.data.apiKey).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain(RAW_API_KEY);

    const updateArgs = prismaMock.smsGatewayAccount.update.mock.calls[0]?.[0];
    expect(updateArgs.data.apiKey).toBeTypeOf("string");
    expect(updateArgs.data.apiKey).not.toBe(RAW_API_KEY);
    expect(String(updateArgs.data.apiKey)).toMatch(/^v1:/);

    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "sms.gateway_update",
          shopId: 7,
        }),
      }),
    );
  });

  it("lets a super admin lock the gateway, then blocks shop writes but keeps toggle/test working", async () => {
    const lockedRow = configuredRow({ shopId: 5, isLocked: true });

    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(lockedRow);
    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate({ ...lockedRow, isLocked: true }),
    );

    const lockRes = await request(app)
      .patch(`${superBase}/lock`)
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ isLocked: true });

    expect(lockRes.status).toBe(200);
    expect(lockRes.body.data.isLocked).toBe(true);
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "sms.gateway_lock",
          shopId: 5,
        }),
      }),
    );

    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(lockedRow);

    const putRes = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ endpointUrl: "https://other.provider.com/send" });
    expect(putRes.status).toBe(423);
    expect(putRes.body.message).toBe(LOCK_MESSAGE);

    const deleteRes = await request(app)
      .delete(`${shopBase}/credentials`)
      .set("Cookie", cookieFor(shopAdmin.id));
    expect(deleteRes.status).toBe(423);
    expect(deleteRes.body.message).toBe(LOCK_MESSAGE);

    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate({ ...lockedRow, enabled: true }),
    );
    const toggleRes = await request(app)
      .patch(`${shopBase}/toggle`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ enabled: true });
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.data.enabled).toBe(true);

    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate({ ...lockedRow, status: "connected" }),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      ),
    );
    const testRes = await request(app)
      .post(`${shopBase}/test`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ mobile: "01712345678" });
    expect(testRes.status).toBe(200);
    expect(testRes.body.data.ok).toBe(true);
  });

  it("blocks shop users from the super-admin SMS lock route (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    const res = await request(app)
      .get(superBase)
      .set("Cookie", cookieFor(shopAdmin.id));

    expect(res.status).toBe(403);
    expect(prismaMock.smsGatewayAccount.upsert).not.toHaveBeenCalled();
  });

  it("sends a real POST with Bearer or X-API-Key and persists connected status", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    for (const authHeader of ["bearer", "x-api-key"] as const) {
      prismaMock.smsGatewayAccount.upsert.mockResolvedValue(
        configuredRow({ authHeader }),
      );
      prismaMock.smsGatewayAccount.update.mockImplementation(
        mergedUpdate(configuredRow({ authHeader, status: "connected" })),
      );

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );
      vi.stubGlobal("fetch", fetchMock);

      const res = await request(app)
        .post(`${shopBase}/test`)
        .set("Cookie", cookieFor(shopAdmin.id))
        .send({ mobile: "01712345678", message: "Power Zenox test" });

      expect(res.status).toBe(200);
      expect(res.body.data.ok).toBe(true);
      expect(res.body.data.account.status).toBe("connected");

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] ?? [];
      expect(url).toBe("https://sms.provider.com/send");
      expect(init).toMatchObject({
        method: "POST",
        redirect: "error",
      });
      expect(init.headers).toMatchObject({ Accept: "application/json" });
      if (authHeader === "x-api-key") {
        expect(init.headers).toMatchObject({ "X-API-Key": RAW_API_KEY });
        expect(init.headers.Authorization).toBeUndefined();
      } else {
        expect(init.headers).toMatchObject({
          Authorization: `Bearer ${RAW_API_KEY}`,
        });
        expect(init.headers["X-API-Key"]).toBeUndefined();
      }
      expect(JSON.parse(String(init.body))).toMatchObject({
        to: "01712345678",
        message: "Power Zenox test",
        sender_id: "PowerZenox",
      });

      expect(prismaMock.smsGatewayAccount.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "connected",
            statusMessage: null,
          }),
        }),
      );
      expect(JSON.stringify(res.body)).not.toContain(RAW_API_KEY);
    }
  });

  it("explains a raw fetch ECONNREFUSED instead of returning bare fetch failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(
        new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } }),
      ),
    );

    const result = await sendTestSms(configuredRow(), "01712345678", "Hello");

    expect(result.ok).toBe(false);
    expect(result.status).toBe("error");
    expect(result.message).toContain("Connection refused");
    expect(result.errorCode).toBe("CONNECTION_REFUSED");
    expect(result.message).not.toBe("fetch failed");
    expect(result.httpStatus).toBeNull();
    expect(result.responsePreview).toBeNull();
  });

  it("reports a blocked redirect with an actionable message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(
        new TypeError("fetch failed", { cause: new TypeError("redirect") }),
      ),
    );

    const result = await sendTestSms(configuredRow(), "01712345678", "Hello");

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("REDIRECT_BLOCKED");
    expect(result.message).toContain("redirect");
    expect(result.message).toContain("final direct endpoint URL");
  });

  it("flags HTTP 200 without success check as unverified and redacts secrets in the preview", async () => {
    const body = JSON.stringify({
      status: "failed",
      message: `Invalid ${RAW_API_KEY} / ${RAW_SECRET_KEY}`,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(body, { status: 200 })),
    );

    const result = await sendTestSms(
      configuredRow({
        authHeader: "payload",
        secretKey: encryptSecret(RAW_SECRET_KEY),
        requestConfig: {
          allowHttp: false,
          httpMethod: "POST",
          contentType: "json",
          phoneFormat: "local",
          fieldMap: {
            to: "to",
            message: "message",
            senderId: "sender_id",
            apiKey: "api_key",
            secretKey: "secret_key",
          },
          extraParams: [],
          successCheck: { statusField: "", successValue: "", errorField: "" },
        },
      }),
      "01712345678",
      "Hello",
    );

    expect(result.ok).toBe(true);
    expect(result.status).toBe("connected");
    expect(result.unverifiedSuccessCheck).toBe(true);
    expect(result.httpStatus).toBe(200);
    expect(result.errorCode).toBeNull();
    expect(result.message).toContain("no Success Check configured");
    expect(result.responsePreview).toContain("Invalid");
    expect(result.responsePreview).not.toContain(RAW_API_KEY);
    expect(result.responsePreview).not.toContain(RAW_SECRET_KEY);
  });

  it("rejects a failing success check on HTTP 200 with a redacted preview", async () => {
    const body = JSON.stringify({
      Status: "-1",
      Text: `Invalid key ${RAW_API_KEY} ${RAW_SECRET_KEY}`,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(body, { status: 200 })),
    );

    const result = await sendTestSms(
      configuredRow({
        authHeader: "payload",
        secretKey: encryptSecret(RAW_SECRET_KEY),
        requestConfig: {
          allowHttp: false,
          httpMethod: "POST",
          contentType: "json",
          phoneFormat: "local",
          fieldMap: {
            to: "to",
            message: "message",
            senderId: "sender_id",
            apiKey: "api_key",
            secretKey: "secret_key",
          },
          extraParams: [],
          successCheck: {
            statusField: "Status",
            successValue: "0",
            errorField: "Text",
          },
        },
      }),
      "01712345678",
      "Hello",
    );

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(200);
    expect(result.errorCode).toBe("SUCCESS_CHECK_MISMATCH");
    expect(result.message).toContain("Invalid key");
    expect(result.responsePreview).toContain("Invalid key");
    expect(result.responsePreview).not.toContain(RAW_API_KEY);
    expect(result.responsePreview).not.toContain(RAW_SECRET_KEY);
  });

  it("exposes diagnostics from the test endpoint", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.smsGatewayAccount.upsert.mockResolvedValue(configuredRow());
    prismaMock.smsGatewayAccount.update.mockImplementation(
      mergedUpdate(configuredRow({ status: "connected" })),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      ),
    );

    const res = await request(app)
      .post(`${shopBase}/test`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ mobile: "01712345678" });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      ok: true,
      httpStatus: 200,
      responsePreview: '{"ok":true}',
      errorCode: null,
      unverifiedSuccessCheck: true,
    });
  });
});

/** Helper for the private-resolution case. */
function detectHost(address: string, family: number): void {
  dnsMock.lookup.mockResolvedValue([{ address, family }]);
}
