import { createHmac } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/config/env.js", () => ({
  JWT_SECRET: "test-jwt-secret-must-be-at-least-32-characters-long",
  IS_PRODUCTION: true,
  CORS_ORIGINS: ["http://localhost:5173"],
  TRUST_PROXY: false,
}));

// Rate limiting is exercised in isolation from the controller behaviour here.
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

type VerificationRow = {
  id: number;
  mobile: string;
  purpose: string;
  codeHash: string;
  verificationTokenHash: string | null;
  attempts: number;
  expiresAt: Date;
  verifiedAt: Date | null;
  consumedAt: Date | null;
  createdAt: Date;
};

type UpdateWhere = {
  id?: number;
  mobile?: string;
  purpose?: string;
  verifiedAt?: Date | null;
  consumedAt?: Date | null;
  attempts?: { lt: number };
  expiresAt?: { gt: Date; lt?: Date };
  verificationTokenHash?: string;
};

type UpdateData = {
  verifiedAt?: Date;
  consumedAt?: Date;
  attempts?: { increment: number };
  verificationTokenHash?: string;
};

const verifications: VerificationRow[] = [];
let nextVerificationId = 1;

const prismaMock = {
  platformSmsConfig: { findUnique: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn() },
  mobileVerification: {
    findFirst: vi.fn(),
    deleteMany: vi.fn(),
    updateMany: vi.fn(),
    create: vi.fn(),
  },
  refreshToken: { create: vi.fn() },
  $transaction: vi.fn(),
};

const sendTestSmsMock = vi.fn();
const logAuditMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/smsGatewayTester.js", () => ({
  sendTestSms: (...args: unknown[]) => sendTestSmsMock(...args),
}));
vi.mock("../src/lib/auditLog.js", () => ({
  logAudit: (...args: unknown[]) => logAuditMock(...args),
}));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

const MOBILE = "01700000000";

const activeUser = {
  id: 10,
  email: "owner@shop42.com",
  name: "Shop Owner",
  passwordHash: "hashed",
  status: "active",
  shopId: 42,
  roleId: 3,
  mobile: MOBILE,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { orders: ["read"] },
  },
  shop: {
    id: 42,
    name: "Shop 42",
    slug: "shop-42",
    status: "active",
    accountBalance: "1250.50",
    smsBalance: "80.25",
    orderFee: "2.00",
  },
};

let currentUser: typeof activeUser | null = structuredClone(activeUser);

const gatewayConfig = {
  enabled: true,
  endpointUrl: "https://sms.example.com/send",
  apiKey: "encrypted-key",
  secretKey: null,
  senderId: "DZKOM",
  authHeader: "payload",
  requestConfig: { mode: "json" },
  registerOtpEnabled: false,
  loginOtpEnabled: true,
};

const GENERIC_RESPONSE = {
  success: true,
  data: {
    expiresInSeconds: 300,
    message:
      "If an active shop account uses this mobile number, a login code has been sent.",
  },
};

function mockPolicy(overrides: Partial<typeof gatewayConfig> | null = {}) {
  if (overrides === null) {
    prismaMock.platformSmsConfig.findUnique.mockResolvedValue(null);
    return;
  }
  prismaMock.platformSmsConfig.findUnique.mockResolvedValue({
    ...gatewayConfig,
    ...overrides,
  });
}

function hashFor(domain: string, code: string): string {
  return createHmac("sha256", JWT_SECRET)
    .update(`${domain}:${code}`)
    .digest("hex");
}

function smsCode(): string {
  const call = sendTestSmsMock.mock.calls[0] as unknown[] | undefined;
  const match = /code is (\d{6})\./.exec(String(call?.[2] ?? ""));
  if (!match?.[1]) throw new Error("SMS body did not contain a 6-digit code");
  return match[1];
}

function onlyChallenge(): VerificationRow {
  const challenge = verifications[0];
  if (!challenge) throw new Error("No verification challenge was created");
  return challenge;
}

