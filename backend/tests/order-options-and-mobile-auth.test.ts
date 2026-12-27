import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/config/env.js", () => ({
  JWT_SECRET: "test-jwt-secret-must-be-at-least-32-characters-long",
  IS_PRODUCTION: true,
  CORS_ORIGINS: ["http://localhost:5173"],
  TRUST_PROXY: false,
}));

const prismaMock = {
  user: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  shop: { findUnique: vi.fn() },
  courierSettings: { findUnique: vi.fn() },
  courierAccount: { findMany: vi.fn() },
  order: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
  },
  auditLog: { create: vi.fn() },
  refreshToken: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { MOBILE_SESSION_TTL_SECONDS, signAdminSessionToken } =
  await import("../src/lib/adminSession.js");
const { createAdminOrderSchema } =
  await import("../src/schemas/order.schema.js");

const ORIGIN = "http://localhost:5173";
const SHOP_ID = 42;
const USER_ID = 10;
const PASSWORD = "Password123!";
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);

const EXPECTED_SOURCES = [
  { id: "whatsapp", name: "WhatsApp" },
  { id: "facebook", name: "Facebook" },
  { id: "phone", name: "Phone Call" },
  { id: "website", name: "Website" },
  { id: "walk-in", name: "Walk-in" },
];

const EXPECTED_COURIERS = [
  { id: "steadfast", name: "Steadfast" },
  { id: "pathao", name: "Pathao" },
  { id: "redx", name: "RedX" },
  { id: "carrybee", name: "Carrybee" },
];

function makeShopUser() {
  return {
    id: USER_ID,
    email: "owner@shop42.com",
    name: "Shop Owner",
    passwordHash: PASSWORD_HASH,
    status: "active",
    shopId: SHOP_ID,
    roleId: 3,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    role: {
      id: 3,
      name: "shop_admin",
      displayName: "Shop Admin",
      permissions: { orders: ["read", "create", "update"] },
    },
    shop: {
      id: SHOP_ID,
      name: "Shop 42",
      slug: "shop-42",
      status: "active",
      accountBalance: "1250.50",
      smsBalance: "80.25",
      orderFee: "2.00",
    },
  };
}

function makeSuperUser() {
  return {
    ...makeShopUser(),
    id: 1,
    email: "super@dzkom.com",
    name: "Super Admin",
    shopId: null,
    shop: null,
    role: {
      id: 1,
      name: "super_admin",
      displayName: "Super Admin",
      permissions: { "*": ["*"] },
    },
  };
}

function authCookie(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function findAdminCookie(setCookie: unknown): string | undefined {
  if (!Array.isArray(setCookie)) return undefined;
  return setCookie.find(
    (value): value is string =>
      typeof value === "string" && value.startsWith("admin_token="),
  );
}

function decodeToken(token: string): jwt.JwtPayload {
  const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
  if (typeof payload !== "object" || payload === null) {
    throw new Error("Expected a JWT payload object");
  }
  return payload;
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.user.findUnique.mockResolvedValue(makeShopUser());
  prismaMock.user.update.mockResolvedValue({});
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  prismaMock.refreshToken.create.mockResolvedValue({ id: 1 });
  prismaMock.refreshToken.findUnique.mockResolvedValue(null);
  prismaMock.refreshToken.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.shop.findUnique.mockResolvedValue({ id: SHOP_ID });
  prismaMock.courierSettings.findUnique.mockResolvedValue({
    insideDhakaFee: 65,
    subDhakaFee: 110,
    outsideDhakaFee: 140,
  });
  // Deliberately unsorted to prove the canonical courier display order.
  prismaMock.courierAccount.findMany.mockResolvedValue([
    { slug: "carrybee" },
    { slug: "redx" },
    { slug: "steadfast" },
    { slug: "pathao" },
  ]);
  prismaMock.user.findMany.mockResolvedValue([
    { id: 9, name: "Zoe", role: { displayName: "", name: "salesman" } },
    {
      id: 10,
      name: "Owner",
      role: { displayName: "Shop Admin", name: "shop_admin" },
    },
  ]);
});

