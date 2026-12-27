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

type GatewayRow = {
  id: number;
  shopId: number;
  enabled: boolean;
  isLocked: boolean;
  endpointUrl: string | null;
  apiKey: string | null;
  senderId: string | null;
  authHeader: string;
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
    endpointUrl: null,
    apiKey: null,
    senderId: null,
    authHeader: "bearer",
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
    prismaMock.shop.findUnique.mockResolvedValue({ id: 5 });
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
});

/** Helper for the private-resolution case. */
function detectHost(address: string, family: number): void {
  dnsMock.lookup.mockResolvedValue([{ address, family }]);
}
