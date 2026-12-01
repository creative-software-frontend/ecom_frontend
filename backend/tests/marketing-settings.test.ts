import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn() },
  marketingSettings: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
  },
  auditLog: { create: vi.fn() },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { encryptSecret } = await import("../src/lib/crypto.js");

type MarketingRow = {
  id: number;
  shopId: number;
  isLocked: boolean;
  facebookEnabled: boolean;
  facebookPixelId: string | null;
  facebookTestEventCode: string | null;
  facebookTokenEncrypted: string | null;
  facebookTokenUpdatedAt: Date | null;
  tiktokEnabled: boolean;
  tiktokPixelId: string | null;
  tiktokTokenEncrypted: string | null;
  tiktokTokenUpdatedAt: Date | null;
  gtmEnabled: boolean;
  gtmContainerId: string | null;
  updatedAt: Date;
};

function marketingRow(overrides: Partial<MarketingRow> = {}): MarketingRow {
  return {
    id: 11,
    shopId: 7,
    isLocked: false,
    facebookEnabled: false,
    facebookPixelId: null,
    facebookTestEventCode: null,
    facebookTokenEncrypted: null,
    facebookTokenUpdatedAt: null,
    tiktokEnabled: false,
    tiktokPixelId: null,
    tiktokTokenEncrypted: null,
    tiktokTokenUpdatedAt: null,
    gtmEnabled: false,
    gtmContainerId: null,
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function mergedUpdate(base: MarketingRow) {
  return ({ data }: { data: Record<string, unknown> }): MarketingRow => ({
    ...base,
    ...(data as Partial<MarketingRow>),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
  });
}

function cookieFor(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

const shopAdmin = {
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
    permissions: { marketing: ["read", "update"] },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

const shopStaffNoUpdate = {
  id: 3,
  email: "staff@shop.com",
  name: "Staff",
  status: "active",
  shopId: 7,
  roleId: 4,
  role: {
    id: 4,
    name: "shop_staff",
    displayName: "Shop Staff",
    permissions: { marketing: ["read"] },
  },
  shop: { id: 7, name: "Shop 7", slug: "shop-7", status: "active" },
};

const superAdmin = {
  id: 2,
  email: "platform@powerzenox.com",
  name: "Platform Admin",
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

const shopBase = "/api/shop/settings/marketing";
const superLockBase = "/api/admin/super/shops/5/marketing/lock";
const RAW_FB_TOKEN = "fb-raw-token-1234567890";
const RAW_TT_TOKEN = "tt-raw-token-0987654321";

describe("Marketing settings (multi-tenant + lock)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.shop.findUnique.mockResolvedValue({ id: 5 });
  });

  it("returns 403 for super admin on shop marketing endpoint", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);

    const res = await request(app)
      .get(shopBase)
      .set("Cookie", cookieFor(superAdmin.id));

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(prismaMock.marketingSettings.upsert).not.toHaveBeenCalled();
  });

  it("returns 403 for shop staff without marketing:update on PUT", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopStaffNoUpdate);

    const res = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopStaffNoUpdate.id))
      .send({
        facebook: {
          enabled: true,
          pixel_id: "123",
          test_event_code: "",
          token_input: "",
        },
        tiktok: { enabled: false, pixel_id: "", token_input: "" },
        gtm: { enabled: false, container_id: "" },
      });

    expect(res.status).toBe(403);
    expect(prismaMock.marketingSettings.update).not.toHaveBeenCalled();
  });

  it("GET auto-creates per-shop defaults and never exposes encrypted/raw tokens", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const encryptedFb = encryptSecret(RAW_FB_TOKEN);
    const row = marketingRow({
      shopId: 7,
      facebookEnabled: true,
      facebookPixelId: "FB123",
      facebookTokenEncrypted: encryptedFb,
      facebookTokenUpdatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    prismaMock.marketingSettings.upsert.mockResolvedValue(row);

    const res = await request(app)
      .get(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id));

    expect(res.status).toBe(200);
    expect(prismaMock.marketingSettings.upsert).toHaveBeenCalledWith({
      where: { shopId: 7 },
      create: { shopId: 7 },
      update: {},
    });
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      isLocked: false,
      facebook: {
        enabled: true,
        pixel_id: "FB123",
        token_saved: true,
      },
      tiktok: { enabled: false, pixel_id: "", token_saved: false },
      gtm: { enabled: false, container_id: "" },
    });
    expect(res.body.data.facebook.token_updated_at).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toContain(RAW_FB_TOKEN);
    expect(JSON.stringify(res.body)).not.toContain(encryptedFb);
    expect(res.body.data.facebook.token_input).toBeUndefined();
    expect(res.body.data.facebook.facebookTokenEncrypted).toBeUndefined();
  });

  it("PUT encrypts new tokens when token_input provided and preserves existing ciphertext when token_input is empty", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const existingEncryptedFb = encryptSecret("old-fb-token");
    const existingEncryptedTt = encryptSecret("old-tt-token");
    const existing = marketingRow({
      shopId: 7,
      facebookTokenEncrypted: existingEncryptedFb,
      facebookTokenUpdatedAt: new Date("2026-01-01T00:00:00.000Z"),
      tiktokTokenEncrypted: existingEncryptedTt,
      tiktokTokenUpdatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    prismaMock.marketingSettings.upsert.mockResolvedValue(existing);
    prismaMock.marketingSettings.update.mockImplementation(mergedUpdate(existing));

    const res = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        facebook: {
          enabled: true,
          pixel_id: "FB-PIXEL",
          test_event_code: "TEST1",
          token_input: RAW_FB_TOKEN,
        },
        tiktok: {
          enabled: true,
          pixel_id: "TT-PIXEL",
          token_input: "",
        },
        gtm: { enabled: true, container_id: "GTM-ABC123" },
      });

    expect(res.status).toBe(200);
    expect(prismaMock.marketingSettings.update).toHaveBeenCalledTimes(1);
    const updateArg = prismaMock.marketingSettings.update.mock.calls[0][0];
    expect(updateArg.where).toEqual({ id: existing.id });
    expect(updateArg.data.facebookEnabled).toBe(true);
    expect(updateArg.data.facebookPixelId).toBe("FB-PIXEL");
    expect(updateArg.data.facebookTestEventCode).toBe("TEST1");
    expect(updateArg.data.facebookTokenEncrypted).toEqual(expect.any(String));
    expect(updateArg.data.facebookTokenEncrypted).not.toBe(RAW_FB_TOKEN);
    expect(updateArg.data.facebookTokenUpdatedAt).toBeInstanceOf(Date);
    // empty token_input preserves existing ciphertext/timestamp
    expect(updateArg.data.tiktokTokenEncrypted).toBeUndefined();
    expect(updateArg.data.tiktokTokenUpdatedAt).toBeUndefined();
    expect(updateArg.data.gtmEnabled).toBe(true);
    expect(updateArg.data.gtmContainerId).toBe("GTM-ABC123");

    expect(JSON.stringify(res.body)).not.toContain(RAW_FB_TOKEN);
    expect(JSON.stringify(res.body)).not.toContain(RAW_TT_TOKEN);
    expect(JSON.stringify(res.body)).not.toContain(existingEncryptedFb);
    expect(JSON.stringify(res.body)).not.toContain(existingEncryptedTt);
  });

  it("super admin lock sets isLocked, locked shop PUT returns 423, shop user cannot call lock endpoint", async () => {
    // Super admin locks
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const existing = marketingRow({ id: 22, shopId: 5, isLocked: false });
    prismaMock.marketingSettings.upsert.mockResolvedValue(existing);
    prismaMock.marketingSettings.update.mockImplementation(
      mergedUpdate({ ...existing, isLocked: true }),
    );

    const lockRes = await request(app)
      .patch(superLockBase)
      .set("Cookie", cookieFor(superAdmin.id))
      .send({ isLocked: true });

    expect(lockRes.status).toBe(200);
    expect(lockRes.body.success).toBe(true);
    expect(lockRes.body.data.isLocked).toBe(true);
    expect(prismaMock.marketingSettings.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 22 },
        data: { isLocked: true },
      }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalled();

    // Locked shop PUT returns 423
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    prismaMock.marketingSettings.upsert.mockResolvedValue(
      marketingRow({ shopId: 7, isLocked: true }),
    );

    const putRes = await request(app)
      .put(shopBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({
        facebook: {
          enabled: true,
          pixel_id: "FB",
          test_event_code: "",
          token_input: "",
        },
        tiktok: { enabled: false, pixel_id: "", token_input: "" },
        gtm: { enabled: false, container_id: "" },
      });

    expect(putRes.status).toBe(423);
    expect(putRes.body.message).toContain("locked");
    expect(prismaMock.marketingSettings.update).not.toHaveBeenCalled();

    // Shop user cannot call super admin lock endpoint
    vi.clearAllMocks();
    prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);

    const forbiddenRes = await request(app)
      .patch(superLockBase)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ isLocked: false });

    expect(forbiddenRes.status).toBe(403);
  });
});
