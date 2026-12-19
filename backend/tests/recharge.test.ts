import jwt from "jsonwebtoken";
import { Prisma } from "../generated/prisma/client.js";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn(), update: vi.fn() },
  rechargeRequest: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
  },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

function authCookie(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const shopAdmin = {
  id: 10,
  email: "owner@shop42.com",
  name: "Shop Owner",
  status: "active",
  shopId: 42,
  roleId: 3,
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
  },
};

const superAdmin = {
  id: 1,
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

function rechargeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    shopId: 42,
    submittedById: 10,
    purpose: "sms",
    method: "bkash",
    accountNumber: "01712345678",
    userTrxId: "ABC123",
    internalTrxId: null,
    amount: 500.56,
    proofImageUrl: "/uploads/recharge/proof_1.webp",
    status: "pending",
    adminNote: null,
    reviewedById: null,
    reviewedAt: null,
    createdAt: new Date("2026-12-03T10:00:00.000Z"),
    updatedAt: new Date("2026-12-03T10:00:00.000Z"),
    ...overrides,
  };
}

function superRechargeRow(overrides: Record<string, unknown> = {}) {
  return {
    ...rechargeRow(),
    shop: {
      id: 42,
      name: "Shop 42",
      slug: "shop-42",
      accountBalance: "1250.50",
      smsBalance: "80.25",
    },
    submittedBy: { id: 10, name: "Shop Owner", email: "owner@shop42.com" },
    reviewedBy: null,
    ...overrides,
  };
}

