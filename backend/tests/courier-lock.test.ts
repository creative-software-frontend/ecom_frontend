import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn() },
  courierAccount: {
    createMany: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  auditLog: { create: vi.fn() },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { encryptSecret } = await import("../src/lib/crypto.js");

function cookieFor(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const LEAKED_SECRET = "super-secret-should-never-leak";

function lockedSteadfastAccount() {
  return {
    id: 11,
    shopId: 7,
    slug: "steadfast",
    enabled: false,
    isLocked: true,
    isSandbox: false,
    baseUrl: "https://portal.packzy.com/api/v1",
    apiKey: encryptSecret(LEAKED_SECRET),
    secretKey: encryptSecret("another-secret-should-never-leak"),
    clientId: null,
    clientSecret: null,
    username: null,
    password: null,
    storeId: null,
    accessToken: null,
    clientContext: null,
    credentialsLegacy: null,
    status: "ready",
    statusMessage: null,
    balance: null,
    checkedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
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
    permissions: { courier: ["read", "update", "delete"] },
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

const LOCK_MESSAGE =
  "These courier credentials are locked by platform administration. Contact support to unlock.";

const shopBase = "/api/shop/settings/courier/accounts/steadfast";
const superBase = "/api/admin/super/shops/5/courier-accounts";

describe("Courier credential lock", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.courierAccount.createMany.mockResolvedValue({ count: 4 });
    prismaMock.shop.findUnique.mockResolvedValue({ id: 5 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("blocks shop admins from the super-admin courier lock route (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    const res = await request(app)
      .get(superBase)
      .set("Cookie", cookieFor(shopAdmin.id));

    expect(res.status).toBe(403);
    expect(prismaMock.courierAccount.findMany).not.toHaveBeenCalled();
  });

  it("lets a super admin list accounts without secrets and lock an account", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const account = lockedSteadfastAccount();
    prismaMock.courierAccount.findMany.mockResolvedValue([account]);
    prismaMock.courierAccount.update.mockResolvedValue(account);

    const listRes = await request(app)
      .get(superBase)
      .set("Cookie", cookieFor(superAdmin.id));

    expect(listRes.status).toBe(200);
    expect(listRes.body.success).toBe(true);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].isLocked).toBe(true);
    expect(listRes.body.data[0].apiKey).toBeUndefined();
    expect(listRes.body.data[0].secretKey).toBeUndefined();
    expect(JSON.stringify(listRes.body)).not.toContain(LEAKED_SECRET);
    expect(JSON.stringify(listRes.body)).not.toContain(account.apiKey);

    const lockRes = await request(app)
      .patch(`${superBase}/steadfast/lock`)
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ isLocked: true });

    expect(lockRes.status).toBe(200);
    expect(lockRes.body.data.isLocked).toBe(true);
    expect(prismaMock.courierAccount.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          shopId_slug: { shopId: 5, slug: "steadfast" },
        },
        data: { isLocked: true },
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "courier.account_lock",
          shopId: 5,
        }),
      }),
    );
  });

  it("returns 423 for credential writes, sandbox switches and disconnect when locked", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.courierAccount.findUnique.mockResolvedValue(
      lockedSteadfastAccount(),
    );

    const putRes = await request(app)
      .put(`${shopBase}`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ apiKey: "new-key" });
    expect(putRes.status).toBe(423);
    expect(putRes.body.message).toBe(LOCK_MESSAGE);

    const sandboxRes = await request(app)
      .patch(`${shopBase}/sandbox`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ isSandbox: true });
    expect(sandboxRes.status).toBe(423);
    expect(sandboxRes.body.message).toBe(LOCK_MESSAGE);

    const deleteRes = await request(app)
      .delete(`${shopBase}/credentials`)
      .set("Cookie", cookieFor(shopAdmin.id));
    expect(deleteRes.status).toBe(423);
    expect(deleteRes.body.message).toBe(LOCK_MESSAGE);

    expect(prismaMock.courierAccount.update).not.toHaveBeenCalled();
  });

  it("still allows enable/disable and connection tests when locked", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const account = lockedSteadfastAccount();
    prismaMock.courierAccount.findUnique.mockResolvedValue(account);
    prismaMock.courierAccount.update.mockResolvedValue({
      ...account,
      enabled: true,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ current_balance: 120.5 }), {
          status: 200,
        }),
      ),
    );

    const toggleRes = await request(app)
      .patch(`${shopBase}/toggle`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ enabled: true });
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.data.enabled).toBe(true);

    const testRes = await request(app)
      .post(`${shopBase}/test`)
      .set("Cookie", cookieFor(shopAdmin.id));
    expect(testRes.status).toBe(200);
    expect(testRes.body.data.ok).toBe(true);
  });
});
