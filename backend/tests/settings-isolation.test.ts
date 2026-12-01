import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: {
    findUnique: vi.fn(),
    update: vi.fn().mockResolvedValue({ id: 1 }),
  },
  storeSettings: { findUnique: vi.fn(), upsert: vi.fn() },
  storefrontSettings: { findUnique: vi.fn(), upsert: vi.fn() },
  orderSettings: { findUnique: vi.fn(), upsert: vi.fn() },
  banner: {
    findMany: vi.fn(),
    deleteMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

function authCookie(userId = 10): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeUser(overrides: {
  shopId?: number | null;
  roleName?: string;
  permissions?: Record<string, string[]>;
}) {
  const shopId = overrides.shopId === undefined ? 42 : overrides.shopId;
  return {
    id: 10,
    email: "user@example.com",
    name: "Test User",
    status: "active",
    shopId,
    roleId: 3,
    role: {
      id: 3,
      name: overrides.roleName ?? "shop_admin",
      displayName: "Shop Admin",
      permissions: overrides.permissions ?? { settings: ["read", "update"] },
    },
    shop:
      shopId === null
        ? null
        : {
            id: shopId,
            name: `Shop ${shopId}`,
            slug: `shop-${shopId}`,
            status: "active",
          },
  };
}

const storeRow = {
  id: 11,
  shopId: 42,
  name: "Shop 42",
  tagline: "Tagline",
  description: "Description",
  logo: null,
  phone: "01712345678",
  phone2: null,
  whatsapp: "01712345678",
  whatsapp2: null,
  email: "shop42@example.com",
  address: "Dhaka",
  googleMapsUrl: null,
  facebook: null,
  instagram: null,
  youtube: null,
  tiktok: null,
};

const storefrontRow = {
  id: 12,
  shopId: 42,
  announcementEnabled: true,
  announcementText: "Hello",
  orderNote: "Note",
  primaryColor: "#0D9488",
  backgroundColor: "#FAF8FF",
};

const orderRow = {
  id: 13,
  shopId: 42,
  duplicateBlockEnabled: true,
  duplicateBlockMinutes: 15,
  locationFieldsEnabled: true,
  deliveryInsideDhaka: 70,
  deliveryOutsideDhaka: 120,
  freeDeliveryAbove: 2000,
  mobileVerificationEnabled: false,
  smsConfirmationEnabled: false,
  vpnProtectionEnabled: false,
  courierProtectionEnabled: false,
  courierMinSuccessRatio: 65,
};

const storeBody = {
  name: "Shop 42",
  tagline: "Tagline",
  description: "Description",
  contact: {
    phone: "01712345678",
    phone_2: "",
    whatsapp: "01712345678",
    whatsapp_2: "",
    email: "shop42@example.com",
    address: "Dhaka",
    google_maps_url: "",
  },
  social: {
    facebook: "",
    instagram: "",
    youtube: "",
    tiktok: "",
  },
};

const storefrontBody = {
  announcement: { enabled: true, marquee_text: "Hello", order_note: "Note" },
  banners: [],
  brand_colors: { primary: "#0D9488", background: "#FAF8FF" },
};

const orderBody = {
  duplicate_block: { enabled: true, minutes: 15 },
  location_fields: { enabled: true },
  delivery_charges: {
    inside_dhaka: 70,
    outside_dhaka: 120,
    free_delivery_above: 2000,
  },
};

const settingsPaths = ["/store", "/storefront", "/orders"] as const;

describe("Settings multi-tenant isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.$transaction.mockImplementation((arg: unknown) =>
      Array.isArray(arg)
        ? Promise.all(arg)
        : typeof arg === "function"
          ? (arg as (tx: typeof prismaMock) => unknown)(prismaMock)
          : Promise.resolve(arg),
    );
  });

  it("returns 403 for super admins (shopId null) on all settings GETs", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({
        shopId: null,
        roleName: "super_admin",
        permissions: { "*": ["*"] },
      }),
    );

    for (const path of settingsPaths) {
      const res = await request(app)
        .get(`/api/shop/settings${path}`)
        .set("Cookie", authCookie());
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    }

    expect(prismaMock.storeSettings.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.storefrontSettings.upsert).not.toHaveBeenCalled();
    expect(prismaMock.orderSettings.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.banner.findMany).not.toHaveBeenCalled();
  });

  it("returns 403 for shop staff without settings:update on all settings PUTs", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ permissions: { settings: ["read"] } }),
    );

    const bodies = [storeBody, storefrontBody, orderBody];
    for (const [index, path] of settingsPaths.entries()) {
      const res = await request(app)
        .put(`/api/shop/settings${path}`)
        .set("Cookie", authCookie())
        .send(bodies[index]);
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    }

    expect(prismaMock.storeSettings.upsert).not.toHaveBeenCalled();
    expect(prismaMock.storefrontSettings.upsert).not.toHaveBeenCalled();
    expect(prismaMock.orderSettings.upsert).not.toHaveBeenCalled();
    expect(prismaMock.banner.deleteMany).not.toHaveBeenCalled();
  });

  it("GET /store auto-creates defaults from the shop row, scoped to shopId", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ permissions: { settings: ["read"] } }),
    );
    prismaMock.storeSettings.findUnique.mockResolvedValue(null);
    prismaMock.shop.findUnique.mockResolvedValue({
      name: "Seed Shop",
      mobile: "01711111111",
      address: "Dhaka, Bangladesh",
    });
    prismaMock.storeSettings.upsert.mockResolvedValue({
      ...storeRow,
      name: "Seed Shop",
      phone: "01711111111",
      whatsapp: "01711111111",
      address: "Dhaka, Bangladesh",
    });

    const res = await request(app)
      .get("/api/shop/settings/store")
      .set("Cookie", authCookie());

    expect(res.status).toBe(200);
    expect(res.body.data.contact.phone).toBe("01711111111");
    expect(prismaMock.storeSettings.findUnique).toHaveBeenCalledWith({
      where: { shopId: 42 },
    });
    expect(prismaMock.shop.findUnique).toHaveBeenCalledWith({
      where: { id: 42 },
      select: { name: true, mobile: true, address: true },
    });
    expect(prismaMock.storeSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 42 },
        create: expect.objectContaining({
          shopId: 42,
          name: "Seed Shop",
          phone: "01711111111",
          whatsapp: "01711111111",
          address: "Dhaka, Bangladesh",
          tagline: "",
          description: "",
          email: "",
        }),
      }),
    );
  });

  it("PUT /store upserts by shopId and audits the update", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeUser({}));
    prismaMock.storeSettings.upsert.mockResolvedValue(storeRow);

    const res = await request(app)
      .put("/api/shop/settings/store")
      .set("Cookie", authCookie())
      .send(storeBody);

    expect(res.status).toBe(200);
    expect(prismaMock.storeSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 42 },
        create: expect.objectContaining({ shopId: 42 }),
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: 42,
          action: "settings.store_update",
        }),
      }),
    );
  });

  it("PUT /storefront scopes banner finds, deletes and creates to shopId", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeUser({}));
    prismaMock.storefrontSettings.upsert.mockResolvedValue(storefrontRow);
    prismaMock.storefrontSettings.findUnique.mockResolvedValue(storefrontRow);
    prismaMock.banner.findMany.mockImplementation(
      (args: { select?: unknown } | undefined) =>
        Promise.resolve(
          args?.select
            ? [{ id: 1 }]
            : [
                {
                  id: 1,
                  imageUrl: "/old.jpg",
                  altText: "old",
                  linkUrl: null,
                  isActive: true,
                  position: 0,
                },
                {
                  id: 2,
                  imageUrl: "/new.jpg",
                  altText: "new",
                  linkUrl: null,
                  isActive: true,
                  position: 1,
                },
              ],
        ),
    );
    prismaMock.banner.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.banner.update.mockResolvedValue({ id: 1 });
    prismaMock.banner.create.mockResolvedValue({
      id: 2,
      imageUrl: "/new.jpg",
      altText: "new",
      linkUrl: null,
      isActive: true,
      position: 1,
    });

    const res = await request(app)
      .put("/api/shop/settings/storefront")
      .set("Cookie", authCookie())
      .send({
        ...storefrontBody,
        banners: [
          {
            id: 1,
            image_url: "/old.jpg",
            alt_text: "old",
            link_url: "",
            is_active: true,
          },
          {
            id: "tmp-new",
            image_url: "/new.jpg",
            alt_text: "new",
            link_url: "",
            is_active: true,
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(prismaMock.storefrontSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 42 },
        create: expect.objectContaining({ shopId: 42 }),
      }),
    );
    expect(prismaMock.banner.findMany).toHaveBeenCalledWith({
      where: { shopId: 42 },
      select: { id: true },
    });
    expect(prismaMock.banner.findMany).toHaveBeenCalledWith({
      where: { shopId: 42 },
      orderBy: { position: "asc" },
    });
    expect(prismaMock.banner.deleteMany).toHaveBeenCalledWith({
      where: { shopId: 42, id: { notIn: [1] } },
    });
    expect(prismaMock.banner.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: expect.objectContaining({ position: 0 }),
    });
    expect(prismaMock.banner.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        shopId: 42,
        imageUrl: "/new.jpg",
        position: 1,
      }),
    });
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: 42,
          action: "settings.storefront_update",
          metadata: { bannerCount: 2 },
        }),
      }),
    );
  });

  it("PUT /storefront with no banners deletes only the caller's banners", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeUser({}));
    prismaMock.storefrontSettings.upsert.mockResolvedValue(storefrontRow);
    prismaMock.storefrontSettings.findUnique.mockResolvedValue(storefrontRow);
    prismaMock.banner.findMany.mockResolvedValue([]);
    prismaMock.banner.deleteMany.mockResolvedValue({ count: 0 });

    const res = await request(app)
      .put("/api/shop/settings/storefront")
      .set("Cookie", authCookie())
      .send(storefrontBody);

    expect(res.status).toBe(200);
    expect(prismaMock.banner.deleteMany).toHaveBeenCalledWith({
      where: { shopId: 42 },
    });
    expect(prismaMock.banner.create).not.toHaveBeenCalled();
  });

  it("GET /orders creates shop-scoped defaults when the row is missing", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ permissions: { settings: ["read"] } }),
    );
    prismaMock.orderSettings.findUnique.mockResolvedValue(null);
    prismaMock.orderSettings.upsert.mockResolvedValue(orderRow);

    const res = await request(app)
      .get("/api/shop/settings/orders")
      .set("Cookie", authCookie());

    expect(res.status).toBe(200);
    expect(res.body.data.delivery_charges.inside_dhaka).toBe(70);
    expect(prismaMock.orderSettings.findUnique).toHaveBeenCalledWith({
      where: { shopId: 42 },
    });
    expect(prismaMock.orderSettings.upsert).toHaveBeenCalledWith({
      where: { shopId: 42 },
      update: {},
      create: { shopId: 42 },
    });
  });

  it("PUT /orders upserts by shopId and audits the update", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeUser({}));
    prismaMock.orderSettings.upsert.mockResolvedValue(orderRow);

    const res = await request(app)
      .put("/api/shop/settings/orders")
      .set("Cookie", authCookie())
      .send(orderBody);

    expect(res.status).toBe(200);
    expect(prismaMock.orderSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: 42 },
        update: expect.objectContaining({ duplicateBlockMinutes: 15 }),
        create: expect.objectContaining({
          shopId: 42,
          duplicateBlockMinutes: 15,
        }),
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          shopId: 42,
          action: "settings.orders_update",
        }),
      }),
    );
  });
});
