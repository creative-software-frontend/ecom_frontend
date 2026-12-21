import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  platformSmsConfig: { findUnique: vi.fn() },
  user: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  role: { findUnique: vi.fn() },
  shop: { create: vi.fn() },
  mobileVerification: {
    deleteMany: vi.fn(),
    updateMany: vi.fn(),
    create: vi.fn(),
    findFirst: vi.fn(),
  },
  $transaction: vi.fn(),
};

const sendTestSmsMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/smsGatewayTester.js", () => ({
  sendTestSms: (...args: unknown[]) => sendTestSmsMock(...args),
}));
vi.mock("../src/lib/auditLog.js", () => ({ logAudit: vi.fn() }));
vi.mock("../src/lib/shopSlug.js", () => ({
  generateShopSlug: vi.fn().mockResolvedValue("my-shop"),
  isShopSlugUniqueConflict: vi.fn().mockReturnValue(false),
}));
vi.mock("../src/lib/defaultLandingPage.js", () => ({
  createDefaultLandingPageInTx: vi.fn(),
}));
vi.mock("../src/lib/defaultShopCatalog.js", () => ({
  seedDefaultShopCatalogInTx: vi.fn(),
}));

const { app } = await import("../src/app.js");

const gatewayConfig = {
  enabled: true,
  endpointUrl: "https://sms.example.com/send",
  apiKey: "encrypted-key",
  secretKey: null,
  senderId: "DZKOM",
  authHeader: "payload",
  requestConfig: { mode: "json" },
  registerOtpEnabled: true,
  loginOtpEnabled: false,
};

function mockPolicy(overrides: Partial<typeof gatewayConfig> | null) {
  if (overrides === null) {
    prismaMock.platformSmsConfig.findUnique.mockResolvedValue(null);
    return;
  }
  prismaMock.platformSmsConfig.findUnique.mockResolvedValue({
    ...gatewayConfig,
    ...overrides,
  });
}

