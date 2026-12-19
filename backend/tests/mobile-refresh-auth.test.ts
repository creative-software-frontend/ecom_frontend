import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/config/env.js", () => ({
  JWT_SECRET: "test-jwt-secret-must-be-at-least-32-characters-long",
  IS_PRODUCTION: true,
  CORS_ORIGINS: ["http://localhost:5173"],
  TRUST_PROXY: false,
}));

type RefreshRow = {
  id: number;
  userId: number;
  tokenHash: string;
  familyId: string;
  deviceName: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
};

type RefreshWriteArgs = {
  where: {
    id?: number;
    tokenHash?: string;
    familyId?: string;
    userId?: number;
    revokedAt?: Date | null;
  };
  data: { revokedAt?: Date | null; lastUsedAt?: Date | null };
};

const rows: RefreshRow[] = [];
let nextId = 1;

const prismaMock = {
  user: { findUnique: vi.fn(), update: vi.fn() },
  refreshToken: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { hashRefreshToken, signAdminSessionToken } = await import(
  "../src/lib/adminSession.js"
);

const ORIGIN = "http://localhost:5173";
const USER_ID = 10;
const SHOP_ID = 42;
const PASSWORD = "Password123!";
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);
let currentUser = makeUser();

function makeUser() {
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

function rowFor(refreshToken: string): RefreshRow {
  const tokenHash = hashRefreshToken(refreshToken);
  const row = rows.find((candidate) => candidate.tokenHash === tokenHash);
  if (!row) throw new Error("Refresh token row was not persisted");
  return row;
}

async function mobileLogin() {
  const res = await request(app)
    .post("/api/auth/login")
    .set("Origin", ORIGIN)
    .send({
      email: currentUser.email,
      password: PASSWORD,
      clientType: "mobile",
      deviceName: "Pixel 9",
    });

  expect(res.status).toBe(200);
  expect(res.headers["set-cookie"]).toBeUndefined();
  return {
    token: res.body.token as string,
    refreshToken: res.body.refreshToken as string,
  };
}

function postRefresh(refreshToken: string) {
  return request(app).post("/api/auth/refresh").send({ refreshToken });
}

beforeEach(() => {
  vi.clearAllMocks();
  rows.length = 0;
  nextId = 1;
  currentUser = makeUser();

  prismaMock.user.findUnique.mockImplementation(async () =>
    structuredClone(currentUser),
  );
  prismaMock.user.update.mockResolvedValue({});
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });

  prismaMock.$transaction.mockImplementation(
    async (callback: (tx: typeof prismaMock) => Promise<unknown>) =>
      callback(prismaMock),
  );

  prismaMock.refreshToken.create.mockImplementation(
    async (args: {
      data: Omit<
        RefreshRow,
        "id" | "revokedAt" | "lastUsedAt" | "createdAt"
      >;
    }) => {
      const row: RefreshRow = {
        id: nextId++,
        ...args.data,
        revokedAt: null,
        lastUsedAt: null,
        createdAt: new Date(),
      };
      rows.push(row);
      return row;
    },
  );

  prismaMock.refreshToken.findUnique.mockImplementation(
    async (args: {
      where: { tokenHash: string };
      select?: { userId?: boolean };
    }) => {
      const row = rows.find(
        (candidate) => candidate.tokenHash === args.where.tokenHash,
      );
      if (!row) return null;
      if (args.select?.userId) return { userId: row.userId };
      return { ...row, user: structuredClone(currentUser) };
    },
  );

  prismaMock.refreshToken.updateMany.mockImplementation(
    async (args: RefreshWriteArgs) => {
      let count = 0;
      for (const row of rows) {
        const matches =
          (args.where.id === undefined || row.id === args.where.id) &&
          (args.where.tokenHash === undefined ||
            row.tokenHash === args.where.tokenHash) &&
          (args.where.familyId === undefined ||
            row.familyId === args.where.familyId) &&
          (args.where.userId === undefined ||
            row.userId === args.where.userId) &&
          (args.where.revokedAt === undefined ||
            row.revokedAt === args.where.revokedAt);
        if (!matches) continue;
        if (args.data.revokedAt !== undefined) {
          row.revokedAt = args.data.revokedAt;
        }
        if (args.data.lastUsedAt !== undefined) {
          row.lastUsedAt = args.data.lastUsedAt;
        }
        count += 1;
      }
      return { count };
    },
  );
});