describe("Unified order options", () => {
  it("returns canonical, shop-scoped options with sanitized team members", async () => {
    const res = await request(app)
      .get("/api/shop/orders/options")
      .set("Cookie", authCookie(USER_ID));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.sources).toEqual(EXPECTED_SOURCES);
    expect(res.body.data.shippingZones).toEqual([
      { id: "inside-dhaka", name: "Inside Dhaka", fee: 65 },
      { id: "sub-dhaka", name: "Sub-Dhaka", fee: 110 },
      { id: "outside-dhaka", name: "Outside Dhaka", fee: 140 },
      { id: "free", name: "Free Delivery", fee: 0 },
    ]);
    expect(res.body.data.deliveryAreas).toEqual([
      "Inside Dhaka",
      "Sub-Dhaka",
      "Outside Dhaka",
    ]);
    expect(res.body.data.couriers).toEqual(EXPECTED_COURIERS);
    expect(res.body.data.teamMembers).toEqual([
      { id: 9, name: "Zoe", role: "salesman" },
      { id: 10, name: "Owner", role: "Shop Admin" },
    ]);

    const raw = JSON.stringify(res.body);
    for (const privateField of ["passwordHash", "email", "mobile", "apiKey"]) {
      expect(raw).not.toContain(privateField);
    }

    expect(prismaMock.courierSettings.findUnique).toHaveBeenCalledWith({
      where: { shopId: SHOP_ID },
      select: {
        insideDhakaFee: true,
        subDhakaFee: true,
        outsideDhakaFee: true,
      },
    });
    expect(prismaMock.courierAccount.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: SHOP_ID, enabled: true },
      }),
    );
    expect(prismaMock.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: SHOP_ID, status: "active" },
      }),
    );
  });

  it("falls back to default shipping fees when a shop has no courier settings", async () => {
    prismaMock.courierSettings.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get("/api/shop/orders/options")
      .set("Cookie", authCookie(USER_ID));

    expect(res.status).toBe(200);
    expect(
      res.body.data.shippingZones.map((zone: { fee: number }) => zone.fee),
    ).toEqual([60, 100, 130, 0]);
  });

  it("returns the same options for super admins with a valid shopId", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeSuperUser());

    const res = await request(app)
      .get(`/api/admin/super/orders/options?shopId=${SHOP_ID}`)
      .set("Cookie", authCookie(1));

    expect(res.status).toBe(200);
    expect(res.body.data.sources).toEqual(EXPECTED_SOURCES);
    expect(res.body.data.couriers).toEqual(EXPECTED_COURIERS);
    expect(prismaMock.shop.findUnique).toHaveBeenCalledWith({
      where: { id: SHOP_ID },
      select: { id: true },
    });
  });

  it("returns 404 for super admins requesting options of an unknown shop", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeSuperUser());
    prismaMock.shop.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get("/api/admin/super/orders/options?shopId=9999")
      .set("Cookie", authCookie(1));

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(prismaMock.courierSettings.findUnique).not.toHaveBeenCalled();
  });

  it("rejects invalid super-admin shopId and shop admins on the super route", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeSuperUser());
    const invalid = await request(app)
      .get("/api/admin/super/orders/options?shopId=abc")
      .set("Cookie", authCookie(1));
    expect(invalid.status).toBe(400);

    prismaMock.user.findUnique.mockResolvedValue(makeShopUser());
    const forbidden = await request(app)
      .get(`/api/admin/super/orders/options?shopId=${SHOP_ID}`)
      .set("Cookie", authCookie(USER_ID));
    expect(forbidden.status).toBe(403);
  });
});

