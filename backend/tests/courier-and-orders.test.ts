import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  courierAccount: { findUnique: vi.fn() },
  order: { findFirst: vi.fn() },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { encryptSecret } = await import("../src/lib/crypto.js");

function shopAdminCookie() {
  const token = jwt.sign({ id: 1 }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const activeShopAdmin = {
  id: 1,
  email: "owner@shop.com",
  name: "Shop Owner",
  status: "active",
  shopId: 7,
  roleId: 3,
  role: {
    id: 3,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { orders: ["read", "update"], courier: ["read", "update"] },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

describe("Courier dispatch & RedX location guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(activeShopAdmin);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects bulk dispatch for RedX with 422", async () => {
    const res = await request(app)
      .post("/api/shop/orders/bulk-dispatch")
      .set("Cookie", shopAdminCookie())
      .send({ orderIds: [1, 2], courierSlug: "redx" });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  it("requires confirmFirst when dispatching a pending order (422)", async () => {
    prismaMock.order.findFirst.mockResolvedValue({
      id: 55,
      shopId: 7,
      status: "pending",
      orderNumber: "PZ-100055",
      items: [],
      shipments: [],
    });

    const res = await request(app)
      .post("/api/shop/orders/55/dispatch")
      .set("Cookie", shopAdminCookie())
      .send({ courierSlug: "steadfast", confirmFirst: false });

    expect(res.status).toBe(422);
    expect(res.body.errors?.confirmFirst).toBeTruthy();
  });

  it("parses RedX /areas payloads larger than 64KB without truncating to []", async () => {
    prismaMock.courierAccount.findUnique.mockResolvedValue({
      id: 1,
      shopId: 7,
      slug: "redx",
      enabled: true,
      isSandbox: false,
      storeId: "1234",
      accessToken: encryptSecret("test-redx-token"),
    });

    // > 80KB JSON response (previously broken by 64KB slice)
    const manyAreas = Array.from({ length: 800 }, (_, i) => ({
      id: i + 1,
      name: `Sample Delivery Area Number ${i + 1} Dhaka`,
      district_name: "Dhaka",
    }));
    const bigJson = JSON.stringify({ areas: manyAreas });
    expect(bigJson.length).toBeGreaterThan(64_000);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(bigJson, { status: 200 })),
    );

    const res = await request(app)
      .get("/api/shop/courier/locations/redx/areas")
      .set("Cookie", shopAdminCookie());

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(800);
  });

  it("returns 422 instead of silent [] when courier returns invalid JSON", async () => {
    prismaMock.courierAccount.findUnique.mockResolvedValue({
      id: 1,
      shopId: 7,
      slug: "redx",
      enabled: true,
      isSandbox: false,
      storeId: "1234",
      accessToken: encryptSecret("test-redx-token"),
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{broken-json", { status: 200 })),
    );

    const res = await request(app)
      .get("/api/shop/courier/locations/redx/areas")
      .set("Cookie", shopAdminCookie());

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });
});
