import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  role: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  shop: { findUnique: vi.fn() },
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

const superAdmin = {
  id: 1,
  email: "super@dzkom.com",
  name: "Super Admin",
  mobile: null,
  status: "active",
  shopId: null,
  roleId: 1,
  role: {
    id: 1,
    name: "super_admin",
    displayName: "Super Admin",
    scope: "platform",
    permissions: { "*": ["*"] },
  },
  shop: null,
};

const shopAdmin = {
  id: 10,
  email: "owner@shop42.com",
  name: "Owner",
  mobile: null,
  status: "active",
  shopId: 42,
  roleId: 3,
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    scope: "shop",
    permissions: { "*": ["*"] },
  },
  shop: { id: 42, name: "Shop 42", slug: "shop-42", status: "active" },
};

const salesmanUser = {
  id: 11,
  email: "sales@shop42.com",
  name: "Salesman",
  mobile: null,
  status: "active",
  shopId: 42,
  roleId: 4,
  role: {
    id: 4,
    name: "salesman",
    displayName: "Salesman",
    scope: "shop",
    permissions: { orders: ["read", "update"] },
  },
  shop: { id: 42, name: "Shop 42", slug: "shop-42", status: "active" },
};

describe("Super Admin Users & Roles + Shop Staff isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(
      async (cb: (tx: typeof prismaMock) => Promise<unknown>) => cb(prismaMock)
    );
  });

  it("blocks updating shopId on a platform super_admin without changing roleId (422)", async () => {
    prismaMock.user.findUnique
      .mockResolvedValueOnce(superAdmin)
      .mockResolvedValueOnce({
        id: 2,
        email: "other@dzkom.com",
        roleId: 1,
        shopId: null,
        status: "active",
        role: { id: 1, name: "super_admin", scope: "platform" },
      });

    const res = await request(app)
      .patch("/api/admin/super/users/2")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ shopId: 42 });

    expect(res.status).toBe(422);
    expect(res.body.errors?.shopId).toMatch(/Platform roles/i);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("blocks setting shopId=null on a shop-scoped user without changing roleId (422)", async () => {
    prismaMock.user.findUnique
      .mockResolvedValueOnce(superAdmin)
      .mockResolvedValueOnce({
        id: 10,
        email: "owner@shop42.com",
        roleId: 3,
        shopId: 42,
        status: "active",
        role: { id: 3, name: "shop_admin", scope: "shop" },
      });

    const res = await request(app)
      .patch("/api/admin/super/users/10")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ shopId: null });

    expect(res.status).toBe(422);
    expect(res.body.errors?.shopId).toMatch(/Shop is required/i);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("rejects creating a shop user with a non-existent shopId (422)", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(superAdmin);
    prismaMock.role.findUnique.mockResolvedValue({
      id: 3,
      name: "shop_admin",
      scope: "shop",
    });
    prismaMock.shop.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/admin/super/users")
      .set("Cookie", authCookie(superAdmin.id))
      .send({
        email: "new@shop.com",
        name: "New Owner",
        password: "Password123!",
        roleId: 3,
        shopId: 9999,
      });

    expect(res.status).toBe(422);
    expect(res.body.errors?.shopId).toBe("Shop not found");
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it("protects the last active super_admin from deactivation and self-delete (403)", async () => {
    prismaMock.user.findUnique
      .mockResolvedValueOnce(superAdmin)
      .mockResolvedValueOnce({
        id: 2,
        roleId: 1,
        shopId: null,
        status: "active",
        role: { id: 1, name: "super_admin", scope: "platform" },
      });
    prismaMock.user.count.mockResolvedValue(0);

    const deactivate = await request(app)
      .patch("/api/admin/super/users/2")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ status: "inactive" });
    expect(deactivate.status).toBe(403);

    prismaMock.user.findUnique.mockResolvedValueOnce(superAdmin);
    const selfDelete = await request(app)
      .delete(`/api/admin/super/users/${superAdmin.id}`)
      .set("Cookie", authCookie(superAdmin.id));
    expect(selfDelete.status).toBe(403);
  });

  it("rejects unknown permission keys on role creation and protects system/assigned roles", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const badPerm = await request(app)
      .post("/api/admin/super/roles")
      .set("Cookie", authCookie(superAdmin.id))
      .send({
        displayName: "Bad Role",
        scope: "shop",
        permissions: { invalidModule: ["read"] },
      });
    expect(badPerm.status).toBe(422);

    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 1,
      name: "super_admin",
      isSystem: true,
    });
    const modSuper = await request(app)
      .patch("/api/admin/super/roles/1")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ permissions: { products: ["read"] } });
    expect(modSuper.status).toBe(403);

    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "shop_admin",
      isSystem: true,
      _count: { users: 0 },
    });
    const delSystem = await request(app)
      .delete("/api/admin/super/roles/3")
      .set("Cookie", authCookie(superAdmin.id));
    expect(delSystem.status).toBe(403);

    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 9,
      name: "custom_role",
      isSystem: false,
      _count: { users: 2 },
    });
    const delAssigned = await request(app)
      .delete("/api/admin/super/roles/9")
      .set("Cookie", authCookie(superAdmin.id));
    expect(delAssigned.status).toBe(409);
  });

  it("enforces shop_admin-only access, prevents role escalation, and isolates shop staff updates", async () => {
    // Non-shop_admin staff cannot manage shop users
    prismaMock.user.findUnique.mockResolvedValueOnce(salesmanUser);
    const staffDenied = await request(app)
      .get("/api/shop/users")
      .set("Cookie", authCookie(salesmanUser.id));
    expect(staffDenied.status).toBe(403);

    // Shop admin cannot assign shop_admin or platform role to staff
    prismaMock.user.findUnique.mockResolvedValueOnce(shopAdmin);
    prismaMock.role.findUnique.mockResolvedValueOnce({
      id: 3,
      name: "shop_admin",
      scope: "shop",
    });
    const escalate = await request(app)
      .post("/api/shop/users")
      .set("Cookie", authCookie(shopAdmin.id))
      .send({
        email: "x@shop42.com",
        name: "X",
        password: "Password123!",
        roleId: 3,
      });
    expect(escalate.status).toBe(422);

    // Cross-shop staff returns 404
    prismaMock.user.findUnique.mockResolvedValueOnce(shopAdmin);
    prismaMock.user.findFirst.mockResolvedValueOnce(null);
    const crossShop = await request(app)
      .patch("/api/shop/users/888")
      .set("Cookie", authCookie(shopAdmin.id))
      .send({ name: "Updated" });
    expect(crossShop.status).toBe(404);
    expect(prismaMock.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 888, shopId: 42 },
      }),
    );

    // Shop admin cannot modify self here (403)
    prismaMock.user.findUnique.mockResolvedValueOnce(shopAdmin);
    prismaMock.user.findFirst.mockResolvedValueOnce(shopAdmin);
    const selfMod = await request(app)
      .patch(`/api/shop/users/${shopAdmin.id}`)
      .set("Cookie", authCookie(shopAdmin.id))
      .send({ status: "inactive" });
    expect(selfMod.status).toBe(403);
  });

  it("createUser rejects a second active super_admin with 409", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(superAdmin);
    prismaMock.role.findUnique.mockResolvedValue({
      id: 1,
      name: "super_admin",
      displayName: "Super Admin",
      scope: "platform",
    });
    prismaMock.user.count.mockResolvedValue(1);

    const res = await request(app)
      .post("/api/admin/super/users")
      .set("Cookie", authCookie(superAdmin.id))
      .send({
        email: "second@dzkom.com",
        name: "Second Super",
        password: "Password123!",
        roleId: 1,
        shopId: null,
        status: "active",
      });

    expect(res.status).toBe(409);
    expect(res.body.errors?.roleId).toMatch(/Only one active super admin/i);
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it("createUser rejects a second active shop_admin for the same shop with 409", async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(superAdmin);
    prismaMock.role.findUnique.mockResolvedValue({
      id: 3,
      name: "shop_admin",
      displayName: "Shop Admin",
      scope: "shop",
    });
    prismaMock.shop.findUnique.mockResolvedValue({ id: 42 });
    prismaMock.user.count.mockResolvedValue(1);

    const res = await request(app)
      .post("/api/admin/super/users")
      .set("Cookie", authCookie(superAdmin.id))
      .send({
        email: "owner2@shop42.com",
        name: "Second Owner",
        password: "Password123!",
        roleId: 3,
        shopId: 42,
        status: "active",
      });

    expect(res.status).toBe(409);
    expect(res.body.errors?.roleId).toMatch(
      /already has an active shop admin/i
    );
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it("updateUser rejects promoting a second active super_admin with 409", async () => {
    prismaMock.user.findUnique
      .mockResolvedValueOnce(superAdmin)
      .mockResolvedValueOnce({
        id: 3,
        email: "staff@shop42.com",
        roleId: 4,
        shopId: 42,
        status: "active",
        role: { id: 4, name: "salesman", scope: "shop" },
      });
    prismaMock.role.findUnique.mockResolvedValue({
      id: 1,
      name: "super_admin",
      displayName: "Super Admin",
      scope: "platform",
    });
    prismaMock.user.count.mockResolvedValue(1);

    const res = await request(app)
      .patch("/api/admin/super/users/3")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ roleId: 1, shopId: null, status: "active" });

    expect(res.status).toBe(409);
    expect(res.body.errors?.roleId).toMatch(/Only one active super admin/i);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("updateUser rejects moving/activating a second active shop_admin with 409", async () => {
    prismaMock.user.findUnique
      .mockResolvedValueOnce(superAdmin)
      .mockResolvedValueOnce({
        id: 12,
        email: "owner@shop43.com",
        roleId: 3,
        shopId: 43,
        status: "inactive",
        role: {
          id: 3,
          name: "shop_admin",
          displayName: "Shop Admin",
          scope: "shop",
        },
      });
    prismaMock.shop.findUnique.mockResolvedValue({ id: 42 });
    prismaMock.user.count.mockResolvedValue(1);

    const res = await request(app)
      .patch("/api/admin/super/users/12")
      .set("Cookie", authCookie(superAdmin.id))
      .send({ shopId: 42, status: "active" });

    expect(res.status).toBe(409);
    expect(res.body.errors?.roleId).toMatch(
      /already has an active shop admin/i
    );
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});
