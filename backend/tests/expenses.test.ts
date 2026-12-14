import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  expenseHead: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  expenseVoucher: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    aggregate: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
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

function makeUser(overrides?: {
  id?: number;
  shopId?: number | null;
  roleName?: string;
  permissions?: Record<string, string[]>;
}) {
  const shopId = overrides?.shopId === undefined ? 7 : overrides.shopId;
  return {
    id: overrides?.id ?? 10,
    email: "owner@shop.com",
    name: "Shop Owner",
    status: "active",
    shopId,
    roleId: 2,
    role: {
      id: 2,
      name: overrides?.roleName ?? "shop_admin",
      displayName: "Shop Admin",
      permissions: overrides?.permissions ?? { expenses: ["read", "create", "update", "delete"] },
    },
    shop:
      shopId === null
        ? null
        : { id: shopId, name: "Shop 7", slug: "shop-7", status: "active" },
  };
}

function makeSuperAdmin() {
  return {
    id: 1,
    email: "super@example.com",
    name: "Super Admin",
    status: "active",
    shopId: null,
    roleId: 1,
    role: { id: 1, name: "super_admin", displayName: "Super Admin", permissions: { "*": ["*"] } },
    shop: null,
  };
}

function mockAuthed(user: ReturnType<typeof makeUser> | ReturnType<typeof makeSuperAdmin>) {
  prismaMock.user.findUnique.mockResolvedValue(user);
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
});

describe("Expense heads RBAC and isolation", () => {
  it("forbids super admin on shop expense endpoints", async () => {
    mockAuthed(makeSuperAdmin());
    const res = await request(app).get("/api/shop/expenses/heads").set("Cookie", authCookie(1));
    expect(res.status).toBe(403);
  });

  it("forbids staff without expenses read permission", async () => {
    mockAuthed(makeUser({ permissions: { orders: ["read"] } }));
    const res = await request(app).get("/api/shop/expenses/heads").set("Cookie", authCookie(10));
    expect(res.status).toBe(403);
  });

  it("returns 404 for cross-shop head update/delete", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseHead.findFirst.mockResolvedValue(null);

    const upd = await request(app)
      .put("/api/shop/expenses/heads/99")
      .set("Cookie", authCookie(10))
      .send({ title: "Rent", description: null });
    expect(upd.status).toBe(404);
    expect(prismaMock.expenseHead.findFirst).toHaveBeenCalledWith({ where: { id: 99, shopId: 7 }, select: { id: true } });

    prismaMock.expenseHead.findFirst.mockResolvedValue(null);
    const del = await request(app)
      .delete("/api/shop/expenses/heads/99")
      .set("Cookie", authCookie(10));
    expect(del.status).toBe(404);
  });
});

describe("Expense heads CRUD", () => {
  it("lists heads with voucherCount and q filter scoped to shop", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseHead.findMany.mockResolvedValue([
      { id: 1, title: "Rent", description: "Shop rent", createdAt: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date("2026-01-01T00:00:00Z"), _count: { vouchers: 2 } },
    ]);
    prismaMock.expenseHead.count.mockResolvedValue(1);

    const res = await request(app)
      .get("/api/shop/expenses/heads?q=ren")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.items[0]).toMatchObject({ id: 1, title: "Rent", voucherCount: 2 });
    expect(prismaMock.expenseHead.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ shopId: 7 }),
      }),
    );
  });

  it("creates head and audits", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseHead.findFirst.mockResolvedValue(null);
    prismaMock.expenseHead.create.mockResolvedValue({
      id: 5, shopId: 7, title: "Transport", description: null, createdAt: new Date(), updatedAt: new Date(),
    });

    const res = await request(app)
      .post("/api/shop/expenses/heads")
      .set("Cookie", authCookie(10))
      .send({ title: "Transport", description: "" });

    expect(res.status).toBe(201);
    expect(prismaMock.expenseHead.create).toHaveBeenCalledWith({
      data: { shopId: 7, title: "Transport", description: null },
    });
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "expense_head.create", entityType: "expense_head", entityId: "5" }),
      }),
    );
  });

  it("returns 409 duplicate title on create", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseHead.findFirst.mockResolvedValue({ id: 2 });

    const res = await request(app)
      .post("/api/shop/expenses/heads")
      .set("Cookie", authCookie(10))
      .send({ title: "Rent" });

    expect(res.status).toBe(409);
    expect(res.body.errors.title).toBe("An expense head with this title already exists.");
  });

  it("blocks delete when head has linked vouchers", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseHead.findFirst.mockResolvedValue({ id: 1, title: "Rent", _count: { vouchers: 3 } });

    const res = await request(app)
      .delete("/api/shop/expenses/heads/1")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(409);
    expect(res.body.message).toContain("linked vouchers");
    expect(prismaMock.expenseHead.delete).not.toHaveBeenCalled();
  });

  it("deletes head with no vouchers and audits", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseHead.findFirst.mockResolvedValue({ id: 1, title: "Rent", _count: { vouchers: 0 } });
    prismaMock.expenseHead.delete.mockResolvedValue({ id: 1 });

    const res = await request(app)
      .delete("/api/shop/expenses/heads/1")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(200);
    expect(prismaMock.expenseHead.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "expense_head.delete", entityId: "1" }) }),
    );
  });
});