describe("Mobile refresh token rotation", () => {
  it("rotates atomically in the same family, revoking the old row", async () => {
    const first = await mobileLogin();
    const oldRow = rowFor(first.refreshToken);

    const res = await postRefresh(first.refreshToken);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.token).toBe("string");
    expect(res.body.expiresIn).toBe(900);
    expect(res.body.refreshToken).not.toBe(first.refreshToken);
    expect(rows).toHaveLength(2);

    expect(oldRow.revokedAt).not.toBeNull();
    expect(oldRow.lastUsedAt).not.toBeNull();
    const newRow = rowFor(res.body.refreshToken as string);
    expect(newRow.familyId).toBe(oldRow.familyId);
    expect(newRow.revokedAt).toBeNull();
    expect(newRow.deviceName).toBe("Pixel 9");
    expect(newRow.userId).toBe(USER_ID);
  });

  it("commits family-wide revocation when a revoked token is replayed", async () => {
    const first = await mobileLogin();
    const rotated = await postRefresh(first.refreshToken);
    expect(rotated.status).toBe(200);
    expect(rows).toHaveLength(2);

    const replay = await postRefresh(first.refreshToken);

    expect(replay.status).toBe(401);
    expect(replay.body.success).toBe(false);
    expect(rows).toHaveLength(2); // no new token was issued
    expect(rows.every((row) => row.revokedAt !== null)).toBe(true);
    expect(rowFor(rotated.body.refreshToken as string).revokedAt).not.toBeNull();
  });

  it("rejects malformed refresh tokens with a generic 401", async () => {
    const res = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: "short" });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      message: "Invalid or expired refresh token",
    });
    expect(rows).toHaveLength(0);
  });

  it("rejects an unknown token and revokes an expired row with 401", async () => {
    const unknown = await postRefresh("a".repeat(40));
    expect(unknown.status).toBe(401);

    const login = await mobileLogin();
    rowFor(login.refreshToken).expiresAt = new Date(Date.now() - 1000);

    const expired = await postRefresh(login.refreshToken);
    expect(expired.status).toBe(401);
    expect(rowFor(login.refreshToken).revokedAt).not.toBeNull();
    expect(rows).toHaveLength(1);
  });

  it("returns 403 and revokes the family for an inactive user", async () => {
    const login = await mobileLogin();
    currentUser.status = "inactive";

    const res = await postRefresh(login.refreshToken);

    expect(res.status).toBe(403);
    expect(rowFor(login.refreshToken).revokedAt).not.toBeNull();
    expect(rows).toHaveLength(1);
  });

  it("returns 403 and revokes the family for an inactive shop", async () => {
    const login = await mobileLogin();
    currentUser.shop.status = "inactive";

    const res = await postRefresh(login.refreshToken);

    expect(res.status).toBe(403);
    expect(rowFor(login.refreshToken).revokedAt).not.toBeNull();
    expect(rows).toHaveLength(1);
  });
});

describe("Mobile logout and password revocation", () => {
  it("revokes the presented refresh token and audits a refresh-only client", async () => {
    const login = await mobileLogin();

    const res = await request(app)
      .post("/api/auth/logout")
      .send({ refreshToken: login.refreshToken });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(rowFor(login.refreshToken).revokedAt).not.toBeNull();

    await vi.waitFor(() =>
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: USER_ID,
            action: "logout",
            metadata: { channel: "refresh" },
          }),
        }),
      ),
    );
  });

  it("audits Bearer-only logouts and ignores malformed bodies", async () => {
    const bearer = signAdminSessionToken(USER_ID);

    const bearerLogout = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${bearer}`);

    expect(bearerLogout.status).toBe(200);
    await vi.waitFor(() =>
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: USER_ID,
            action: "logout",
            metadata: { channel: "bearer" },
          }),
        }),
      ),
    );

    prismaMock.auditLog.create.mockClear();
    const malformed = await request(app)
      .post("/api/auth/logout")
      .send({ refreshToken: 123 });
    expect(malformed.status).toBe(200);
    expect(prismaMock.refreshToken.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.auditLog.create).not.toHaveBeenCalled();
  });

  it("revokes all active refresh tokens when the password changes", async () => {
    const login = await mobileLogin();
    expect(rowFor(login.refreshToken).revokedAt).toBeNull();

    const res = await request(app)
      .put("/api/auth/password")
      .set("Authorization", `Bearer ${login.token}`)
      .send({
        currentPassword: PASSWORD,
        newPassword: "AnotherPassword123!",
      });

    expect(res.status).toBe(200);
    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });

    // Simulate the DB update performed by the mocked updateMany above.
    rowFor(login.refreshToken).revokedAt = new Date();
    expect((await postRefresh(login.refreshToken)).status).toBe(401);
  });
});
