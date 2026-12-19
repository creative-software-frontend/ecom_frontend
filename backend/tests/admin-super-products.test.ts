import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  product: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

function superUser() {
  return {
    id: 1,
    email: "admin@example.com",
    name: "Super Admin",
    status: "active",
    shopId: null,
    roleId: 1,
    role: {
      id: 1,
      name: "super_admin",
      displayName: "Super Admin",
      permissions: {},
    },
    shop: null,
  };
}

function cookie(): string {
  return `admin_token=${jwt.sign({ id: 1 }, JWT_SECRET, { algorithm: "HS256", expiresIn: "1h" })}`;
}

describe("Super admin product guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(superUser());
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.product.findMany.mockResolvedValue([]);
  });

  it.each(["abc", "0", "-1"])(
    "rejects invalid shopId=%s with 422",
    async (shopId) => {
      const res = await request(app)
        .get(`/api/admin/super/products?shopId=${shopId}`)
        .set("Cookie", cookie());

      expect(res.status).toBe(422);
      expect(res.body.errors).toEqual({
        shopId: "shopId must be a positive integer",
      });
      expect(prismaMock.product.findMany).not.toHaveBeenCalled();
    },
  );

  it("returns 409 when blocking an already blocked product", async () => {
    prismaMock.product.findUnique.mockResolvedValue({ id: 5, isBlocked: true });

    const res = await request(app)
      .patch("/api/admin/super/products/5/block")
      .set("Cookie", cookie())
      .send({});

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Product is already blocked.");
    expect(prismaMock.product.update).not.toHaveBeenCalled();
  });

  it("returns 409 when unblocking an already unblocked product", async () => {
    prismaMock.product.findUnique.mockResolvedValue({ id: 5, isBlocked: false });

    const res = await request(app)
      .patch("/api/admin/super/products/5/unblock")
      .set("Cookie", cookie())
      .send({});

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Product is not blocked.");
    expect(prismaMock.product.update).not.toHaveBeenCalled();
  });
});
