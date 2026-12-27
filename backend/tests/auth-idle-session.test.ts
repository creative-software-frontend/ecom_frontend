import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { ADMIN_IDLE_TIMEOUT_SECONDS } = await import(
  "../src/lib/adminSession.js"
);

const PASSWORD = "Password123!";
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);

const activeUser = {
  id: 10,
  email: "owner@shop42.com",
  name: "Shop Owner",
  passwordHash: PASSWORD_HASH,
  status: "active",
  shopId: 42,
  roleId: 3,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { settings: ["read", "update"] },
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

function findAdminCookie(setCookie: unknown): string | undefined {
  if (!Array.isArray(setCookie)) return undefined;
  return setCookie.find(
    (value): value is string =>
      typeof value === "string" && value.startsWith("admin_token="),
  );
}

function cookieToken(cookie: string): string {
  const pair = cookie.split(";")[0] ?? "";
  return pair.slice("admin_token=".length);
}

function decodeToken(token: string): jwt.JwtPayload {
  const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
  if (typeof decoded !== "object" || decoded === null) {
    throw new Error("Expected a JWT payload object");
  }
  return decoded;
}

describe("Admin sliding 30-minute idle session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.update.mockResolvedValue({});
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  it("issues a 30-minute JWT and a matching admin_token cookie on login", async () => {
    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: activeUser.email, password: PASSWORD });

    expect(res.status).toBe(200);

    const cookie = findAdminCookie(res.headers["set-cookie"]);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/Max-Age=1800/i);

    const payload = decodeToken(cookieToken(cookie ?? ""));
    expect(typeof payload.iat).toBe("number");
    expect(typeof payload.exp).toBe("number");
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(
      ADMIN_IDLE_TIMEOUT_SECONDS,
    );
  });

  it("refreshes the admin_token cookie for tokens that are at least 60s old", async () => {
    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    const issuedAt = Math.floor(Date.now() / 1000) - 120;
    const agedToken = jwt.sign({ id: activeUser.id, iat: issuedAt }, JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: ADMIN_IDLE_TIMEOUT_SECONDS,
    });

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `admin_token=${agedToken}`);

    expect(res.status).toBe(200);

    const cookie = findAdminCookie(res.headers["set-cookie"]);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/Max-Age=1800/i);

    const refreshed = decodeToken(cookieToken(cookie ?? ""));
    expect(typeof refreshed.iat).toBe("number");
    expect((refreshed.iat ?? 0) > issuedAt).toBe(true);
  });

  it("does not re-issue the cookie for a freshly created token", async () => {
    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    const freshToken = jwt.sign({ id: activeUser.id }, JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: ADMIN_IDLE_TIMEOUT_SECONDS,
    });

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `admin_token=${freshToken}`);

    expect(res.status).toBe(200);
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
  });

  it("rejects an expired token with 401", async () => {
    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    const expiredToken = jwt.sign({ id: activeUser.id }, JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: -10,
    });

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `admin_token=${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});
