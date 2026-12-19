import jwt from "jsonwebtoken";
import { Prisma } from "../generated/prisma/client.js";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn(), update: vi.fn() },
  shop: { findUnique: vi.fn() },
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

const shopUser = {
  id: 10,
  email: "owner@shop42.com",
  name: "Shop Owner",
  passwordHash: "hashed",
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

function updatedUser(email: string) {
  return { ...shopUser, email, shopId: shopUser.shopId };
}

describe("Auth hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  it("returns 422 for an invalid profile email", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopUser);

    const res = await request(app)
      .put("/api/auth/profile")
      .set("Cookie", authCookie(shopUser.id))
      .send({ email: "not-an-email" });

    expect(res.status).toBe(422);
    expect(res.body.errors.email).toBeDefined();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("returns 409 for an email already in use", async () => {
    prismaMock.user.findUnique
      .mockResolvedValueOnce(shopUser)
      .mockResolvedValueOnce({ id: 99 });

    const res = await request(app)
      .put("/api/auth/profile")
      .set("Cookie", authCookie(shopUser.id))
      .send({ email: "taken@example.com" });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("This email is already in use");
    expect(res.body.errors.email).toBe("This email is already in use");
  });

  it("returns 409 when a concurrent profile update hits P2002", async () => {
    prismaMock.user.findUnique
      .mockResolvedValueOnce(shopUser)
      .mockResolvedValueOnce(null);
    prismaMock.user.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
        meta: { target: ["email"] },
      }),
    );

    const res = await request(app)
      .put("/api/auth/profile")
      .set("Cookie", authCookie(shopUser.id))
      .send({ email: "race@example.com" });

    expect(res.status).toBe(409);
    expect(res.body.errors.email).toBe("This email is already in use");
  });

  it("writes an audit log only when the profile email actually changes", async () => {
    prismaMock.user.update.mockResolvedValue(shopUser);

    const unchanged = await request(app)
      .put("/api/auth/profile")
      .set("Cookie", authCookie(shopUser.id))
      .send({ email: shopUser.email });

    expect(unchanged.status).toBe(200);
    expect(prismaMock.auditLog.create).not.toHaveBeenCalled();

    prismaMock.user.update.mockResolvedValue(updatedUser("new@example.com"));

    const changed = await request(app)
      .put("/api/auth/profile")
      .set("Cookie", authCookie(shopUser.id))
      .send({ email: "new@example.com" });

    expect(changed.status).toBe(200);
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "user.email_update",
          userId: 10,
          shopId: 42,
          metadata: {
            previousEmail: shopUser.email,
            newEmail: "new@example.com",
          },
        }),
      }),
    );
  });

  it("returns 500 when requireAuth fails during the user DB lookup", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      prismaMock.user.findUnique.mockImplementation(() =>
        Promise.reject(new Error("DB offline")),
      );

      const res = await request(app)
        .get("/api/auth/me")
        .set("Cookie", authCookie(shopUser.id));

      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        success: false,
        message: "Internal server error",
      });
      expect(errorSpy).toHaveBeenCalledWith(
        "requireAuth failed:",
        expect.any(Error),
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});