describe("Registration OTP policy + platform SMS gateway", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") {
        return (arg as (tx: typeof prismaMock) => Promise<unknown>)(prismaMock);
      }
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    });
    prismaMock.mobileVerification.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.mobileVerification.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.mobileVerification.create.mockResolvedValue({ id: 77 });
  });

  it("GET /api/auth/otp-policy returns only boolean flags (false/false when missing)", async () => {
    mockPolicy(null);

    const res = await request(app).get("/api/auth/otp-policy");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { registerOtpEnabled: false, loginOtpEnabled: false },
    });
    expect(res.body.data).not.toHaveProperty("endpointUrl");
    expect(res.body.data).not.toHaveProperty("apiKey");
    expect(res.body.data).not.toHaveProperty("status");
  });

  it("GET /api/auth/otp-policy returns false when gateway disabled", async () => {
    mockPolicy({ enabled: false, registerOtpEnabled: true, loginOtpEnabled: true });

    const res = await request(app).get("/api/auth/otp-policy");

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      registerOtpEnabled: false,
      loginOtpEnabled: false,
    });
  });

  it("request-code returns 409 when registerOtpEnabled is false", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    mockPolicy({ registerOtpEnabled: false });

    const res = await request(app)
      .post("/api/auth/register/mobile/request-code")
      .send({ email: "new@example.com", mobile: "01700000000" });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/not currently enabled/i);
    expect(sendTestSmsMock).not.toHaveBeenCalled();
    expect(prismaMock.mobileVerification.create).not.toHaveBeenCalled();
  });

  it("request-code sends SMS via sendTestSms and returns 201 without developmentCode", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    mockPolicy({ registerOtpEnabled: true });
    sendTestSmsMock.mockResolvedValue({ ok: true, status: "connected" });

    const res = await request(app)
      .post("/api/auth/register/mobile/request-code")
      .send({ email: "new@example.com", mobile: "01700000000" });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ expiresInSeconds: 600 });
    expect(res.body.data).not.toHaveProperty("developmentCode");
    expect(sendTestSmsMock).toHaveBeenCalledTimes(1);
    const args = sendTestSmsMock.mock.calls[0] as unknown[];
    expect(args[1]).toBe("01700000000");
    expect(String(args[2])).toContain("DZKOM registration verification code");
    expect(String(args[2])).not.toContain("undefined");
  });

  it("request-code returns 502 and invalidates challenge when sendTestSms fails", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    mockPolicy({ registerOtpEnabled: true });
    prismaMock.mobileVerification.create.mockResolvedValue({ id: 99 });
    sendTestSmsMock.mockResolvedValue({ ok: false, status: "error", errorCode: "HTTP_500" });

    const res = await request(app)
      .post("/api/auth/register/mobile/request-code")
      .send({ email: "new@example.com", mobile: "01700000000" });

    expect(res.status).toBe(502);
    expect(res.body.message).toMatch(/unable to send verification code/i);
    expect(res.body).not.toHaveProperty("developmentCode");
    expect(prismaMock.mobileVerification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 99, purpose: "register", consumedAt: null, verifiedAt: null },
        data: expect.objectContaining({ consumedAt: expect.any(Date) }),
      }),
    );
  });

  it("register rejects missing verificationToken when registerOtpEnabled is true", async () => {
    mockPolicy({ registerOtpEnabled: true });
    prismaMock.user.findFirst.mockResolvedValue(null);
    prismaMock.role.findUnique.mockResolvedValue({ id: 3, name: "shop_admin", scope: "shop" });

    const res = await request(app).post("/api/auth/register").send({
      shopName: "My Shop",
      name: "Owner",
      email: "owner@example.com",
      mobile: "01700000000",
      password: "password123",
    });

    expect(res.status).toBe(422);
    expect(res.body.errors?.mobile).toMatch(/verify your mobile number/i);
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it("register succeeds and consumes token when registerOtpEnabled is true and token valid", async () => {
    mockPolicy({ registerOtpEnabled: true });
    prismaMock.user.findFirst.mockResolvedValue(null);
    prismaMock.role.findUnique.mockResolvedValue({ id: 3, name: "shop_admin", scope: "shop" });
    prismaMock.mobileVerification.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.shop.create.mockResolvedValue({ id: 5, name: "My Shop", slug: "my-shop" });
    prismaMock.user.create.mockResolvedValue({
      id: 10,
      email: "owner@example.com",
      name: "Owner",
      roleId: 3,
      shopId: 5,
      status: "inactive",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      role: { id: 3, name: "shop_admin", displayName: "Shop Admin", permissions: {} },
      shop: {
        id: 5,
        name: "My Shop",
        slug: "my-shop",
        status: "inactive",
        accountBalance: 0,
        smsBalance: 0,
        orderFee: 2,
      },
    });

    const res = await request(app).post("/api/auth/register").send({
      shopName: "My Shop",
      name: "Owner",
      email: "owner@example.com",
      mobile: "01700000000",
      password: "password123",
      verificationToken: "a".repeat(40),
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(prismaMock.mobileVerification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          mobile: "01700000000",
          verifiedAt: { not: null },
          consumedAt: null,
        }),
      }),
    );
  });

  it("register allows registration without token when registerOtpEnabled is false", async () => {
    mockPolicy({ registerOtpEnabled: false });
    prismaMock.user.findFirst.mockResolvedValue(null);
    prismaMock.role.findUnique.mockResolvedValue({ id: 3, name: "shop_admin", scope: "shop" });
    prismaMock.shop.create.mockResolvedValue({ id: 6, name: "My Shop 2", slug: "my-shop-2" });
    prismaMock.user.create.mockResolvedValue({
      id: 11,
      email: "owner2@example.com",
      name: "Owner",
      roleId: 3,
      shopId: 6,
      status: "inactive",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      role: { id: 3, name: "shop_admin", displayName: "Shop Admin", permissions: {} },
      shop: {
        id: 6,
        name: "My Shop 2",
        slug: "my-shop-2",
        status: "inactive",
        accountBalance: 0,
        smsBalance: 0,
        orderFee: 2,
      },
    });

    const res = await request(app).post("/api/auth/register").send({
      shopName: "My Shop 2",
      name: "Owner",
      email: "owner2@example.com",
      mobile: "01700000001",
      password: "password123",
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    // No OTP verification consume should happen when policy is off
    expect(prismaMock.mobileVerification.updateMany).not.toHaveBeenCalled();
  });
});