function addRegisterChallenge(code: string): void {
  verifications.push({
    id: nextVerificationId++,
    mobile: MOBILE,
    purpose: "register",
    codeHash: hashFor("mobile-otp", code),
    verificationTokenHash: null,
    attempts: 0,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    verifiedAt: null,
    consumedAt: null,
    createdAt: new Date(),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  verifications.length = 0;
  nextVerificationId = 1;
  currentUser = structuredClone(activeUser);
  mockPolicy({});
  sendTestSmsMock.mockResolvedValue({ ok: true, status: "connected" });

  prismaMock.$transaction.mockImplementation(
    async (callback: (tx: typeof prismaMock) => Promise<unknown>) =>
      callback(prismaMock),
  );
  prismaMock.user.update.mockResolvedValue({});
  prismaMock.user.findUnique.mockImplementation(
    async (args: { where: { mobile?: string } }) => {
      if (
        args.where.mobile !== undefined &&
        currentUser?.mobile !== args.where.mobile
      ) {
        return null;
      }
      return currentUser === null ? null : structuredClone(currentUser);
    },
  );

  prismaMock.mobileVerification.findFirst.mockImplementation(
    async (args: {
      where: {
        mobile?: string;
        purpose?: string;
        verifiedAt?: Date | null;
        consumedAt?: Date | null;
        expiresAt?: { gt: Date };
      };
      orderBy?: { createdAt: "desc" };
    }) => {
      const matches = verifications
        .filter((row) => {
          const where = args.where;
          if (where.mobile !== undefined && row.mobile !== where.mobile) {
            return false;
          }
          if (where.purpose !== undefined && row.purpose !== where.purpose) {
            return false;
          }
          if (
            where.verifiedAt !== undefined &&
            row.verifiedAt !== where.verifiedAt
          ) {
            return false;
          }
          if (
            where.consumedAt !== undefined &&
            row.consumedAt !== where.consumedAt
          ) {
            return false;
          }
          if (
            where.expiresAt !== undefined &&
            row.expiresAt.getTime() <= where.expiresAt.gt.getTime()
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const first = matches[0];
      return first === undefined ? null : structuredClone(first);
    },
  );

  prismaMock.mobileVerification.deleteMany.mockImplementation(
    async (args: { where: { expiresAt: { lt: Date } } }) => {
      const before = verifications.length;
      for (let index = verifications.length - 1; index >= 0; index -= 1) {
        const row = verifications[index];
        if (row && row.expiresAt.getTime() < args.where.expiresAt.lt.getTime()) {
          verifications.splice(index, 1);
        }
      }
      return { count: before - verifications.length };
    },
  );

  prismaMock.mobileVerification.updateMany.mockImplementation(
    async (args: { where: UpdateWhere; data: UpdateData }) => {
      let count = 0;
      for (const row of verifications) {
        const where = args.where;
        if (where.id !== undefined && row.id !== where.id) continue;
        if (where.mobile !== undefined && row.mobile !== where.mobile) continue;
        if (where.purpose !== undefined && row.purpose !== where.purpose) {
          continue;
        }
        if (
          where.verifiedAt !== undefined &&
          row.verifiedAt !== where.verifiedAt
        ) {
          continue;
        }
        if (
          where.consumedAt !== undefined &&
          row.consumedAt !== where.consumedAt
        ) {
          continue;
        }
        if (
          where.attempts !== undefined &&
          row.attempts >= where.attempts.lt
        ) {
          continue;
        }
        if (
          where.expiresAt !== undefined &&
          row.expiresAt.getTime() <= where.expiresAt.gt.getTime()
        ) {
          continue;
        }
        if (
          where.verificationTokenHash !== undefined &&
          row.verificationTokenHash !== where.verificationTokenHash
        ) {
          continue;
        }

        if (args.data.consumedAt !== undefined) {
          row.consumedAt = args.data.consumedAt;
        }
        if (args.data.verifiedAt !== undefined) {
          row.verifiedAt = args.data.verifiedAt;
        }
        if (args.data.attempts !== undefined) {
          row.attempts += args.data.attempts.increment;
        }
        if (args.data.verificationTokenHash !== undefined) {
          row.verificationTokenHash = args.data.verificationTokenHash;
        }
        count += 1;
      }
      return { count };
    },
  );

  prismaMock.mobileVerification.create.mockImplementation(
    async (args: {
      data: {
        mobile: string;
        purpose: string;
        codeHash: string;
        expiresAt: Date;
      };
    }) => {
      const row: VerificationRow = {
        id: nextVerificationId++,
        mobile: args.data.mobile,
        purpose: args.data.purpose,
        codeHash: args.data.codeHash,
        verificationTokenHash: null,
        attempts: 0,
        expiresAt: args.data.expiresAt,
        verifiedAt: null,
        consumedAt: null,
        createdAt: new Date(),
      };
      verifications.push(row);
      return { id: row.id };
    },
  );

  prismaMock.refreshToken.create.mockImplementation(
    async (args: { data: Record<string, unknown> }) => ({
      id: 1,
      ...args.data,
    }),
  );
});

async function requestCode(mobile = MOBILE) {
  return request(app)
    .post("/api/auth/login/otp/request-code")
    .set("Origin", "http://localhost:5173")
    .send({ mobile });
}

async function verifyCode(body: {
  mobile: string;
  code: string;
  clientType?: string;
  deviceName?: string;
}) {
  return request(app)
    .post("/api/auth/login/otp/verify-code")
    .set("Origin", "http://localhost:5173")
    .send(body);
}

describe("Passwordless shop login OTP", () => {
  it("returns 409 for both endpoints when loginOtpEnabled is false", async () => {
    mockPolicy({ loginOtpEnabled: false });

    const requested = await requestCode();
    const verified = await verifyCode({ mobile: MOBILE, code: "123456" });

    for (const res of [requested, verified]) {
      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        success: false,
        message: "Mobile OTP login is not currently enabled.",
      });
    }
    expect(sendTestSmsMock).not.toHaveBeenCalled();
    expect(verifications).toHaveLength(0);
  });

  it("unknown mobile returns the generic 200 with no SMS and no challenge", async () => {
    currentUser = null;

    const res = await requestCode();

    expect(res.status).toBe(200);
    expect(res.body).toEqual(GENERIC_RESPONSE);
    expect(sendTestSmsMock).not.toHaveBeenCalled();
    expect(verifications).toHaveLength(0);
  });

  it("Super Admin mobile (shopId null) never receives a login code", async () => {
    currentUser = {
      ...structuredClone(activeUser),
      mobile: "01800000000",
      shopId: null,
      shop: null,
      role: { ...activeUser.role, id: 1, name: "super_admin" },
    };

    const res = await requestCode("01800000000");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(GENERIC_RESPONSE);
    expect(sendTestSmsMock).not.toHaveBeenCalled();
    expect(verifications).toHaveLength(0);
  });

  it("inactive user and inactive shop return the generic 200 without SMS", async () => {
    currentUser = { ...structuredClone(activeUser), status: "inactive" };
    const inactiveUser = await requestCode();
    currentUser = {
      ...structuredClone(activeUser),
      shop: { ...activeUser.shop, status: "inactive" },
    };
    const inactiveShop = await requestCode();

    expect(inactiveUser.status).toBe(200);
    expect(inactiveUser.body).toEqual(GENERIC_RESPONSE);
    expect(inactiveShop.status).toBe(200);
    expect(inactiveShop.body).toEqual(GENERIC_RESPONSE);
    expect(sendTestSmsMock).not.toHaveBeenCalled();
    expect(verifications).toHaveLength(0);
  });

  it("active shop user gets a login OTP sent with purpose login and 5m expiry", async () => {
    const res = await requestCode();

    expect(res.status).toBe(200);
    expect(res.body).toEqual(GENERIC_RESPONSE);
    expect(sendTestSmsMock).toHaveBeenCalledTimes(1);
    const call = sendTestSmsMock.mock.calls[0] as unknown[];
    expect(call[1]).toBe(MOBILE);
    expect(String(call[2])).toContain(
      "Your DZKOM login verification code is",
    );
    expect(String(call[2])).not.toContain("registration");
    expect(String(res.body)).not.toContain(smsCode());

    const challenge = onlyChallenge();
    expect(challenge.purpose).toBe("login");
    expect(challenge.codeHash).toBe(hashFor("login-otp", smsCode()));
    const lifetimeMs =
      challenge.expiresAt.getTime() - challenge.createdAt.getTime();
    expect(lifetimeMs).toBeGreaterThanOrEqual(5 * 60 * 1000 - 1000);
    expect(lifetimeMs).toBeLessThanOrEqual(5 * 60 * 1000);
    expect(challenge.consumedAt).toBeNull();
  });

  it("60s per-mobile cooldown suppresses a second SMS but stays generic", async () => {
    await requestCode();
    const second = await requestCode();

    expect(second.status).toBe(200);
    expect(second.body).toEqual(GENERIC_RESPONSE);
    expect(sendTestSmsMock).toHaveBeenCalledTimes(1);
    expect(verifications).toHaveLength(1);

    // After the cooldown a fresh challenge is issued.
    const challenge = onlyChallenge();
    challenge.createdAt = new Date(Date.now() - 61_000);
    await requestCode();
    expect(sendTestSmsMock).toHaveBeenCalledTimes(2);
    expect(verifications).toHaveLength(2);
  });

  it("sendTestSms failure consumes the challenge and returns 502", async () => {
    sendTestSmsMock.mockResolvedValue({
      ok: false,
      status: "error",
      errorCode: "HTTP_500",
      httpStatus: 500,
    });

    const res = await requestCode();

    expect(res.status).toBe(502);
    expect(res.body).toEqual({
      success: false,
      message: "Unable to send login code via SMS. Please try again shortly.",
    });
    expect(onlyChallenge().consumedAt).not.toBeNull();
  });

  it("wrong code returns 422 and increments attempts atomically", async () => {
    await requestCode();
    const wrongCode = smsCode() === "999999" ? "000000" : "999999";

    const res = await verifyCode({ mobile: MOBILE, code: wrongCode });

    expect(res.status).toBe(422);
    expect(res.body.message).toBe("The verification code is incorrect");
    expect(res.body.errors).toEqual({
      code: "The verification code is incorrect",
    });
    expect(onlyChallenge().attempts).toBe(1);
    expect(onlyChallenge().consumedAt).toBeNull();
  });

  it("correct code consumes web session cookie, audits otp, and cannot replay", async () => {
    await requestCode();
    const code = smsCode();

    const res = await verifyCode({ mobile: MOBILE, code });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.email).toBe(activeUser.email);
    expect(res.body.data.shopId).toBe(42);
    expect(res.body).not.toHaveProperty("token");
    expect(String(res.headers["set-cookie"] ?? [])).toContain("admin_token=");
    expect(onlyChallenge().verifiedAt).not.toBeNull();
    expect(onlyChallenge().consumedAt).not.toBeNull();
    expect(logAuditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 10,
        action: "login",
        metadata: {
          email: activeUser.email,
          role: "shop_admin",
          method: "otp",
        },
        targetShopId: 42,
      }),
    );

    const replay = await verifyCode({ mobile: MOBILE, code });
    expect(replay.status).toBe(422);
    expect(replay.body.message).toBe(
      "The verification code is invalid or expired",
    );
    expect(sendTestSmsMock).toHaveBeenCalledTimes(1);
  });

  it("mobile clients get token, refreshToken and expiresIn like password login", async () => {
    await requestCode();
    const code = smsCode();

    const res = await verifyCode({
      mobile: MOBILE,
      code,
      clientType: "mobile",
      deviceName: "Pixel 9",
    });

    expect(res.status).toBe(200);
    expect(res.body.expiresIn).toBe(900);
    expect(typeof res.body.token).toBe("string");
    expect(typeof res.body.refreshToken).toBe("string");
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(res.body.data).toMatchObject({ id: 10, email: activeUser.email });
    expect(prismaMock.refreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 10,
          deviceName: "Pixel 9",
          tokenHash: expect.any(String),
          familyId: expect.any(String),
          expiresAt: expect.any(Date),
        }),
      }),
    );
  });

  it("ignores registration-purpose challenges when verifying a login code", async () => {
    addRegisterChallenge("123456");
    await requestCode();
    const loginCode = smsCode();

    const wrongPurpose = await verifyCode({ mobile: MOBILE, code: "123456" });
    expect(wrongPurpose.status).toBe(422);
    expect(wrongPurpose.body.message).toBe("The verification code is incorrect");
    expect(verifications.find((row) => row.purpose === "register")?.attempts).toBe(
      0,
    );

    const correct = await verifyCode({ mobile: MOBILE, code: loginCode });
    expect(correct.status).toBe(200);
    expect(verifications.find((row) => row.purpose === "register")?.consumedAt).toBeNull();
  });

  it("403s without issuing a session if the account becomes inactive after sending", async () => {
    await requestCode();
    const code = smsCode();
    currentUser = { ...structuredClone(activeUser), status: "inactive" };

    const res = await verifyCode({ mobile: MOBILE, code });

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Your account is inactive.");
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(logAuditMock).not.toHaveBeenCalled();
  });
});
