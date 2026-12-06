import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn() },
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

const shopStaffNoUploadPerms = {
  id: 10,
  email: "staff@shop.com",
  name: "Staff",
  status: "active",
  shopId: 7,
  roleId: 4,
  role: {
    id: 4,
    name: "support_staff",
    displayName: "Support Staff",
    permissions: { support: ["read", "create", "update"] },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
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

describe("support attachments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("allows POST /api/uploads?folder=support for authenticated shop staff without product/settings permissions", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopStaffNoUploadPerms);

    // Invalid file payload is fine; we assert it gets past auth/permission and reaches controller validation.
    const res = await request(app)
      .post("/api/uploads?folder=support")
      .set("Cookie", cookieFor(shopStaffNoUploadPerms.id));

    expect(res.status).toBe(422);
    expect(res.body.message).toBe("Select an image file to upload.");
  });

  it("creates ticket with valid local support attachment and rejects external https attachment", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    // invalid external URL
    const bad = await request(app)
      .post("/api/shop/support")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        category: "pickup",
        message: "Need help",
        attachmentUrl: "https://evil.com/x.webp",
      });

    expect(bad.status).toBe(422);
    expect(bad.body.errors?.attachmentUrl).toContain("Invalid support attachment path");

    // valid local path
    prismaMock.$transaction.mockImplementation(async (cb: (tx: typeof prismaMock) => Promise<unknown>) => cb(prismaMock));
    prismaMock.supportTicket.create.mockResolvedValue({ id: 55 });
    prismaMock.supportTicket.update.mockResolvedValue({ id: 55 });
    prismaMock.supportMessage.create.mockResolvedValue({ id: 1 });
    prismaMock.supportTicket.findFirst.mockResolvedValue({
      id: 55,
      ticketNumber: "T-1055",
      shopId: 7,
      createdById: 11,
      title: "Pickup request",
      category: "pickup",
      status: "open",
      lastMessageAt: new Date("2026-01-01T00:00:00Z"),
      closedAt: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
      createdBy: { id: 11, name: "Owner" },
      messages: [
        {
          id: 1,
          ticketId: 55,
          senderId: 11,
          senderType: "shop",
          message: "Need help",
          attachmentUrl: "/uploads/support/proof.webp",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          sender: { id: 11, name: "Owner" },
        },
      ],
    });

    const ok = await request(app)
      .post("/api/shop/support")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        category: "pickup",
        message: "Need help",
        attachmentUrl: "/uploads/support/proof.webp",
      });

    expect(ok.status).toBe(201);
    expect(prismaMock.supportMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          attachmentUrl: "/uploads/support/proof.webp",
        }),
      })
    );
    expect(ok.body.data.messages[0].attachmentUrl).toBe("/uploads/support/proof.webp");
  });

  it("allows image-only reply and rejects empty reply", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.$transaction.mockImplementation(async (cb: (tx: typeof prismaMock) => Promise<unknown>) => cb(prismaMock));

    prismaMock.supportTicket.findFirst
      .mockResolvedValueOnce({ id: 55, status: "open" }) // existing lookup
      .mockResolvedValueOnce({
        id: 55,
        ticketNumber: "T-1055",
        shopId: 7,
        createdById: 11,
        title: "Pickup request",
        category: "pickup",
        status: "open",
        lastMessageAt: new Date("2026-01-01T00:00:00Z"),
        closedAt: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        createdBy: { id: 11, name: "Owner" },
        messages: [
          {
            id: 2,
            ticketId: 55,
            senderId: 11,
            senderType: "shop",
            message: "",
            attachmentUrl: "/uploads/support/only.webp",
            createdAt: new Date("2026-01-01T00:00:00Z"),
            sender: { id: 11, name: "Owner" },
          },
        ],
      });
    prismaMock.supportMessage.create.mockResolvedValue({ id: 2 });
    prismaMock.supportTicket.update.mockResolvedValue({ id: 55 });

    const imageOnly = await request(app)
      .post("/api/shop/support/55/messages")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ message: "", attachmentUrl: "/uploads/support/only.webp" });

    expect(imageOnly.status).toBe(201);
    expect(prismaMock.supportMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          message: "",
          attachmentUrl: "/uploads/support/only.webp",
        }),
      })
    );

    const empty = await request(app)
      .post("/api/shop/support/55/messages")
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ message: "", attachmentUrl: null });

    expect(empty.status).toBe(422);
    expect(empty.body.errors?.message).toContain("Message or image attachment is required");
  });
});
