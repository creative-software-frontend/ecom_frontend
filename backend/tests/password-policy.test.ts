import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const shopAdmin = {
  id: 10,
  email: "owner@shop.com",
  name: "Owner",
  mobile: null,
  status: "active",
  shopId: 42,
  roleId: 1,
  passwordHash: "unused",
  role: {
    id: 1,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { users: ["read", "create"] },
  },
  shop: { id: 42, name: "Shop 42", slug: "shop-42", status: "active" },
};

const staffRole = {
  id: 3,
  name: "salesman",
  displayName: "Salesman",
  scope: "shop",
};

const prismaMock = {
  user: { findUnique: vi.fn(), create: vi.fn() },
  role: { findUnique: vi.fn() },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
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

const validUserBody = {
  email: "staff@shop.com",
  name: "Staff User",
  mobile: "",
  roleId: 3,
  status: "active",
};

describe("Password policy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.role.findUnique.mockResolvedValue(staffRole);
    prismaMock.user.create.mockResolvedValue({
      id: 99,
      email: validUserBody.email,
      name: validUserBody.name,
      mobile: null,
      roleId: staffRole.id,
      shopId: shopAdmin.shopId,
      status: validUserBody.status,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      role: staffRole,
    });
  });

  it("rejects a 7-character password with 422", async () => {
    const res = await request(app)
      .post("/api/shop/users")
      .set("Cookie", authCookie(shopAdmin.id))
      .send({ ...validUserBody, password: "1234567" });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.password).toBe(
      "Password must be at least 8 characters",
    );
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it("accepts an 8-character password", async () => {
    const res = await request(app)
      .post("/api/shop/users")
      .set("Cookie", authCookie(shopAdmin.id))
      .send({ ...validUserBody, password: "12345678" });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(prismaMock.user.create).toHaveBeenCalledTimes(1);
  });
});
