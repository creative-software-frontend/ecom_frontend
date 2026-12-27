import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/config/env.js", () => ({
  JWT_SECRET: "test-jwt-secret-must-be-at-least-32-characters-long",
  IS_PRODUCTION: true,
  CORS_ORIGINS: ["http://localhost:5173"],
  TRUST_PROXY: false,
}));

vi.mock("../src/middleware/loginRateLimit.js", () => {
  const passThrough = (
    _req: unknown,
    _res: unknown,
    next: () => void,
  ): void => next();
  return {
    loginRateLimit: passThrough,
    registrationRateLimit: passThrough,
  };
});

vi.mock("../src/middleware/mobileVerificationRateLimit.js", () => {
  const passThrough = (
    _req: unknown,
    _res: unknown,
    next: () => void,
  ): void => next();
  return {
    registrationOtpRequestRateLimit: passThrough,
    registrationOtpVerifyRateLimit: passThrough,
    loginOtpRequestRateLimit: passThrough,
    loginOtpVerifyRateLimit: passThrough,
  };
});

const prismaMock = {
  platformSmsConfig: { findUnique: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn() },
  refreshToken: { create: vi.fn() },
  mobileVerification: {
    findFirst: vi.fn(),
    deleteMany: vi.fn(),
    updateMany: vi.fn(),
    create: vi.fn(),
  },
  $transaction: vi.fn(),
};

const logAuditMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/auditLog.js", () => ({
  logAudit: (...args: unknown[]) => logAuditMock(...args),
}));

const { app } = await import("../src/app.js");

const PASSWORD = "TestPassword123";
let passwordHash = "";

const superAdminUser = {
  id: 1,
  email: "admin@example.com",
  name: "Super Admin",
  passwordHash: "",
  status: "active",
  shopId: null,
  roleId: 1,
  mobile: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  role: {
    id: 1,
    name: "super_admin",
    displayName: "Super Admin",
    permissions: {},
  },
  shop: null,
};

const shopAdminUser = {
  id: 10,
  email: "owner@shop42.com",
  name: "Shop Owner",
  passwordHash: "",
  status: "active",
  shopId: 42,
  roleId: 2,
  mobile: "01700000000",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  role: {
    id: 2,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { orders: ["read"] },
  },
  shop: {
    id: 42,
    name: "Shop 42",
    slug: "shop-42",
    status: "active",
    accountBalance: "0.00",
    smsBalance: "0.00",
    orderFee: "2.00",
  },
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

function findAdminCookie(
  value: string | string[] | undefined,
): string | undefined {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return values.find((cookie) => cookie.startsWith("admin_token="));
}

beforeEach(async () => {
  vi.clearAllMocks();
  if (!passwordHash) {
    passwordHash = await bcrypt.hash(PASSWORD, 4);
  }
  superAdminUser.passwordHash = passwordHash;
  shopAdminUser.passwordHash = passwordHash;

  prismaMock.user.findUnique.mockResolvedValue(null);
  prismaMock.user.update.mockResolvedValue({});
  prismaMock.refreshToken.create.mockResolvedValue({});
  logAuditMock.mockResolvedValue(undefined);
});

describe("Auth scope separation (password login)", () => {
  it("rejects super_admin on POST /api/auth/login with generic 401 and no session side effects", async () => {
    prismaMock.user.findUnique.mockResolvedValue(clone(superAdminUser));

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: superAdminUser.email, password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      message: "Invalid email or password",
    });
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
    expect(logAuditMock).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("allows active shop user on POST /api/auth/login and sets cookie", async () => {
    prismaMock.user.findUnique.mockResolvedValue(clone(shopAdminUser));

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: shopAdminUser.email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data?.shopId).toBe(42);
    expect(findAdminCookie(res.headers["set-cookie"])).toBeDefined();
  });

  it("allows active super_admin on POST /api/auth/admin/login and sets cookie", async () => {
    prismaMock.user.findUnique.mockResolvedValue(clone(superAdminUser));

    const res = await request(app)
      .post("/api/auth/admin/login")
      .send({ email: superAdminUser.email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data?.role).toBe("super_admin");
    expect(findAdminCookie(res.headers["set-cookie"])).toBeDefined();
  });

  it("rejects active shop user on POST /api/auth/admin/login with generic 401 and no session side effects", async () => {
    prismaMock.user.findUnique.mockResolvedValue(clone(shopAdminUser));

    const res = await request(app)
      .post("/api/auth/admin/login")
      .send({ email: shopAdminUser.email, password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      message: "Invalid email or password",
    });
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
    expect(logAuditMock).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("rejects platform login for shopId null but non-super_admin role", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...clone(superAdminUser),
      role: { id: 9, name: "staff", displayName: "Staff", permissions: {} },
    });

    const res = await request(app)
      .post("/api/auth/admin/login")
      .send({ email: superAdminUser.email, password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      message: "Invalid email or password",
    });
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
  });

  it("rejects platform login for super_admin role but non-null shopId", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...clone(shopAdminUser),
      role: {
        id: 1,
        name: "super_admin",
        displayName: "Super Admin",
        permissions: {},
      },
      shopId: 42,
    });

    const res = await request(app)
      .post("/api/auth/admin/login")
      .send({ email: shopAdminUser.email, password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      message: "Invalid email or password",
    });
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
  });

  it("rejects wrong password on POST /api/auth/admin/login with 401 and no cookie", async () => {
    prismaMock.user.findUnique.mockResolvedValue(clone(superAdminUser));

    const res = await request(app)
      .post("/api/auth/admin/login")
      .send({ email: superAdminUser.email, password: "WrongPassword123" });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      message: "Invalid email or password",
    });
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
  });

  it("returns 403 for inactive super_admin on the correct platform endpoint", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...clone(superAdminUser),
      status: "inactive",
    });

    const res = await request(app)
      .post("/api/auth/admin/login")
      .send({ email: superAdminUser.email, password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      success: false,
      message: "Your account is inactive.",
    });
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
  });

  it("returns 401 (not 403) for inactive super_admin on the shop endpoint to avoid scope leak", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...clone(superAdminUser),
      status: "inactive",
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: superAdminUser.email, password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      message: "Invalid email or password",
    });
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
  });
});
