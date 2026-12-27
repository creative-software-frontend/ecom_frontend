import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  platformSmsConfig: {
    upsert: vi.fn(),
    update: vi.fn(),
  },
  // The platform test endpoint must never write into the shop-scoped table.
  smsLog: { create: vi.fn() },
  auditLog: { create: vi.fn() },
};

const dnsMock = { lookup: vi.fn() };

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("node:dns/promises", () => ({ lookup: dnsMock.lookup }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { decryptSecret, encryptSecret } = await import("../src/lib/crypto.js");

type PlatformSmsRow = {
  id: number;
  enabled: boolean;
  endpointUrl: string | null;
  apiKey: string | null;
  secretKey: string | null;
  senderId: string | null;
  authHeader: string;
  requestConfig: unknown;
  status: string;
  statusMessage: string | null;
  testedAt: Date | null;
  registerOtpEnabled: boolean;
  loginOtpEnabled: boolean;
  shopSmsEnabled: boolean;
  smsRatePerPart: number;
  createdAt: Date;
  updatedAt: Date;
};

function platformRow(overrides: Partial<PlatformSmsRow> = {}): PlatformSmsRow {
  return {
    id: 1,
    enabled: false,
    endpointUrl: null,
    apiKey: null,
    secretKey: null,
    senderId: null,
    authHeader: "bearer",
    requestConfig: null,
    status: "not_connected",
    statusMessage: null,
    testedAt: null,
    registerOtpEnabled: false,
    loginOtpEnabled: false,
    shopSmsEnabled: false,
    smsRatePerPart: 0.5,
    createdAt: new Date("2026-12-21T00:00:00.000Z"),
    updatedAt: new Date("2026-12-21T00:00:00.000Z"),
    ...overrides,
  };
}

function mergedUpdate(base: PlatformSmsRow) {
  return ({ data }: { data: Partial<PlatformSmsRow> }): PlatformSmsRow => ({
    ...base,
    ...data,
    updatedAt: new Date("2026-12-21T01:00:00.000Z"),
  });
}

function cookieFor(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const superAdmin = {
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

const shopAdmin = {
  id: 2,
  email: "shop@example.com",
  name: "Shop Admin",
  status: "active",
  shopId: 42,
  roleId: 2,
  role: {
    id: 2,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { settings: ["read", "update", "delete"] },
  },
  shop: { id: 42, name: "Shop 42", slug: "shop-42", status: "active" },
};

const RAW_API_KEY = "super-secret-live-key-1234";
const RAW_SECRET_KEY = "provider-secret-9999";
const BASE = "/api/admin/super/sms-gateway";

function configuredRow(
  overrides: Partial<PlatformSmsRow> = {},
): PlatformSmsRow {
  return platformRow({
    endpointUrl: "https://sms.provider.com/send",
    apiKey: encryptSecret(RAW_API_KEY),
    status: "ready",
    ...overrides,
  });
}

describe("Platform SMS gateway (Super Admin)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.platformSmsConfig.upsert.mockResolvedValue(platformRow());
    prismaMock.platformSmsConfig.update.mockImplementation(
      mergedUpdate(platformRow()),
    );
    dnsMock.lookup.mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("blocks shop admins from every platform SMS endpoint (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const cookie = cookieFor(shopAdmin.id);

    const responses = [
      await request(app).get(BASE).set("Cookie", cookie),
      await request(app)
        .put(BASE)
        .set("Cookie", cookie)
        .send({ endpointUrl: "https://sms.provider.com/send" }),
      await request(app)
        .patch(`${BASE}/toggle`)
        .set("Cookie", cookie)
        .send({ enabled: false }),
      await request(app)
        .patch(`${BASE}/otp-settings`)
        .set("Cookie", cookie)
        .send({ loginOtpEnabled: true }),
      await request(app)
        .post(`${BASE}/test`)
        .set("Cookie", cookie)
        .send({ mobile: "01712345678" }),
      await request(app).delete(BASE).set("Cookie", cookie),
    ];

    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    }
    expect(prismaMock.platformSmsConfig.upsert).not.toHaveBeenCalled();
  });

  it("returns masked previews and never raw or encrypted secrets", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const encryptedApiKey = encryptSecret(RAW_API_KEY);
    const encryptedSecretKey = encryptSecret(RAW_SECRET_KEY);
    prismaMock.platformSmsConfig.upsert.mockResolvedValue(
      configuredRow({
        enabled: true,
        secretKey: encryptedSecretKey,
      }),
    );

    const res = await request(app)
      .get(BASE)
      .set("Cookie", cookieFor(superAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      hasApiKey: true,
      apiKeyPreview: "••••1234",
      hasSecretKey: true,
      secretKeyPreview: "••••9999",
      enabled: true,
    });
    expect(res.body.data).not.toHaveProperty("apiKey");
    expect(res.body.data).not.toHaveProperty("secretKey");
    const body = JSON.stringify(res.body);
    expect(body).not.toContain(RAW_API_KEY);
    expect(body).not.toContain(RAW_SECRET_KEY);
    expect(body).not.toContain(encryptedApiKey);
    expect(body).not.toContain(encryptedSecretKey);
  });

  it("rejects private and IP-literal endpoint URLs (422)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    for (const endpointUrl of [
      "https://127.0.0.1/send",
      "https://10.0.0.5/send",
      "https://169.254.169.254/send",
    ]) {
      const res = await request(app)
        .put(BASE)
        .set("Cookie", cookieFor(superAdmin.id))
        .send({ endpointUrl });

      expect(res.status).toBe(422);
      expect(res.body.errors.endpointUrl).toContain("public HTTPS host");
    }
    expect(prismaMock.platformSmsConfig.update).not.toHaveBeenCalled();
  });

  it("encrypts credentials on save and blocks enabling an unconfigured gateway (422)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const cookie = cookieFor(superAdmin.id);

    const blocked = await request(app)
      .put(BASE)
      .set("Cookie", cookie)
      .send({ enabled: true });
    expect(blocked.status).toBe(422);
    expect(blocked.body.errors.enabled).toContain("Configure the platform gateway");

    const saved = await request(app)
      .put(BASE)
      .set("Cookie", cookie)
      .send({
        endpointUrl: "https://sms.provider.com/send",
        apiKey: RAW_API_KEY,
        secretKey: RAW_SECRET_KEY,
      });

    expect(saved.status).toBe(200);
    expect(saved.body.data.status).toBe("ready");
    expect(saved.body.data.apiKeyPreview).toBe("••••1234");

    const updateCall = prismaMock.platformSmsConfig.update.mock.calls[0][0];
    expect(updateCall.data.apiKey).toMatch(/^v1:/);
    expect(updateCall.data.secretKey).toMatch(/^v1:/);
    expect(updateCall.data.apiKey).not.toContain(RAW_API_KEY);
    expect(decryptSecret(updateCall.data.apiKey)).toBe(RAW_API_KEY);
    expect(decryptSecret(updateCall.data.secretKey)).toBe(RAW_SECRET_KEY);
  });

  it("blocks OTP toggles while the gateway is disabled or unconfigured, and allows them when ready", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const cookie = cookieFor(superAdmin.id);

    prismaMock.platformSmsConfig.upsert.mockResolvedValue(
      configuredRow({ enabled: false }),
    );
    const disabled = await request(app)
      .patch(`${BASE}/otp-settings`)
      .set("Cookie", cookie)
      .send({ registerOtpEnabled: true });
    expect(disabled.status).toBe(422);
    expect(disabled.body.errors.registerOtpEnabled).toContain(
      "Enable the configured platform SMS gateway",
    );

    const unconfigured = platformRow({ enabled: true });
    prismaMock.platformSmsConfig.upsert.mockResolvedValue(unconfigured);
    const noCredentials = await request(app)
      .patch(`${BASE}/otp-settings`)
      .set("Cookie", cookie)
      .send({ loginOtpEnabled: true });
    expect(noCredentials.status).toBe(422);
    expect(noCredentials.body.errors.loginOtpEnabled).toBeDefined();

    const ready = configuredRow({ enabled: true });
    prismaMock.platformSmsConfig.upsert.mockResolvedValue(ready);
    prismaMock.platformSmsConfig.update.mockImplementation(mergedUpdate(ready));
    const allowed = await request(app)
      .patch(`${BASE}/otp-settings`)
      .set("Cookie", cookie)
      .send({ registerOtpEnabled: true, loginOtpEnabled: true });
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.registerOtpEnabled).toBe(true);
    expect(allowed.body.data.loginOtpEnabled).toBe(true);
  });

  it("auto-resets both OTP toggles on disable and disconnect", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const cookie = cookieFor(superAdmin.id);
    const live = configuredRow({
      enabled: true,
      registerOtpEnabled: true,
      loginOtpEnabled: true,
    });
    prismaMock.platformSmsConfig.upsert.mockResolvedValue(live);
    prismaMock.platformSmsConfig.update.mockImplementation(mergedUpdate(live));

    const disabled = await request(app)
      .patch(`${BASE}/toggle`)
      .set("Cookie", cookie)
      .send({ enabled: false });
    expect(disabled.status).toBe(200);
    expect(disabled.body.data.enabled).toBe(false);
    expect(disabled.body.data.registerOtpEnabled).toBe(false);
    expect(disabled.body.data.loginOtpEnabled).toBe(false);

    const updateOnDisable = prismaMock.platformSmsConfig.update.mock.calls[0][0];
    expect(updateOnDisable.data.registerOtpEnabled).toBe(false);
    expect(updateOnDisable.data.loginOtpEnabled).toBe(false);

    const disconnected = await request(app).delete(BASE).set("Cookie", cookie);
    expect(disconnected.status).toBe(200);
    expect(disconnected.body.data.status).toBe("not_connected");
    expect(disconnected.body.data.hasApiKey).toBe(false);
    expect(disconnected.body.data.registerOtpEnabled).toBe(false);
    expect(disconnected.body.data.loginOtpEnabled).toBe(false);

    const updateOnDelete = prismaMock.platformSmsConfig.update.mock.calls[1][0];
    expect(updateOnDelete.data).toMatchObject({
      enabled: false,
      status: "not_connected",
      statusMessage: null,
      testedAt: null,
      registerOtpEnabled: false,
      loginOtpEnabled: false,
    });
  });

  it("forwards redacted test diagnostics and updates status without writing smsLog", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const live = configuredRow({ enabled: true });
    prismaMock.platformSmsConfig.upsert.mockResolvedValue(live);
    prismaMock.platformSmsConfig.update.mockImplementation(mergedUpdate(live));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ message: `Invalid key ${RAW_API_KEY}` }),
          { status: 400 },
        ),
      ),
    );

    const res = await request(app)
      .post(`${BASE}/test`)
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ mobile: "01712345678" });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      ok: false,
      httpStatus: 400,
      errorCode: "HTTP_400",
      unverifiedSuccessCheck: false,
    });
    expect(res.body.data.responsePreview).not.toContain(RAW_API_KEY);
    expect(res.body.data.account.status).toBe("error");
    expect(res.body.data.account.testedAt).not.toBeNull();
    expect(res.body.data.account.statusMessage).not.toContain(RAW_API_KEY);

    const updateCall = prismaMock.platformSmsConfig.update.mock.calls[0][0];
    expect(updateCall.data.status).toBe("error");
    expect(updateCall.data.testedAt).toBeInstanceOf(Date);
    expect(prismaMock.smsLog.create).not.toHaveBeenCalled();
  });

  it("records audits against the platform singleton with a null shop scope", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const live = configuredRow({ enabled: true });
    prismaMock.platformSmsConfig.upsert.mockResolvedValue(live);
    prismaMock.platformSmsConfig.update.mockImplementation(mergedUpdate(live));

    await request(app)
      .patch(`${BASE}/toggle`)
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ enabled: false });

    await new Promise((resolve) => setImmediate(resolve));

    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "sms.gateway_toggle",
          entityType: "platform_sms_config",
          entityId: "1",
          shopId: null,
        }),
      }),
    );
  });
});