describe("Shop balances & recharge requests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.$transaction.mockImplementation((arg: unknown) =>
      Array.isArray(arg)
        ? Promise.all(arg)
        : typeof arg === "function"
          ? (arg as (tx: typeof prismaMock) => unknown)(prismaMock)
          : Promise.resolve(arg),
    );
  });

  it("lets a shop submit a valid SMS recharge with server-side pending state", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.rechargeRequest.findFirst.mockResolvedValue(null);
    prismaMock.rechargeRequest.create.mockResolvedValue(rechargeRow());

    const res = await request(app)
      .post("/api/shop/recharge")
      .set("Cookie", authCookie(shopAdmin.id))
      .send({
        purpose: "sms",
        method: "bkash",
        accountNumber: "01712345678",
        userTrxId: "abc123",
        amount: 500.555,
        proofImageUrl: "/uploads/recharge/proof_1.webp",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.internalTrxId).toBeNull();
    expect(res.body.data.status).toBe("pending");
    expect(res.body.data.userTrxId).toBe("ABC123");
    expect(res.body.data.amount).toBe(500.56);
    expect(prismaMock.rechargeRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        shopId: 42,
        submittedById: 10,
        purpose: "sms",
        activeTrxId: "ABC123",
        internalTrxId: null,
        status: "pending",
      }),
    });
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "recharge.submit",
          shopId: 42,
        }),
      }),
    );
  });

  it("rejects duplicate approved or pending TrxIDs with 409", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    prismaMock.rechargeRequest.findFirst.mockResolvedValueOnce({
      id: 3,
      status: "approved",
    });
    const approvedRes = await request(app)
      .post("/api/shop/recharge")
      .set("Cookie", authCookie(shopAdmin.id))
      .send({
        purpose: "general",
        method: "nagad",
        accountNumber: "01712345678",
        userTrxId: "used123",
        amount: 100,
      });

    expect(approvedRes.status).toBe(409);
    expect(approvedRes.body.message).toBe(
      "This TrxID has already been used in an approved recharge.",
    );
    expect(approvedRes.body.errors.userTrxId).toBe(
      "This TrxID has already been used in an approved recharge.",
    );

    prismaMock.rechargeRequest.findFirst.mockResolvedValueOnce({
      id: 4,
      status: "pending",
    });
    const pendingRes = await request(app)
      .post("/api/shop/recharge")
      .set("Cookie", authCookie(shopAdmin.id))
      .send({
        purpose: "general",
        method: "nagad",
        accountNumber: "01712345678",
        userTrxId: "pending123",
        amount: 100,
      });

    expect(pendingRes.status).toBe(409);
    expect(pendingRes.body.message).toBe(
      "A recharge request with this TrxID is already pending review.",
    );
    expect(pendingRes.body.errors.userTrxId).toBe(
      "A recharge request with this TrxID is already pending review.",
    );
    expect(prismaMock.rechargeRequest.create).not.toHaveBeenCalled();
  });

  it("returns 409 when a concurrent submit hits the activeTrxId unique index", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.rechargeRequest.findFirst.mockResolvedValue(null);
    prismaMock.rechargeRequest.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
        meta: { target: ["activeTrxId"] },
      }),
    );

    const res = await request(app)
      .post("/api/shop/recharge")
      .set("Cookie", authCookie(shopAdmin.id))
      .send({
        purpose: "general",
        method: "bkash",
        accountNumber: "01712345678",
        userTrxId: "RACE123",
        amount: 100,
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("This TrxID is already used or pending review.");
    expect(res.body.errors.userTrxId).toBe(
      "This TrxID is already used or pending review.",
    );
  });

  it("returns numeric shop balances from the balance endpoint", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.shop.findUnique.mockResolvedValue({
      accountBalance: "1250.50",
      smsBalance: "80.25",
      orderFee: "2.00",
    });

    const res = await request(app)
      .get("/api/shop/recharge/balance")
      .set("Cookie", authCookie(shopAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      accountBalance: 1250.5,
      smsBalance: 80.25,
      orderFee: 2,
      lowBalanceThreshold: 100,
      isLowBalance: false,
    });
    expect(prismaMock.shop.findUnique).toHaveBeenCalledWith({
      where: { id: 42 },
      select: { accountBalance: true, smsBalance: true, orderFee: true },
    });
  });

  it("lists only the authenticated shop's recharges with balances and summary", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.shop.findUnique.mockResolvedValue({
      accountBalance: "1250.50",
      smsBalance: "80.25",
      orderFee: "2.00",
    });
    prismaMock.rechargeRequest.findMany.mockResolvedValue([rechargeRow()]);
    prismaMock.rechargeRequest.count.mockResolvedValue(1);
    prismaMock.rechargeRequest.groupBy.mockResolvedValue([
      {
        status: "approved",
        _count: { _all: 1 },
        _sum: { amount: "500.56" },
      },
      { status: "pending", _count: { _all: 2 }, _sum: { amount: null } },
    ]);

    const res = await request(app)
      .get("/api/shop/recharge")
      .query({ purpose: "sms", status: "approved", page: 2, limit: 5, q: "ABC" })
      .set("Cookie", authCookie(shopAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data.items[0].amount).toBe(500.56);
    expect(res.body.data.balances).toEqual({
      accountBalance: 1250.5,
      smsBalance: 80.25,
      orderFee: 2,
      lowBalanceThreshold: 100,
      isLowBalance: false,
    });
    expect(res.body.data.summary).toEqual({
      totalApprovedAmount: 500.56,
      pendingCount: 2,
      approvedCount: 1,
      rejectedCount: 0,
    });
    expect(prismaMock.rechargeRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          shopId: 42,
          purpose: "sms",
          status: "approved",
          OR: expect.any(Array),
        }),
        skip: 5,
        take: 5,
      }),
    );
    expect(prismaMock.rechargeRequest.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ shopId: 42 }),
      }),
    );
    expect(prismaMock.rechargeRequest.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 42, purpose: "sms" },
      }),
    );
  });

  it("blocks super admins from shop recharge endpoints (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const listRes = await request(app)
      .get("/api/shop/recharge")
      .set("Cookie", authCookie(superAdmin.id));
    const balanceRes = await request(app)
      .get("/api/shop/recharge/balance")
      .set("Cookie", authCookie(superAdmin.id));

    expect(listRes.status).toBe(403);
    expect(balanceRes.status).toBe(403);
    expect(prismaMock.rechargeRequest.findMany).not.toHaveBeenCalled();
  });

  it("blocks shop users from the super admin recharge list (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    const res = await request(app)
      .get("/api/admin/super/recharges")
      .set("Cookie", authCookie(shopAdmin.id));

    expect(res.status).toBe(403);
    expect(prismaMock.rechargeRequest.findMany).not.toHaveBeenCalled();
  });

  it("lets super admin update a pending request amount", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.rechargeRequest.findUnique.mockResolvedValue({
      id: 7,
      shopId: 42,
      purpose: "sms",
      amount: "100.00",
      adminNote: null,
      status: "pending",
    });
    prismaMock.rechargeRequest.updateMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .patch("/api/admin/super/recharges/7/amount")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ amount: 250.555, adminNote: "Adjusted before review" });

    expect(res.status).toBe(200);
    expect(res.body.data.amount).toBe(250.56);
    expect(prismaMock.rechargeRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 7, status: "pending" },
      data: { amount: 250.56, adminNote: "Adjusted before review" },
    });
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "recharge.amount_update" }),
      }),
    );
  });

  it.each(["approved", "rejected"])(
    "blocks amount edits after the request is %s (409)",
    async (status) => {
      prismaMock.user.findUnique.mockResolvedValue(superAdmin);
      prismaMock.rechargeRequest.findUnique.mockResolvedValue({
        id: 7,
        shopId: 42,
        purpose: "sms",
        amount: "100.00",
        adminNote: null,
        status,
      });

      const res = await request(app)
        .patch("/api/admin/super/recharges/7/amount")
        .set("Cookie", authCookie(superAdmin.id))
        .send({ amount: 300 });

      expect(res.status).toBe(409);
      expect(res.body.message).toBe(
        "Amount cannot be changed after approval or rejection.",
      );
      expect(prismaMock.rechargeRequest.updateMany).not.toHaveBeenCalled();
    },
  );

  it("approves an sms recharge with a prefix-free id and credits only smsBalance", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.rechargeRequest.findUnique.mockResolvedValue({
      id: 9,
      shopId: 42,
      purpose: "sms",
      amount: "100.00",
      userTrxId: "TRX123",
      status: "pending",
    });
    prismaMock.rechargeRequest.findFirst.mockResolvedValue(null);
    prismaMock.rechargeRequest.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.shop.update.mockResolvedValue({
      accountBalance: "1250.50",
      smsBalance: "180.25",
    });

    const res = await request(app)
      .post("/api/admin/super/recharges/9/approve")
      .set("Cookie", authCookie(superAdmin.id))
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.internalTrxId).toMatch(/^[0-9A-F]{10}$/);
    expect(res.body.data.internalTrxId).not.toMatch(/^PZS-/);
    expect(res.body.data.status).toBe("approved");
    expect(res.body.data.balances).toEqual({
      accountBalance: 1250.5,
      smsBalance: 180.25,
    });
    expect(prismaMock.shop.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 42 },
        data: { smsBalance: { increment: 100 } },
      }),
    );
    expect(prismaMock.rechargeRequest.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 9, status: "pending" },
        data: expect.objectContaining({
          status: "approved",
          activeTrxId: "TRX123",
          internalTrxId: res.body.data.internalTrxId,
        }),
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "recharge.approve", shopId: 42 }),
      }),
    );
  });

  it("approves a general recharge with a prefix-free id and credits only accountBalance", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.rechargeRequest.findUnique.mockResolvedValue({
      id: 11,
      shopId: 42,
      purpose: "general",
      amount: "300.00",
      userTrxId: "TRX456",
      status: "pending",
    });
    prismaMock.rechargeRequest.findFirst.mockResolvedValue(null);
    prismaMock.rechargeRequest.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.shop.update.mockResolvedValue({
      accountBalance: "1550.50",
      smsBalance: "80.25",
    });

    const res = await request(app)
      .post("/api/admin/super/recharges/11/approve")
      .set("Cookie", authCookie(superAdmin.id))
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.internalTrxId).toMatch(/^[0-9A-F]{10}$/);
    expect(res.body.data.internalTrxId).not.toMatch(/^PZG-/);
    expect(prismaMock.shop.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 42 },
        data: { accountBalance: { increment: 300 } },
      }),
    );
  });

  it("returns 409 on a concurrent approval TrxID conflict without crediting the shop", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.rechargeRequest.findUnique.mockResolvedValue({
      id: 9,
      shopId: 42,
      purpose: "sms",
      amount: "100.00",
      userTrxId: "TRX-RACE",
      status: "pending",
    });
    prismaMock.rechargeRequest.findFirst.mockResolvedValue(null);
    prismaMock.rechargeRequest.findFirst.mockResolvedValueOnce(null);
    prismaMock.rechargeRequest.updateMany.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
        meta: { target: ["activeTrxId"] },
      }),
    );

    const res = await request(app)
      .post("/api/admin/super/recharges/9/approve")
      .set("Cookie", authCookie(superAdmin.id))
      .send({});

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("This TrxID is already used or pending review.");
    expect(prismaMock.shop.update).not.toHaveBeenCalled();
  });

  it("prevents double-credit by rejecting an already processed request", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.rechargeRequest.findUnique.mockResolvedValue({
      id: 9,
      shopId: 42,
      purpose: "sms",
      amount: "100.00",
      userTrxId: "TRX123",
      status: "approved",
    });

    const res = await request(app)
      .post("/api/admin/super/recharges/9/approve")
      .set("Cookie", authCookie(superAdmin.id))
      .send({});

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      "This recharge request has already been processed.",
    );
    expect(prismaMock.shop.update).not.toHaveBeenCalled();
    expect(prismaMock.rechargeRequest.updateMany).not.toHaveBeenCalled();
  });

  it("requires a rejection reason and leaves balances untouched", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const blankRes = await request(app)
      .post("/api/admin/super/recharges/9/reject")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ adminNote: "   " });

    expect(blankRes.status).toBe(422);
    expect(blankRes.body.errors.adminNote).toBe("Rejection reason is required");
    expect(prismaMock.rechargeRequest.updateMany).not.toHaveBeenCalled();

    prismaMock.rechargeRequest.findUnique.mockResolvedValue({
      id: 9,
      shopId: 42,
      purpose: "sms",
      amount: "100.00",
      userTrxId: "TRX123",
      status: "pending",
    });
    prismaMock.rechargeRequest.updateMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .post("/api/admin/super/recharges/9/reject")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ adminNote: "Proof does not match the TrxID." });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("rejected");
    expect(prismaMock.shop.update).not.toHaveBeenCalled();
    expect(prismaMock.rechargeRequest.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 9, status: "pending" },
        data: expect.objectContaining({
          status: "rejected",
          activeTrxId: null,
          adminNote: "Proof does not match the TrxID.",
        }),
      }),
    );
  });

  it("keeps rejected requests locked against a later approval (409)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.rechargeRequest.findUnique.mockResolvedValue({
      id: 9,
      shopId: 42,
      purpose: "sms",
      amount: "100.00",
      userTrxId: "TRX123",
      status: "rejected",
    });

    const res = await request(app)
      .post("/api/admin/super/recharges/9/approve")
      .set("Cookie", authCookie(superAdmin.id))
      .send({});

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      "This recharge request has already been processed.",
    );
    expect(prismaMock.shop.update).not.toHaveBeenCalled();
  });

  it("returns separate sms/general summary stats to super admin", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.rechargeRequest.findMany.mockResolvedValue([
      superRechargeRow(),
    ]);
    prismaMock.rechargeRequest.count.mockResolvedValue(1);
    prismaMock.rechargeRequest.groupBy.mockResolvedValue([
      {
        purpose: "sms",
        status: "approved",
        _count: { _all: 2 },
        _sum: { amount: "500.56" },
      },
      {
        purpose: "sms",
        status: "pending",
        _count: { _all: 1 },
        _sum: { amount: null },
      },
      {
        purpose: "general",
        status: "approved",
        _count: { _all: 1 },
        _sum: { amount: "300.00" },
      },
    ]);

    const res = await request(app)
      .get("/api/admin/super/recharges")
      .query({ purpose: "all", status: "all" })
      .set("Cookie", authCookie(superAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data.items[0].shop.accountBalance).toBe(1250.5);
    expect(res.body.data.items[0].shop.smsBalance).toBe(80.25);
    expect(res.body.data.summary).toEqual({
      sms: { pendingCount: 1, approvedCount: 2, approvedTotal: 500.56 },
      general: { pendingCount: 0, approvedCount: 1, approvedTotal: 300 },
    });
  });
});
