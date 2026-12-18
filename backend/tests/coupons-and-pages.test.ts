import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const txMock = {
  page: { create: vi.fn(), update: vi.fn() },
  pageRevision: { create: vi.fn() },
};

const prismaMock = {
  user: { findUnique: vi.fn() },
  coupon: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    groupBy: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  page: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    delete: vi.fn(),
  },
  pageRevision: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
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

const shopAdmin = {
  id: 10,
  email: "owner@shop42.com",
  name: "Owner",
  status: "active",
  shopId: 42,
  roleId: 3,
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: {
      coupons: ["read", "create", "update", "delete"],
      pages: ["read", "create", "update", "delete"],
    },
  },
  shop: { id: 42, name: "Shop 42", slug: "shop-42", status: "active" },
};

describe("Shop Coupons & CMS Pages invariants", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.$transaction.mockImplementation(async (cb: unknown) =>
      (cb as (tx: typeof txMock) => Promise<unknown>)(txMock),
    );
  });

  it("rejects past coupon expiry, >100% discount, usageLimit < used, and deleting used coupons", async () => {
    const pastRes = await request(app)
      .post("/api/shop/coupons")
      .set("Cookie", authCookie(10))
      .send({
        code: "PAST10",
        discountType: "percentage",
        discountValue: 10,
        expiresAt: new Date(Date.now() - 86_400_000).toISOString(),
      });
    expect(pastRes.status).toBe(422);

    const over100 = await request(app)
      .post("/api/shop/coupons")
      .set("Cookie", authCookie(10))
      .send({
        code: "HUGE150",
        discountType: "percentage",
        discountValue: 150,
      });
    expect(over100.status).toBe(422);

    prismaMock.coupon.findFirst.mockResolvedValueOnce({
      id: 5,
      code: "USED5",
      status: "active",
      used: 5,
      expiresAt: null,
    });
    const lowerLimit = await request(app)
      .put("/api/shop/coupons/5")
      .set("Cookie", authCookie(10))
      .send({ usageLimit: 3 });
    expect(lowerLimit.status).toBe(422);

    prismaMock.coupon.findFirst.mockResolvedValueOnce({
      id: 5,
      code: "USED5",
      used: 5,
    });
    const delUsed = await request(app)
      .delete("/api/shop/coupons/5")
      .set("Cookie", authCookie(10));
    expect(delUsed.status).toBe(409);
    expect(prismaMock.coupon.delete).not.toHaveBeenCalled();
  });

  it("blocks activating an expired coupon and returns 404 for cross-shop coupon", async () => {
    prismaMock.coupon.findFirst.mockResolvedValueOnce({
      id: 6,
      status: "expired",
      expiresAt: new Date(Date.now() - 10_000),
    });
    const activateExpired = await request(app)
      .patch("/api/shop/coupons/6/status")
      .set("Cookie", authCookie(10))
      .send({ status: "active" });
    expect(activateExpired.status).toBe(422);

    prismaMock.coupon.findFirst.mockResolvedValueOnce(null);
    const crossShop = await request(app)
      .get("/api/shop/coupons/999")
      .set("Cookie", authCookie(10));
    expect(crossShop.status).toBe(404);
  });

  it("accepts optional custom slug on page POST, sanitizes XSS HTML, and locks slug on PUT", async () => {
    txMock.page.create.mockResolvedValue({
      id: 3,
      shopId: 42,
      title: "Privacy Policy",
      slug: "custom-privacy",
      contentHtml: "<p>Safe</p><a>Link</a>",
      status: "published",
      language: "EN",
      lastEditedBy: "Owner",
      revisionCount: 1,
    });
    txMock.pageRevision.create.mockResolvedValue({ id: 1 });

    const created = await request(app)
      .post("/api/shop/pages")
      .set("Cookie", authCookie(10))
      .send({
        title: "Privacy Policy",
        slug: "custom-privacy",
        contentHtml:
          '<p onclick="alert(1)">Safe</p><script>evil()</script><a href="javascript:alert(1)">Link</a>',
        status: "published",
      });

    expect(created.status).toBe(201);
    const createData = txMock.page.create.mock.calls[0]?.[0] as {
      data: { slug: string; contentHtml: string };
    };
    expect(createData.data.slug).toBe("custom-privacy");
    expect(createData.data.contentHtml).not.toContain("<script>");
    expect(createData.data.contentHtml).not.toContain("onclick");
    expect(createData.data.contentHtml).not.toContain("javascript:");

    // Slug lock on PUT
    prismaMock.page.findFirst.mockResolvedValueOnce({
      id: 3,
      shopId: 42,
      title: "Privacy Policy",
      slug: "custom-privacy",
      contentHtml: "<p>Safe</p>",
      lastEditedBy: "Owner",
    });
    const slugChange = await request(app)
      .put("/api/shop/pages/3")
      .set("Cookie", authCookie(10))
      .send({
        title: "Privacy Policy Updated",
        slug: "new-slug",
        contentHtml: "<p>Updated</p>",
      });
    expect(slugChange.status).toBe(422);
    expect(slugChange.body.errors?.slug).toMatch(/cannot be changed/i);
  });

  it("restores a saved page revision within shop scope and returns 404 cross-shop", async () => {
    prismaMock.page.findFirst.mockResolvedValueOnce({
      id: 3,
      shopId: 42,
      title: "Current Title",
      contentHtml: "<p>Current</p>",
      lastEditedBy: "Owner",
    });
    prismaMock.pageRevision.findFirst.mockResolvedValueOnce({
      id: 1,
      pageId: 3,
      title: "Old Title",
      contentHtml: "<p>Old</p>",
    });
    txMock.page.update.mockResolvedValueOnce({
      id: 3,
      title: "Old Title",
      contentHtml: "<p>Old</p>",
      revisionCount: 3,
    });

    const restored = await request(app)
      .post("/api/shop/pages/3/revisions/1/restore")
      .set("Cookie", authCookie(10));

    expect(restored.status).toBe(200);
    expect(restored.body.data.title).toBe("Old Title");

    prismaMock.page.findFirst.mockResolvedValueOnce(null);
    const crossShop = await request(app)
      .get("/api/shop/pages/999")
      .set("Cookie", authCookie(10));
    expect(crossShop.status).toBe(404);
  });
});
