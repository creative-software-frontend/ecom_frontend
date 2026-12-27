import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn(), count: vi.fn() },
  shop: { count: vi.fn() },
  role: { count: vi.fn() },
  demoRequest: {
    findFirst: vi.fn(),
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  auditLog: { create: vi.fn() },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { demoRequestRateLimit } = await import(
  "../src/routes/publicPlatform.routes.js"
);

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

function makeShopAdmin() {
  return {
    id: 10,
    email: "owner@example.com",
    name: "Shop Owner",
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
  fullName: " Ayesha Rahman ",
  email: " AYESHA@Example.COM ",
  phone: "01712345678",
  countryCode: "+880",
  countryName: "Bangladesh",
  whatsapp: "01712345679",
  company: "Acme Ltd",
  companySize: "11-50",
  service: "E-commerce",
  message: "We would like a product demo.",
  human: true,
};

const createdAt = new Date("2026-12-07T10:00:00.000Z");
const updatedAt = new Date("2026-12-07T10:05:00.000Z");

const demoRequestRow = {
  id: 5,
  fullName: "Ayesha Rahman",
  email: "ayesha@example.com",
  phone: "1712345678",
  countryCode: "+880",
  countryName: "Bangladesh",
  whatsapp: "1712345679",
  company: "Acme Ltd",
  companySize: "11-50",
  service: "E-commerce",
  message: "We would like a product demo.",
  status: "contacted",
  adminNote: "Called and scheduled a follow-up.",
  ipAddress: "127.0.0.1",
  reviewedAt: updatedAt,
  createdAt,
  updatedAt,
  reviewedBy: {
    id: 1,
    name: "Super Admin",
    email: "super@example.com",
  },
};

describe("Demo requests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });

    // The limiter keeps per-IP counters across tests in this file.
    for (const key of ["127.0.0.1", "::ffff:127.0.0.1", "::1"]) {
      demoRequestRateLimit.resetKey(key);
    }
  });

  describe("POST /api/public/demo-requests", () => {
    it("creates a new lead with normalized values", async () => {
      prismaMock.demoRequest.findFirst.mockResolvedValue(null);
      prismaMock.demoRequest.create.mockResolvedValue({
        id: 5,
        status: "new",
      });

      const res = await request(app)
        .post("/api/public/demo-requests")
        .send(validPayload);

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        success: true,
        data: { id: 5, status: "new" },
      });
      expect(prismaMock.demoRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email: "ayesha@example.com",
            status: "new",
            createdAt: { gte: expect.any(Date) },
          }),
        }),
      );
      expect(prismaMock.demoRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            fullName: "Ayesha Rahman",
            email: "ayesha@example.com",
            phone: "1712345678",
            countryCode: "+880",
            countryName: "Bangladesh",
            whatsapp: "1712345679",
            company: "Acme Ltd",
            companySize: "11-50",
            service: "E-commerce",
            status: "new",
          }),
        }),
      );
    });

    it.each([
      ["+88001712345678", "1712345678"],
      ["8801712345678", "1712345678"],
      ["01712345678", "1712345678"],
    ])(
      "strips the Bangladesh calling code and leading zero from %s",
      async (rawPhone, expectedNational) => {
        prismaMock.demoRequest.findFirst.mockResolvedValue(null);
        prismaMock.demoRequest.create.mockResolvedValue({
          id: 7,
          status: "new",
        });

        const res = await request(app)
          .post("/api/public/demo-requests")
          .send({
            ...validPayload,
            phone: rawPhone,
            whatsapp: rawPhone,
            countryCode: "+880",
            countryName: "Bangladesh",
          });

        expect(res.status).toBe(201);
        expect(prismaMock.demoRequest.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              phone: expectedNational,
              whatsapp: expectedNational,
              countryCode: "+880",
              countryName: "Bangladesh",
            }),
          }),
        );
      },
    );

    it("strips a pasted +91 calling code and leading zero", async () => {
      prismaMock.demoRequest.findFirst.mockResolvedValue(null);
      prismaMock.demoRequest.create.mockResolvedValue({
        id: 8,
        status: "new",
      });

      const res = await request(app)
        .post("/api/public/demo-requests")
        .send({
          ...validPayload,
          phone: "+91 09876543210",
          whatsapp: "+91 09876543210",
          countryCode: "+91",
          countryName: "India",
          countryIso: "IN",
        });

      expect(res.status).toBe(201);
      expect(prismaMock.demoRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            phone: "9876543210",
            whatsapp: "9876543210",
            countryCode: "+91",
            countryName: "India",
          }),
        }),
      );
    });

    it("derives the country from an international number when none is sent", async () => {
      prismaMock.demoRequest.findFirst.mockResolvedValue(null);
      prismaMock.demoRequest.create.mockResolvedValue({
        id: 9,
        status: "new",
      });

      const res = await request(app)
        .post("/api/public/demo-requests")
        .send({
          ...validPayload,
          phone: "+91 9876543210",
          whatsapp: null,
          countryCode: undefined,
          countryName: undefined,
        });

      expect(res.status).toBe(201);
      expect(prismaMock.demoRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            phone: "9876543210",
            whatsapp: null,
            countryCode: "+91",
            countryName: "India",
          }),
        }),
      );
    });

    it("rejects a national phone number that is too short", async () => {
      const res = await request(app)
        .post("/api/public/demo-requests")
        .send({ ...validPayload, phone: "12345" });

      expect(res.status).toBe(422);
      expect(res.body.errors?.phone).toBe(
        "Enter a valid phone number with 6 to 15 digits.",
      );
      expect(prismaMock.demoRequest.create).not.toHaveBeenCalled();
    });

    it("rejects a WhatsApp number that is too short", async () => {
      const res = await request(app)
        .post("/api/public/demo-requests")
        .send({ ...validPayload, whatsapp: "12345" });

      expect(res.status).toBe(422);
      expect(res.body.errors?.whatsapp).toBe(
        "Enter a valid WhatsApp number with 6 to 15 digits.",
      );
      expect(prismaMock.demoRequest.create).not.toHaveBeenCalled();
    });

    it("rejects a full name that is too short", async () => {
      const res = await request(app)
        .post("/api/public/demo-requests")
        .send({ ...validPayload, fullName: "A" });

      expect(res.status).toBe(422);
      expect(res.body.errors?.fullName).toBe(
        "Full name must be at least 2 characters",
      );
      expect(prismaMock.demoRequest.create).not.toHaveBeenCalled();
    });

    it("rejects missing phone and human confirmation with field errors", async () => {
      const res = await request(app)
        .post("/api/public/demo-requests")
        .send({ ...validPayload, phone: "", human: false });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.errors?.phone).toBe("Phone number is required");
      expect(res.body.errors?.human).toBe("Please confirm you are human.");
      expect(prismaMock.demoRequest.create).not.toHaveBeenCalled();
    });

    it("rejects a honeypot submission without touching the database", async () => {
      const res = await request(app)
        .post("/api/public/demo-requests")
        .send({ ...validPayload, website: "https://spam.example" });

      expect(res.status).toBe(422);
      expect(res.body).toEqual({
        success: false,
        message: "Request could not be submitted.",
      });
      expect(prismaMock.demoRequest.findFirst).not.toHaveBeenCalled();
      expect(prismaMock.demoRequest.create).not.toHaveBeenCalled();
    });

    it("enforces the duplicate-email cooldown for new leads", async () => {
      prismaMock.demoRequest.findFirst.mockResolvedValue({
        createdAt: new Date(Date.now() - 5 * 60 * 1000),
      });

      const res = await request(app)
        .post("/api/public/demo-requests")
        .send(validPayload);

      expect(res.status).toBe(429);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain("submitted recently");
      expect(res.body.retryAfterSeconds).toBeGreaterThan(0);
      expect(res.body.retryAfterSeconds).toBeLessThanOrEqual(3600);
      expect(prismaMock.demoRequest.create).not.toHaveBeenCalled();
    });

    it("rate limits the sixth request from the same IP", async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const res = await request(app)
          .post("/api/public/demo-requests")
          .send({});
        expect(res.status).toBe(422);
      }

      const limited = await request(app)
        .post("/api/public/demo-requests")
        .send({});

      expect(limited.status).toBe(429);
      expect(limited.body.message).toBe(
        "Too many demo requests. Please try again later.",
      );
    });
  });

  describe("GET /api/admin/super/demo-requests", () => {
    it("requires authentication", async () => {
      const res = await request(app).get("/api/admin/super/demo-requests");

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("blocks shop admins from the super admin list", async () => {
      prismaMock.user.findUnique.mockResolvedValue(makeShopAdmin());

      const res = await request(app)
        .get("/api/admin/super/demo-requests")
        .set("Cookie", authCookie(10));

      expect(res.status).toBe(403);
      expect(prismaMock.demoRequest.findMany).not.toHaveBeenCalled();
    });

    it("filters, paginates and returns status summary counts", async () => {
      prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());
      prismaMock.demoRequest.findMany.mockResolvedValue([demoRequestRow]);
      prismaMock.demoRequest.count.mockResolvedValue(7);
      prismaMock.demoRequest.groupBy.mockResolvedValue([
        { status: "new", _count: { _all: 4 } },
        { status: "contacted", _count: { _all: 2 } },
        { status: "scheduled", _count: { _all: 1 } },
        { status: "closed", _count: { _all: 0 } },
        { status: "spam", _count: { _all: 0 } },
      ]);

      const res = await request(app)
        .get(
          "/api/admin/super/demo-requests?status=new&q=ayesha&page=2&limit=5",
        )
        .set("Cookie", authCookie(1));

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        page: 2,
        limit: 5,
        total: 7,
        summary: {
          newCount: 4,
          contactedCount: 2,
          scheduledCount: 1,
          closedCount: 0,
          spamCount: 0,
          total: 7,
        },
      });
      expect(res.body.data.items).toHaveLength(1);
      expect(res.body.data.items[0]).toMatchObject({
        id: 5,
        fullName: "Ayesha Rahman",
        email: "ayesha@example.com",
        countryCode: "+880",
        countryName: "Bangladesh",
        whatsapp: "1712345679",
        status: "contacted",
        reviewedBy: {
          id: 1,
          name: "Super Admin",
        },
      });

      expect(prismaMock.demoRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: "new",
            OR: [
              { fullName: { contains: "ayesha" } },
              { email: { contains: "ayesha" } },
              { phone: { contains: "ayesha" } },
              { whatsapp: { contains: "ayesha" } },
              { company: { contains: "ayesha" } },
              { countryName: { contains: "ayesha" } },
            ],
          },
          skip: 5,
          take: 5,
        }),
      );
    });
  });

  describe("PATCH /api/admin/super/demo-requests/:id", () => {
    it("returns 404 for malformed and missing demo request ids", async () => {
      prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());

      const malformed = await request(app)
        .patch("/api/admin/super/demo-requests/not-a-number")
        .set("Cookie", authCookie(1))
        .send({ status: "contacted" });

      expect(malformed.status).toBe(404);
      expect(malformed.body.message).toBe("Demo request not found.");

      prismaMock.demoRequest.findUnique.mockResolvedValue(null);

      const missing = await request(app)
        .patch("/api/admin/super/demo-requests/999")
        .set("Cookie", authCookie(1))
        .send({ status: "contacted" });

      expect(missing.status).toBe(404);
      expect(missing.body.message).toBe("Demo request not found.");
    });

    it("requires a status or admin note", async () => {
      prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());

      const res = await request(app)
        .patch("/api/admin/super/demo-requests/5")
        .set("Cookie", authCookie(1))
        .send({});

      expect(res.status).toBe(422);
      expect(res.body.errors?.status).toBe(
        "Provide a status or an admin note.",
      );
    });

    it("updates status, records the reviewer and writes an audit log", async () => {
      prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());
      prismaMock.demoRequest.findUnique.mockResolvedValue({
        id: 5,
        status: "new",
        company: "Acme Ltd",
      });
      prismaMock.demoRequest.update.mockResolvedValue(demoRequestRow);

      const res = await request(app)
        .patch("/api/admin/super/demo-requests/5")
        .set("Cookie", authCookie(1))
        .send({
          status: "contacted",
          adminNote: "Called and scheduled a follow-up.",
        });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: 5,
        status: "contacted",
        adminNote: "Called and scheduled a follow-up.",
      });
      expect(prismaMock.demoRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 5 },
          data: expect.objectContaining({
            status: "contacted",
            adminNote: "Called and scheduled a follow-up.",
            reviewedById: 1,
            reviewedAt: expect.any(Date),
          }),
        }),
      );
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "demo_request.update",
            entityType: "demo_request",
            entityId: "5",
            metadata: {
              leadId: 5,
              status: "contacted",
              previousStatus: "new",
              company: "Acme Ltd",
            },
          }),
        }),
      );
    });
  });

  describe("DELETE /api/admin/super/demo-requests/:id", () => {
    it("returns 404 for malformed and missing demo request ids", async () => {
      prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());

      const malformed = await request(app)
        .delete("/api/admin/super/demo-requests/nope")
        .set("Cookie", authCookie(1));

      expect(malformed.status).toBe(404);
      expect(malformed.body.message).toBe("Demo request not found.");

      prismaMock.demoRequest.findUnique.mockResolvedValue(null);

      const missing = await request(app)
        .delete("/api/admin/super/demo-requests/999")
        .set("Cookie", authCookie(1));

      expect(missing.status).toBe(404);
      expect(missing.body.message).toBe("Demo request not found.");
    });

    it("deletes the lead and writes an audit log", async () => {
      prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());
      prismaMock.demoRequest.findUnique.mockResolvedValue({
        id: 5,
        status: "spam",
        company: "Acme Ltd",
      });
      prismaMock.demoRequest.delete.mockResolvedValue({ id: 5 });

      const res = await request(app)
        .delete("/api/admin/super/demo-requests/5")
        .set("Cookie", authCookie(1));

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { id: 5 } });
      expect(prismaMock.demoRequest.delete).toHaveBeenCalledWith({
        where: { id: 5 },
      });
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "demo_request.delete",
            entityType: "demo_request",
            entityId: "5",
            metadata: {
              leadId: 5,
              status: "spam",
              company: "Acme Ltd",
            },
          }),
        }),
      );
    });
  });

  describe("GET /api/admin/super/sidebar-stats", () => {
    it("includes the new demo request badge count", async () => {
      prismaMock.user.findUnique.mockResolvedValue(makeSuperAdmin());
      prismaMock.user.count.mockResolvedValue(8);
      prismaMock.shop.count.mockResolvedValue(3);
      prismaMock.role.count.mockResolvedValue(5);
      prismaMock.demoRequest.count.mockResolvedValue(4);

      const res = await request(app)
        .get("/api/admin/super/sidebar-stats")
        .set("Cookie", authCookie(1));

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        totalUsers: 8,
        totalShops: 3,
        totalRoles: 5,
        newDemoRequests: 4,
      });
      expect(prismaMock.demoRequest.count).toHaveBeenCalledWith({
        where: { status: "new" },
      });
    });
  });
});
