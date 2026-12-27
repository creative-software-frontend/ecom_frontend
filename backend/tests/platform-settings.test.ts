import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  platformSettings: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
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

function makeSuperAdmin() {
  return {
    id: 1,
    email: "super@example.com",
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
}

function makeShopUser() {
  return {
    id: 10,
    email: "shop@example.com",
    name: "Shop User",
    status: "active",
    shopId: 42,
    roleId: 2,
    role: {
      id: 2,
      name: "shop_admin",
      displayName: "Shop Admin",
      permissions: { "*": ["*"] },
    },
    shop: { id: 42, name: "Shop 42", slug: "shop-42", status: "active" },
  };
}

const validPayload = {
  companyName: "DZKOM",
  tagline: "Smart Order Management",
  logoUrl: "/uploads/logos/logo.webp",
  hotline: "01891614300",
  whatsappNumber: "8801891614300",
  supportHours: "9 AM – 10 PM",
  supportEmail: "hello@dzkom.com",
  officeAddress: "Level 5, Gulshan Avenue, Dhaka 1212, Bangladesh",
  facebookUrl: "https://facebook.com/dzkom",
  xUrl: "https://x.com/dzkom",
  linkedinUrl: "https://linkedin.com/company/dzkom",
  instagramUrl: "https://instagram.com/dzkom",
  youtubeUrl: "https://youtube.com/@dzkom",
  copyrightText: "© 2026 DZKOM. All rights reserved.",
};

const savedRow = {
  id: 1,
  ...validPayload,
  updatedAt: new Date("2026-12-07T10:00:00.000Z"),
};

describe("Platform company information", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  it("returns defaults from the public endpoint when no row exists", async () => {
    prismaMock.platformSettings.findUnique.mockResolvedValue(null);

    const res = await request(app).get("/api/public/company-info");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      companyName: "DZKOM",
      tagline: "Smart Order Management",
      hotline: "01891614300",
      whatsappNumber: "8801891614300",
      supportHours: "9 AM – 10 PM",
      supportEmail: "hello@dzkom.com",
    });
    expect(res.body.data).not.toHaveProperty("updatedAt");
  });

  it("returns saved DB values from the public endpoint", async () => {
    prismaMock.platformSettings.findUnique.mockResolvedValue(savedRow);

    const res = await request(app).get("/api/public/company-info");

    expect(res.status).toBe(200);
    expect(res.body.data.companyName).toBe("DZKOM");
    expect(res.body.data.facebookUrl).toBe("https://facebook.com/dzkom");
  });

  it("requires authentication for the super admin endpoint", async () => {
    const res = await request(app).get("/api/admin/super/company-info");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("requires authentication for super admin updates", async () => {
    const res = await request(app)
      .put("/api/admin/super/company-info")
      .send(validPayload);
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("blocks non-super-admin users from super admin company info", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeShopUser());

    const res = await request(app)
      .get("/api/admin/super/company-info")
      .set("Cookie", authCookie(10));

    expect(res.status).toBe(403);
  });

  it("blocks non-super-admin users from updating company info", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeShopUser());

    const res = await request(app)
      .put("/api/admin/super/company-info")
      .set("Cookie", authCookie(10))
      .send(validPayload);

    expect(res.status).toBe(403);
    expect(prismaMock.platformSettings.upsert).not.toHaveBeenCalled();
  });

  it("returns current values for a super admin", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());
    prismaMock.platformSettings.findUnique.mockResolvedValue(savedRow);

    const res = await request(app)
      .get("/api/admin/super/company-info")
      .set("Cookie", authCookie(1));

    expect(res.status).toBe(200);
    expect(res.body.data.companyName).toBe("DZKOM");
  });

  it("rejects invalid email and javascript: URLs (422)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());

    const res = await request(app)
      .put("/api/admin/super/company-info")
      .set("Cookie", authCookie(1))
      .send({
        ...validPayload,
        supportEmail: "not-an-email",
        logoUrl: "javascript:alert(1)",
        facebookUrl: "javascript:alert(1)",
      });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.supportEmail).toBeDefined();
    expect(res.body.errors.logoUrl).toBeDefined();
    expect(res.body.errors.facebookUrl).toBeDefined();
    expect(prismaMock.platformSettings.upsert).not.toHaveBeenCalled();
  });

  it("saves valid company info and records an audit entry", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());
    prismaMock.platformSettings.upsert.mockResolvedValue(savedRow);

    const res = await request(app)
      .put("/api/admin/super/company-info")
      .set("Cookie", authCookie(1))
      .send(validPayload);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(prismaMock.platformSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1 },
        create: expect.objectContaining({ id: 1, companyName: "DZKOM" }),
        update: expect.objectContaining({ companyName: "DZKOM" }),
      }),
    );

    // logAudit is fire-and-forget — let the pending promise settle.
    await new Promise((resolve) => setImmediate(resolve));

    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "platform.company_info.update",
          entityType: "platform_settings",
          entityId: "1",
        }),
      }),
    );
  });
});