describe("Mobile Bearer auth", () => {
  it("keeps web login cookie-only with no token in the response", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: makeShopUser().email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeUndefined();
    expect(res.body.refreshToken).toBeUndefined();
    expect(res.body.expiresIn).toBeUndefined();
    expect(findAdminCookie(res.headers["set-cookie"])).toBeDefined();
    expect(prismaMock.refreshToken.create).not.toHaveBeenCalled();
  });

  it("returns a 15-minute token plus a hashed rotating refresh token and no cookie for mobile", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .send({
        email: makeShopUser().email,
        password: PASSWORD,
        clientType: "mobile",
        deviceName: "Pixel 9",
      });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");
    expect(typeof res.body.refreshToken).toBe("string");
    expect(res.body.expiresIn).toBe(900);
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();

    const payload = decodeToken(res.body.token as string);
    expect(payload.id).toBe(USER_ID);
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(
      MOBILE_SESSION_TTL_SECONDS,
    );

    const createArgs = prismaMock.refreshToken.create.mock.calls[0]?.[0] as {
      data: {
        tokenHash: string;
        familyId: string;
        deviceName: string | null;
        expiresAt: Date;
        userId: number;
      };
    };
    const raw = res.body.refreshToken as string;
    expect(createArgs.data.tokenHash).toBe(
      createHash("sha256").update(raw).digest("hex"),
    );
    expect(JSON.stringify(createArgs.data)).not.toContain(raw);
    expect(createArgs.data.familyId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(createArgs.data.deviceName).toBe("Pixel 9");
    expect(createArgs.data.userId).toBe(USER_ID);
    expect(createArgs.data.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("returns a token when X-Client-Type is mobile", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Origin", ORIGIN)
      .set("X-Client-Type", "mobile")
      .send({ email: makeShopUser().email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");
    expect(typeof res.body.refreshToken).toBe("string");
    expect(res.body.expiresIn).toBe(900);
    expect(findAdminCookie(res.headers["set-cookie"])).toBeUndefined();
  });

  it("authenticates Bearer requests without issuing or refreshing a cookie", async () => {
    const token = signAdminSessionToken(USER_ID);

    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(USER_ID);
    expect(me.headers["set-cookie"]).toBeUndefined();

    const options = await request(app)
      .get("/api/shop/orders/options")
      .set("Authorization", `Bearer ${token}`);
    expect(options.status).toBe(200);
    expect(options.body.data.sources).toEqual(EXPECTED_SOURCES);
    expect(options.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects expired or malformed Bearer tokens", async () => {
    const expired = jwt.sign(
      { id: USER_ID, exp: Math.floor(Date.now() / 1000) - 10 },
      JWT_SECRET,
      { algorithm: "HS256" },
    );

    const expiredRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${expired}`);
    expect(expiredRes.status).toBe(401);

    const invalidRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer not-a-jwt");
    expect(invalidRes.status).toBe(401);
  });
});

describe("CSRF with Bearer clients in production", () => {
  it("keeps cookie sessions strict when Origin and Referer are absent", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Cookie", authCookie(USER_ID))
      .send({ email: makeShopUser().email, password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it("allows mobile login without Origin, Referer, cookie, or prior Bearer token", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: makeShopUser().email,
      password: PASSWORD,
      clientType: "mobile",
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.token).toBe("string");
  });

  it("allows a header-less request with a verified Bearer token and no cookie", async () => {
    const res = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${signAdminSessionToken(USER_ID)}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("blocks invalid Bearer tokens (401) and cross-site / bad-origin requests (403)", async () => {
    const unverified = await request(app)
      .post("/api/shop/orders")
      .set("Authorization", "Bearer not-a-jwt")
      .send({});
    expect(unverified.status).toBe(401);

    const crossSite = await request(app)
      .post("/api/shop/orders")
      .set("Authorization", `Bearer ${signAdminSessionToken(USER_ID)}`)
      .set("sec-fetch-site", "cross-site")
      .send({});
    expect(crossSite.status).toBe(403);

    const badOrigin = await request(app)
      .post("/api/shop/orders")
      .set("Authorization", `Bearer ${signAdminSessionToken(USER_ID)}`)
      .set("Origin", "https://evil.example")
      .send({});
    expect(badOrigin.status).toBe(403);
  });
});

describe("Admin order source validation", () => {
  const baseInput = {
    customerName: "Customer",
    customerPhone: "01712345678",
    customerAddress: "Dhaka, Bangladesh",
    items: [{ productId: 1, quantity: 1 }],
    shippingZoneId: "inside-dhaka",
    advance: 0,
    discount: 0,
  };

  it("defaults missing and blank sources to whatsapp and trims valid sources", () => {
    expect(createAdminOrderSchema.parse(baseInput).source).toBe("whatsapp");
    expect(
      createAdminOrderSchema.parse({ ...baseInput, source: "   " }).source,
    ).toBe("whatsapp");
    expect(
      createAdminOrderSchema.parse({ ...baseInput, source: "  facebook  " })
        .source,
    ).toBe("facebook");
  });

  it("rejects unknown sources instead of persisting arbitrary strings", () => {
    expect(() =>
      createAdminOrderSchema.parse({ ...baseInput, source: "telegram" }),
    ).toThrow();
  });
});