describe("Expense vouchers", () => {
  it("lists vouchers with filters, summary, and decimal/date serialization", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseVoucher.findMany.mockResolvedValue([
      {
        id: 10,
        headId: 2,
        expenseDate: new Date("2026-12-01T00:00:00.000Z"),
        amount: { toString: () => "1500.50" },
        details: "FB ads",
        attachmentUrl: "/uploads/expenses/bill.webp",
        createdAt: new Date("2026-12-01T01:00:00Z"),
        updatedAt: new Date("2026-12-01T01:00:00Z"),
        head: { id: 2, title: "Marketing" },
        createdBy: { id: 10, name: "Shop Owner" },
      },
    ]);
    prismaMock.expenseVoucher.count.mockResolvedValue(1);
    prismaMock.expenseVoucher.aggregate.mockResolvedValue({ _sum: { amount: { toString: () => "1500.50" } }, _count: { _all: 1 } });
    prismaMock.expenseHead.count.mockResolvedValue(3);

    const res = await request(app)
      .get("/api/shop/expenses/vouchers?headId=2&dateFrom=2026-12-01&dateTo=2026-12-31&q=ads&page=1&limit=20")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.summary).toEqual({ totalAmount: 1500.5, totalVouchers: 1, headCount: 3 });
    const item = res.body.data.items[0];
    expect(item.date).toBe("2026-12-01");
    expect(item.amount).toBe(1500.5);
    expect(item.headTitle).toBe("Marketing");
    expect(item.attachmentUrl).toBe("/uploads/expenses/bill.webp");

    const call = prismaMock.expenseVoucher.findMany.mock.calls[0][0];
    expect(call.where.shopId).toBe(7);
    expect(call.where.headId).toBe(2);
    expect(call.where.expenseDate.gte).toEqual(new Date("2026-12-01T00:00:00.000Z"));
    expect(call.where.expenseDate.lte).toEqual(new Date("2026-12-31T00:00:00.000Z"));
  });

  it("rejects cross-shop headId on create with 422", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseHead.findFirst.mockResolvedValue(null); // not in shop

    const res = await request(app)
      .post("/api/shop/expenses/vouchers")
      .set("Cookie", authCookie(10))
      .send({
        headId: 999,
        date: "2026-12-01",
        amount: 100,
        details: "x",
        attachmentUrl: null,
      });

    expect(res.status).toBe(422);
    expect(res.body.errors.headId).toBe("Select a valid expense head.");
    expect(prismaMock.expenseVoucher.create).not.toHaveBeenCalled();
  });

  it("creates voucher, serializes response, and audits", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseHead.findFirst.mockResolvedValue({ id: 2 });
    prismaMock.expenseVoucher.create.mockResolvedValue({
      id: 11,
      headId: 2,
      expenseDate: new Date("2026-12-05T00:00:00.000Z"),
      amount: { toString: () => "99.99" },
      details: "Office supplies",
      attachmentUrl: "/uploads/expenses/receipt.webp",
      createdAt: new Date("2026-12-05T01:00:00Z"),
      updatedAt: new Date("2026-12-05T01:00:00Z"),
      head: { id: 2, title: "Utilities" },
      createdBy: { id: 10, name: "Shop Owner" },
    });

    const res = await request(app)
      .post("/api/shop/expenses/vouchers")
      .set("Cookie", authCookie(10))
      .send({
        headId: 2,
        date: "2026-12-05",
        amount: 99.994,
        details: "Office supplies",
        attachmentUrl: "/uploads/expenses/receipt.webp",
      });

    expect(res.status).toBe(201);
    expect(res.body.data.amount).toBe(99.99);
    expect(res.body.data.date).toBe("2026-12-05");
    const createArg = prismaMock.expenseVoucher.create.mock.calls[0][0];
    expect(createArg.data.shopId).toBe(7);
    expect(createArg.data.createdById).toBe(10);
    expect(createArg.data.expenseDate).toEqual(new Date("2026-12-05T00:00:00.000Z"));
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "expense_voucher.create", entityType: "expense_voucher" }) }),
    );
  });

  it("rejects external attachment URL and accepts local webp", async () => {
    mockAuthed(makeUser());

    const bad = await request(app)
      .post("/api/shop/expenses/vouchers")
      .set("Cookie", authCookie(10))
      .send({ headId: 2, date: "2026-12-05", amount: 10, details: "x", attachmentUrl: "https://evil.com/a.webp" });
    expect(bad.status).toBe(422);
    expect(bad.body.errors.attachmentUrl).toBeDefined();

    prismaMock.expenseHead.findFirst.mockResolvedValue({ id: 2 });
    prismaMock.expenseVoucher.create.mockResolvedValue({
      id: 12, headId: 2, expenseDate: new Date("2026-12-05T00:00:00.000Z"), amount: 10,
      details: "x", attachmentUrl: "/uploads/expenses/bill.webp", createdAt: new Date(), updatedAt: new Date(),
      head: { id: 2, title: "Utilities" }, createdBy: { id: 10, name: "Shop Owner" },
    });

    const ok = await request(app)
      .post("/api/shop/expenses/vouchers")
      .set("Cookie", authCookie(10))
      .send({ headId: 2, date: "2026-12-05", amount: 10, details: "x", attachmentUrl: "/uploads/expenses/bill.webp" });
    expect(ok.status).toBe(201);
  });

  it("returns 404 for cross-shop voucher update and 422 for cross-shop headId on update", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseVoucher.findFirst.mockResolvedValue(null);
    const notFound = await request(app)
      .put("/api/shop/expenses/vouchers/55")
      .set("Cookie", authCookie(10))
      .send({ headId: 2, date: "2026-12-05", amount: 10, details: "x" });
    expect(notFound.status).toBe(404);

    prismaMock.expenseVoucher.findFirst.mockResolvedValue({ id: 55 });
    prismaMock.expenseHead.findFirst.mockResolvedValue(null);
    const badHead = await request(app)
      .put("/api/shop/expenses/vouchers/55")
      .set("Cookie", authCookie(10))
      .send({ headId: 999, date: "2026-12-05", amount: 10, details: "x" });
    expect(badHead.status).toBe(422);
    expect(badHead.body.errors.headId).toBe("Select a valid expense head.");
  });

  it("deletes voucher scoped to shop and audits", async () => {
    mockAuthed(makeUser());
    prismaMock.expenseVoucher.findFirst.mockResolvedValue({ id: 55, headId: 2 });
    prismaMock.expenseVoucher.delete.mockResolvedValue({ id: 55 });

    const res = await request(app)
      .delete("/api/shop/expenses/vouchers/55")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(200);
    expect(prismaMock.expenseVoucher.delete).toHaveBeenCalledWith({ where: { id: 55 } });
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: "expense_voucher.delete", entityId: "55" }) }),
    );
  });
});

describe("Expense upload folder permission", () => {
  it("allows expenses create permission to upload to expenses folder (passes permission gate)", async () => {
    mockAuthed(makeUser({ permissions: { expenses: ["create"] } }));
    // No file attached -> controller returns 422 "Select an image..." after permission passes.
    const res = await request(app)
      .post("/api/uploads?folder=expenses")
      .set("Cookie", authCookie(10));
    expect(res.status).toBe(422);
    expect(res.body.message).toBe("Select an image file to upload.");
  });

  it("denies upload to expenses folder without expenses permission", async () => {
    mockAuthed(makeUser({ permissions: { orders: ["read"] } }));
    const res = await request(app)
      .post("/api/uploads?folder=expenses")
      .set("Cookie", authCookie(10));
    expect(res.status).toBe(403);
  });
});
