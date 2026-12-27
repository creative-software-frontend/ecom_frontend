import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: {
    findUnique: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  shop: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  refreshToken: { updateMany: vi.fn() },
  order: { groupBy: vi.fn() },
  supportTicket: {
    findMany: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  supportMessage: { create: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

function cookieFor(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const superAdmin = {
  id: 1,
  email: "super@dzkom.com",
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
  id: 11,
  email: "owner@shop.com",
  name: "Owner",
  status: "active",
  shopId: 7,
  roleId: 3,
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { "*": ["*"] },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

const otherShopAdmin = {
  ...shopAdmin,
  id: 22,
  email: "owner2@shop.com",
  shopId: 8,
  shop: { id: 8, name: "Shop 8", slug: "shop-8", status: "active" },
};

function shopRecord(id: number, status: string) {
  return {
    id,
    name: `Shop ${id}`,
    slug: `shop-${id}`,
    status,
    division: "Dhaka",
    ownerName: "Owner",
    mobile: "01700000000",
    address: "Dhaka",
    trialEndsAt: null,
    expiryDate: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    accountBalance: "1200.50",
    smsBalance: "35.00",
    orderFee: "2.50",
  };
}

describe("super shops summary and outbound support", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.$transaction.mockImplementation(
      async (cb: (tx: typeof prismaMock) => Promise<unknown>) => cb(prismaMock)
    );
  });

  it("returns rolling 30-day non-cancelled order counts and balances in shops list", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.shop.findMany.mockResolvedValue([
      {
        id: 7,
        name: "Shop 7",
        slug: "shop-7",
        status: "active",
        division: "Dhaka",
        ownerName: "Owner",
        mobile: "01700000000",
        address: "Dhaka",
        trialEndsAt: null,
        expiryDate: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        accountBalance: "1200.50",
        smsBalance: "35.00",
        orderFee: "2.50",
        _count: { users: 2 },
      },
    ]);
    prismaMock.order.groupBy.mockResolvedValue([{ shopId: 7, _count: { _all: 9 } }]);

    const res = await request(app)
      .get("/api/admin/super/shops")
      .set("Cookie", cookieFor(superAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data[0]).toMatchObject({
      id: 7,
      accountBalance: 1200.5,
      smsBalance: 35,
      orderFee: 2.5,
      ordersLast30Days: 9,
    });

    const groupByArg = prismaMock.order.groupBy.mock.calls[0][0];
    expect(groupByArg.where.status).toEqual({ not: "cancelled" });
    expect(groupByArg.where.shopId).toEqual({ in: [7] });
    expect(groupByArg.where.createdAt.gte).toBeInstanceOf(Date);
    const deltaMs = Date.now() - groupByArg.where.createdAt.gte.getTime();
    expect(deltaMs).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);
    expect(deltaMs).toBeLessThan(31 * 24 * 60 * 60 * 1000);
  });

  it("validates outbound support ticket creation auth and payload", async () => {
    const unauth = await request(app).post("/api/admin/super/support").send({});
    expect(unauth.status).toBe(401);

    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const forbidden = await request(app)
      .post("/api/admin/super/support")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ shopId: 7, category: "service", message: "Hello" });
    expect(forbidden.status).toBe(403);

    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const invalid = await request(app)
      .post("/api/admin/super/support")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ shopId: 0, category: "bad", message: "" });
    expect(invalid.status).toBe(422);

    prismaMock.shop.findUnique.mockResolvedValue(null);
    const missingShop = await request(app)
      .post("/api/admin/super/support")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ shopId: 999, category: "service", message: "Hello" });
    expect(missingShop.status).toBe(404);
    expect(missingShop.body.message).toBe("Shop not found");
  });

  it("creates an outbound answered ticket and logs audit", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.shop.findUnique.mockResolvedValue({ id: 7 });
    prismaMock.$transaction.mockImplementation(async (cb: (tx: typeof prismaMock) => Promise<unknown>) => cb(prismaMock));
    prismaMock.supportTicket.create.mockResolvedValue({ id: 55 });
    prismaMock.supportTicket.update.mockResolvedValue({ id: 55 });
    prismaMock.supportMessage.create.mockResolvedValue({ id: 1 });
    prismaMock.supportTicket.findUnique.mockResolvedValue({
      id: 55,
      ticketNumber: "T-1055",
      shopId: 7,
      createdById: 1,
      title: "Service message from Support",
      category: "service",
      status: "answered",
      lastMessageAt: new Date("2026-01-01T00:00:00Z"),
      closedAt: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
      shop: { id: 7, name: "Shop 7", slug: "shop-7" },
      createdBy: { id: 1, name: "Super Admin" },
      messages: [
        {
          id: 1,
          ticketId: 55,
          senderId: 1,
          senderType: "support",
          message: "Hello shop",
          attachmentUrl: null,
          createdAt: new Date("2026-01-01T00:00:00Z"),
          sender: { id: 1, name: "Super Admin" },
        },
      ],
    });

    const res = await request(app)
      .post("/api/admin/super/support")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ shopId: 7, category: "service", message: "Hello shop" });

    expect(res.status).toBe(201);
    expect(prismaMock.supportTicket.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: 7,
          createdById: 1,
          status: "answered",
        }),
      }),
    );
    expect(prismaMock.supportMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          senderType: "support",
          message: "Hello shop",
        }),
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "support.create",
          entityType: "support_ticket",
          shopId: 7,
        }),
      }),
    );
  });

  it("keeps outbound ticket visible only to target shop and allows shop reply", async () => {
    // Shop A list sees ticket
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.supportTicket.findMany.mockResolvedValue([
      {
        id: 55,
        ticketNumber: "T-1055",
        shopId: 7,
        createdById: 1,
        title: "Service message from Support",
        category: "service",
        status: "answered",
        lastMessageAt: new Date("2026-01-01T00:00:00Z"),
        closedAt: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        messages: [{ message: "Hello shop", attachmentUrl: null }],
        _count: { messages: 1 },
      },
    ]);
    prismaMock.supportTicket.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);

    const listA = await request(app)
      .get("/api/shop/support")
      .set("Cookie", cookieFor(shopAdmin.id));
    expect(listA.status).toBe(200);
    expect(listA.body.data.items).toHaveLength(1);
    expect(prismaMock.supportTicket.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ shopId: 7 }),
      }),
    );

    // Shop B cannot read shop A ticket
    prismaMock.user.findUnique.mockResolvedValue(otherShopAdmin);
    prismaMock.supportTicket.findFirst.mockResolvedValueOnce(null);
    const getB = await request(app)
      .get("/api/shop/support/55")
      .set("Cookie", cookieFor(otherShopAdmin.id));
    expect(getB.status).toBe(404);

    // Shop A can reply to answered ticket
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.$transaction.mockImplementation(async (cb: (tx: typeof prismaMock) => Promise<unknown>) => cb(prismaMock));
    prismaMock.supportTicket.findFirst
      .mockResolvedValueOnce({ id: 55, status: "answered" }) // reply lookup
      .mockResolvedValueOnce({
        id: 55,
        ticketNumber: "T-1055",
        shopId: 7,
        createdById: 1,
        title: "Service message from Support",
        category: "service",
        status: "open",
        lastMessageAt: new Date("2026-01-01T00:00:00Z"),
        closedAt: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        createdBy: { id: 1, name: "Super Admin" },
        messages: [
          {
            id: 2,
            ticketId: 55,
            senderId: 11,
            senderType: "shop",
            message: "Thanks",
            attachmentUrl: null,
            createdAt: new Date("2026-01-01T00:00:00Z"),
            sender: { id: 11, name: "Owner" },
          },
        ],
      });
    prismaMock.supportMessage.create.mockResolvedValue({ id: 2 });
    prismaMock.supportTicket.update.mockResolvedValue({ id: 55 });

    const reply = await request(app)
      .post("/api/shop/support/55/messages")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ message: "Thanks" });

    expect(reply.status).toBe(201);
    expect(prismaMock.supportTicket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "open" }),
      }),
    );
  });

  it("activating an inactive shop activates at most one inactive shop_admin", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.shop.findUnique
      .mockResolvedValueOnce(shopRecord(7, "inactive"))
      .mockResolvedValueOnce(shopRecord(8, "inactive"));
    prismaMock.shop.update
      .mockResolvedValueOnce(shopRecord(7, "active"))
      .mockResolvedValueOnce(shopRecord(8, "active"));
    prismaMock.user.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    prismaMock.user.findFirst.mockResolvedValue({ id: 11 });
    prismaMock.user.update.mockResolvedValue({ id: 11, status: "active" });

    const first = await request(app)
      .patch("/api/admin/super/shops/7")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ status: "active" });
    expect(first.status).toBe(200);
    expect(prismaMock.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          shopId: 7,
          status: "inactive",
          role: { name: "shop_admin" },
        },
        orderBy: [{ lastLoginAt: "desc" }, { id: "desc" }],
      }),
    );
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 11 },
      data: { status: "active" },
    });

    const second = await request(app)
      .patch("/api/admin/super/shops/8")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ status: "active" });
    expect(second.status).toBe(200);
    expect(prismaMock.user.update).toHaveBeenCalledTimes(1);
    expect(prismaMock.user.findFirst).toHaveBeenCalledTimes(1);
  });

  it("deactivating an active shop deactivates its shop_admin and revokes mobile refresh tokens", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.shop.findUnique.mockResolvedValue(shopRecord(7, "active"));
    prismaMock.shop.update.mockResolvedValue(shopRecord(7, "inactive"));
    prismaMock.user.findMany.mockResolvedValue([{ id: 11 }, { id: 12 }]);
    prismaMock.user.updateMany.mockResolvedValue({ count: 2 });
    prismaMock.refreshToken.updateMany.mockResolvedValue({ count: 2 });

    const res = await request(app)
      .patch("/api/admin/super/shops/7")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ status: "inactive" });

    expect(res.status).toBe(200);
    expect(prismaMock.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          shopId: 7,
          status: "active",
          role: { name: "shop_admin" },
        },
      }),
    );
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [11, 12] } },
      data: { status: "inactive" },
    });
    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: { in: [11, 12] }, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
