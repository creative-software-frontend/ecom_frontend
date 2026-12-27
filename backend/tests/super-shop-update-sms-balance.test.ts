import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() },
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

describe("PATCH /api/admin/super/shops/:id smsBalance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  it("updates smsBalance as Decimal and logs previous/new balance", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.shop.findUnique.mockResolvedValue({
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
      accountBalance: "100.00",
      smsBalance: "35.50",
      orderFee: "2.00",
    });
    prismaMock.shop.update.mockResolvedValue({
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
      updatedAt: new Date("2026-01-02T00:00:00Z"),
      accountBalance: "100.00",
      smsBalance: "120.25",
      orderFee: "2.00",
    });

    const res = await request(app)
      .patch("/api/admin/super/shops/7")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ smsBalance: 120.25 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.smsBalance).toBe(120.25);

    expect(prismaMock.shop.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7 },
        data: expect.objectContaining({
          smsBalance: expect.objectContaining({
            // Prisma.Decimal instance; verify it stringifies to the value
          }),
        }),
      }),
    );
    const updateArg = prismaMock.shop.update.mock.calls[0][0];
    expect(String(updateArg.data.smsBalance)).toBe("120.25");

    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "shop.update",
          entityType: "shop",
          entityId: "7",
          metadata: expect.objectContaining({
            previousSmsBalance: 35.5,
            smsBalance: 120.25,
          }),
        }),
      }),
    );
  });

  it("accepts zero smsBalance", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.shop.findUnique.mockResolvedValue({
      id: 7,
      name: "Shop 7",
      slug: "shop-7",
      status: "active",
      division: "Dhaka",
      ownerName: "Owner",
      mobile: null,
      address: null,
      trialEndsAt: null,
      expiryDate: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
      accountBalance: "0",
      smsBalance: "10.00",
      orderFee: "2.00",
    });
    prismaMock.shop.update.mockResolvedValue({
      id: 7,
      name: "Shop 7",
      slug: "shop-7",
      status: "active",
      division: "Dhaka",
      ownerName: "Owner",
      mobile: null,
      address: null,
      trialEndsAt: null,
      expiryDate: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-02T00:00:00Z"),
      accountBalance: "0",
      smsBalance: "0",
      orderFee: "2.00",
    });

    const res = await request(app)
      .patch("/api/admin/super/shops/7")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ smsBalance: 0 });

    expect(res.status).toBe(200);
    expect(res.body.data.smsBalance).toBe(0);
    const updateArg = prismaMock.shop.update.mock.calls[0][0];
    expect(String(updateArg.data.smsBalance)).toBe("0");
  });

  it("rejects negative smsBalance with 422", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const res = await request(app)
      .patch("/api/admin/super/shops/7")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ smsBalance: -5 });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.errors?.smsBalance).toBe("SMS balance cannot be negative");
    expect(prismaMock.shop.update).not.toHaveBeenCalled();
  });

  it("rejects NaN smsBalance with 422", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const res = await request(app)
      .patch("/api/admin/super/shops/7")
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ smsBalance: "abc" });

    expect(res.status).toBe(422);
    expect(res.body.errors?.smsBalance).toBeTruthy();
    expect(prismaMock.shop.update).not.toHaveBeenCalled();
  });
});
