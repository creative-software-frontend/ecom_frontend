import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  platformOAuthConfig: { upsert: vi.fn(), update: vi.fn() },
  oAuthSession: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    update: vi.fn(),
  },
  metaAdsSettings: { upsert: vi.fn() },
  metaAdsAccountLimits: { upsert: vi.fn() },
  inboxChannel: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { decryptSecret, encryptSecret } = await import("../src/lib/crypto.js");

const SUPER_BASE = "/api/admin/super/oauth-config";
const SHOP_BASE = "/api/shop/automation/oauth";

const RAW_META_SECRET = "meta-app-secret-9876";
const RAW_TIKTOK_SECRET = "tiktok-client-secret-4321";

type PlatformOAuthRow = {
  id: number;
  publicBaseUrl: string | null;
  metaEnabled: boolean;
  metaAppId: string | null;
  metaAppSecretEncrypted: string | null;
  metaGraphVersion: string;
  tiktokEnabled: boolean;
  tiktokClientKey: string | null;
  tiktokClientSecretEncrypted: string | null;
  tiktokScopes: string;
  createdAt: Date;
  updatedAt: Date;
};

type OAuthSessionRow = {
  id: string;
  shopId: number;
  userId: number;
  provider: string;
  target: string;
  stateHash: string;
  status: string;
  accessTokenEncrypted: string | null;
  refreshTokenEncrypted: string | null;
  tokenExpiresAt: Date | null;
  candidatesJson: unknown;
  expiresAt: Date;
};

type MetaAdsSettingsRow = {
  id: number;
  shopId: number;
  connected: boolean;
  accountName: string;
  adAccountId: string;
  usdRate: { toFixed(places: number): string };
  syncFrequency: string;
  attributionWindow: string;
  accessTokenEncrypted: string | null;
  tokenExpiresAt: Date | null;
  connectionMode: string;
  createdAt: Date;
  updatedAt: Date;
};

type InboxChannelRow = {
  id: number;
  shopId: number;
  type: string;
  name: string;
  handle: string;
  externalId: string | null;
  status: string;
  accessTokenEncrypted: string | null;
  refreshTokenEncrypted: string | null;
  tokenExpiresAt: Date | null;
  connectionMode: string;
  metadataJson: unknown;
};

const superAdmin = {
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

const shopAdmin = {
  id: 2,
  email: "shop@example.com",
  name: "Shop Admin",
  status: "active",
  shopId: 42,
  roleId: 2,
  role: {
    id: 2,
    name: "shop_admin",
    displayName: "Shop Admin",
    permissions: { marketing: ["read", "create", "update", "delete"] },
  },
  shop: { id: 42, name: "Shop 42", slug: "shop-42", status: "active" },
};

const otherShopAdmin = {
  ...shopAdmin,
  id: 3,
  email: "other@example.com",
  shopId: 99,
  shop: { id: 99, name: "Shop 99", slug: "shop-99", status: "active" },
};

function cookieFor(userId: number): string {
  return `admin_token=${jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  })}`;
}

function freshOAuthRow(
  overrides: Partial<PlatformOAuthRow> = {},
): PlatformOAuthRow {
  return {
    id: 1,
    publicBaseUrl: null,
    metaEnabled: false,
    metaAppId: null,
    metaAppSecretEncrypted: null,
    metaGraphVersion: "v21.0",
    tiktokEnabled: false,
    tiktokClientKey: null,
    tiktokClientSecretEncrypted: null,
    tiktokScopes: "user.info.basic",
    createdAt: new Date("2026-12-26T00:00:00.000Z"),
    updatedAt: new Date("2026-12-26T00:00:00.000Z"),
    ...overrides,
  };
}

function configuredMetaRow(
  overrides: Partial<PlatformOAuthRow> = {},
): PlatformOAuthRow {
  return freshOAuthRow({
    publicBaseUrl: "https://app.dzkom.test/",
    metaEnabled: true,
    metaAppId: "1234567890",
    metaAppSecretEncrypted: encryptSecret(RAW_META_SECRET),
    ...overrides,
  });
}

function configuredTiktokRow(
  overrides: Partial<PlatformOAuthRow> = {},
): PlatformOAuthRow {
  return freshOAuthRow({
    tiktokEnabled: true,
    tiktokClientKey: "tt-key-1",
    tiktokClientSecretEncrypted: encryptSecret(RAW_TIKTOK_SECRET),
    ...overrides,
  });
}

let oauthRow: PlatformOAuthRow;
let sessions: OAuthSessionRow[];
let metaSettings: MetaAdsSettingsRow;
let channels: InboxChannelRow[];
let limitsUpserts: number;
let inboxCreated: number;
let inboxUpdated: number;

function installDbMocks() {
  prismaMock.platformOAuthConfig.upsert.mockImplementation(async () => oauthRow);
  prismaMock.platformOAuthConfig.update.mockImplementation(
    async ({ data }: { data: Partial<PlatformOAuthRow> }) => {
      oauthRow = { ...oauthRow, ...data, updatedAt: new Date() };
      return oauthRow;
    },
  );

  prismaMock.oAuthSession.create.mockImplementation(
    async ({ data }: { data: OAuthSessionRow }) => {
      const row: OAuthSessionRow = {
        accessTokenEncrypted: null,
        refreshTokenEncrypted: null,
        tokenExpiresAt: null,
        candidatesJson: null,
        ...data,
      };
      sessions.push(row);
      return row;
    },
  );
  prismaMock.oAuthSession.findUnique.mockImplementation(
    async ({ where }: { where: { stateHash: string } }) =>
      sessions.find((row) => row.stateHash === where.stateHash) ?? null,
  );
  prismaMock.oAuthSession.findFirst.mockImplementation(
    async ({ where }: { where: { id: string; shopId: number } }) =>
      sessions.find(
        (row) => row.id === where.id && row.shopId === where.shopId,
      ) ?? null,
  );
  prismaMock.oAuthSession.updateMany.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string; status?: string };
      data: Partial<OAuthSessionRow>;
    }) => {
      const row = sessions.find(
        (entry) =>
          entry.id === where.id &&
          (where.status === undefined || entry.status === where.status),
      );
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
  );
  prismaMock.oAuthSession.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<OAuthSessionRow>;
    }) => {
      const row = sessions.find((entry) => entry.id === where.id);
      if (!row) throw new Error("Session missing");
      Object.assign(row, data);
      return row;
    },
  );

  prismaMock.metaAdsSettings.upsert.mockImplementation(
    async ({
      create,
      update,
    }: {
      create: Partial<MetaAdsSettingsRow>;
      update: Partial<MetaAdsSettingsRow>;
    }) => {
      metaSettings = {
        ...metaSettings,
        ...(metaSettings ? update : create),
        id: metaSettings.id,
        shopId: metaSettings.shopId,
      };
      return metaSettings;
    },
  );
  prismaMock.metaAdsAccountLimits.upsert.mockImplementation(async () => {
    limitsUpserts += 1;
    return { id: 1 };
  });

  prismaMock.inboxChannel.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: { shopId: number; type: string; externalId: string };
    }) =>
      channels.find(
        (row) =>
          row.shopId === where.shopId &&
          row.type === where.type &&
          row.externalId === where.externalId,
      ) ?? null,
  );
  prismaMock.inboxChannel.create.mockImplementation(
    async ({ data }: { data: InboxChannelRow }) => {
      inboxCreated += 1;
      const row: InboxChannelRow = { id: channels.length + 1, ...data };
      channels.push(row);
      return row;
    },
  );
  prismaMock.inboxChannel.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: { id: number };
      data: Partial<InboxChannelRow>;
    }) => {
      inboxUpdated += 1;
      const row = channels.find((entry) => entry.id === where.id);
      if (!row) throw new Error("Channel missing");
      Object.assign(row, data);
      return row;
    },
  );

  prismaMock.$transaction.mockImplementation(
    async (fn: (tx: typeof prismaMock) => Promise<unknown>) => fn(prismaMock),
  );
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
}

function installFetchMock() {
  const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input.toString());
    const method = init?.method ?? "GET";

    if (url.host === "graph.facebook.com") {
      if (url.pathname.endsWith("/oauth/access_token") && method === "POST") {
        return new Response(
          JSON.stringify({ access_token: "SHORT_USER_TOKEN" }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/oauth/access_token")) {
        return new Response(
          JSON.stringify({
            access_token: "LONG_USER_TOKEN",
            expires_in: 5184000,
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/me/adaccounts")) {
        return new Response(
          JSON.stringify({
            data: [{ id: "act_1001", name: "Main Ad Account" }],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/me/accounts")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "page_2001",
                name: "DZKOM Page",
                access_token: "PAGE_TOKEN_2001",
                instagram_business_account: {
                  id: "ig_3001",
                  username: "dzkom.shop",
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/me/businesses")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "biz_1",
                name: "DZKOM Biz",
                owned_whatsapp_business_accounts: {
                  data: [
                    {
                      id: "waba_1",
                      name: "DZKOM WABA",
                      phone_numbers: {
                        data: [
                          {
                            id: "phone_4001",
                            display_phone_number: "+880 1700-000001",
                            phone_number: "+8801700000001",
                          },
                        ],
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
    }

    if (url.host === "open.tiktokapis.com") {
      if (url.pathname === "/v2/oauth/token/") {
        return new Response(
          JSON.stringify({
            access_token: "TT_ACCESS_TOKEN",
            refresh_token: "TT_REFRESH_TOKEN",
            expires_in: 86400,
            open_id: "tt_open_1",
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/v2/user/info/") {
        return new Response(
          JSON.stringify({
            data: {
              user: { open_id: "tt_open_1", display_name: "DZKOM TikTok" },
            },
          }),
          { status: 200 },
        );
      }
    }

    return new Response(JSON.stringify({ error: "unexpected" }), {
      status: 404,
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function startAndGetState(
  target: string,
  user = shopAdmin,
): Promise<{ sessionId: string; state: string; authorizeUrl: string }> {
  const res = await request(app)
    .post(`${SHOP_BASE}/start`)
    .set("Cookie", cookieFor(user.id))
    .send({ target });
  expect(res.status).toBe(200);
  const authorizeUrl = res.body.data.authorizeUrl as string;
  const state = new URL(authorizeUrl).searchParams.get("state");
  expect(state).toBeTruthy();
  const created = sessions[sessions.length - 1];
  expect(created).toBeDefined();
  return {
    sessionId: created?.id ?? "",
    state: state ?? "",
    authorizeUrl,
  };
}

describe("Track C — platform OAuth config and one-click shop OAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    oauthRow = freshOAuthRow();
    sessions = [];
    metaSettings = {
      id: 1,
      shopId: 42,
      connected: false,
      accountName: "",
      adAccountId: "",
      usdRate: { toFixed: () => "122.0000" },
      syncFrequency: "hourly",
      attributionWindow: "7d_click_1d_view",
      accessTokenEncrypted: null,
      tokenExpiresAt: null,
      connectionMode: "manual",
      createdAt: new Date("2026-12-26T00:00:00.000Z"),
      updatedAt: new Date("2026-12-26T00:00:00.000Z"),
    };
    channels = [];
    limitsUpserts = 0;
    inboxCreated = 0;
    inboxUpdated = 0;
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    installDbMocks();
    installFetchMock();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /* ---------------- Super Admin config ---------------- */

  it("rejects shop users on all Super Admin OAuth config endpoints (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const cookie = cookieFor(shopAdmin.id);

    const responses = [
      await request(app).get(SUPER_BASE).set("Cookie", cookie),
      await request(app)
        .put(SUPER_BASE)
        .set("Cookie", cookie)
        .send({ metaEnabled: true }),
      await request(app)
        .delete(`${SUPER_BASE}/meta`)
        .set("Cookie", cookie),
    ];

    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    }
    expect(prismaMock.platformOAuthConfig.upsert).not.toHaveBeenCalled();
  });

  it("returns a safe DTO with callback URLs and masked secret previews", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    oauthRow = configuredMetaRow({
      tiktokEnabled: true,
      tiktokClientKey: "tt-key-1",
      tiktokClientSecretEncrypted: encryptSecret(RAW_TIKTOK_SECRET),
    });

    const res = await request(app)
      .get(SUPER_BASE)
      .set("Cookie", cookieFor(superAdmin.id));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      metaEnabled: true,
      metaAppId: "1234567890",
      metaGraphVersion: "v21.0",
      hasMetaAppSecret: true,
      metaAppSecretPreview: "••••9876",
      metaConfigured: true,
      tiktokClientKey: "tt-key-1",
      hasTiktokClientSecret: true,
      tiktokClientSecretPreview: "••••4321",
      tiktokConfigured: true,
      metaCallbackUrl:
        "https://app.dzkom.test/api/shop/automation/oauth/meta/callback",
      tiktokCallbackUrl:
        "https://app.dzkom.test/api/shop/automation/oauth/tiktok/callback",
    });
    const body = JSON.stringify(res.body);
    expect(body).not.toContain(RAW_META_SECRET);
    expect(body).not.toContain(RAW_TIKTOK_SECRET);
    expect(body).not.toContain(oauthRow.metaAppSecretEncrypted ?? "");
    expect(body).not.toContain(oauthRow.tiktokClientSecretEncrypted ?? "");
    expect(res.body.data).not.toHaveProperty("metaAppSecretEncrypted");
    expect(res.body.data).not.toHaveProperty("tiktokClientSecretEncrypted");
  });

  it("blocks enabling without credentials and rejects invalid origins/versions (422)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const cookie = cookieFor(superAdmin.id);

    const metaBlocked = await request(app)
      .put(SUPER_BASE)
      .set("Cookie", cookie)
      .send({ metaEnabled: true });
    expect(metaBlocked.status).toBe(422);
    expect(metaBlocked.body.errors.metaEnabled).toContain("Meta App ID");

    const tiktokBlocked = await request(app)
      .put(SUPER_BASE)
      .set("Cookie", cookie)
      .send({ tiktokEnabled: true });
    expect(tiktokBlocked.status).toBe(422);
    expect(tiktokBlocked.body.errors.tiktokEnabled).toContain(
      "TikTok Client Key",
    );

    const badOrigin = await request(app)
      .put(SUPER_BASE)
      .set("Cookie", cookie)
      .send({ publicBaseUrl: "https://app.dzkom.test/admin" });
    expect(badOrigin.status).toBe(422);
    expect(badOrigin.body.errors.publicBaseUrl).toBeDefined();

    const badVersion = await request(app)
      .put(SUPER_BASE)
      .set("Cookie", cookie)
      .send({ metaGraphVersion: "21.0" });
    expect(badVersion.status).toBe(422);
    expect(badVersion.body.errors.metaGraphVersion).toBeDefined();

    expect(prismaMock.platformOAuthConfig.update).not.toHaveBeenCalled();
  });

  it("encrypts new secrets, preserves ciphertext on blank input, and clears on DELETE", async () => {
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    const cookie = cookieFor(superAdmin.id);

    const saved = await request(app)
      .put(SUPER_BASE)
      .set("Cookie", cookie)
      .send({
        publicBaseUrl: "https://app.dzkom.test/",
        metaAppId: "1234567890",
        metaAppSecret: RAW_META_SECRET,
        tiktokClientKey: "tt-key-1",
        tiktokClientSecret: RAW_TIKTOK_SECRET,
      });

    expect(saved.status).toBe(200);
    expect(saved.body.data.publicBaseUrl).toBe("https://app.dzkom.test");
    expect(saved.body.data.metaAppSecretPreview).toBe("••••9876");
    const firstUpdate = prismaMock.platformOAuthConfig.update.mock.calls[0][0];
    expect(firstUpdate.data.metaAppSecretEncrypted).toMatch(/^v1:/);
    expect(decryptSecret(firstUpdate.data.metaAppSecretEncrypted)).toBe(
      RAW_META_SECRET,
    );
    expect(decryptSecret(firstUpdate.data.tiktokClientSecretEncrypted)).toBe(
      RAW_TIKTOK_SECRET,
    );
    expect(JSON.stringify(saved.body)).not.toContain(RAW_META_SECRET);
    expect(JSON.stringify(saved.body)).not.toContain(RAW_TIKTOK_SECRET);

    const enabled = await request(app)
      .put(SUPER_BASE)
      .set("Cookie", cookie)
      .send({ metaEnabled: true, tiktokEnabled: true });
    expect(enabled.status).toBe(200);
    expect(enabled.body.data.metaConfigured).toBe(true);
    expect(enabled.body.data.tiktokConfigured).toBe(true);

    const preserved = await request(app)
      .put(SUPER_BASE)
      .set("Cookie", cookie)
      .send({ metaAppSecret: "", tiktokClientSecret: "" });
    expect(preserved.status).toBe(200);
    expect(oauthRow.metaAppSecretEncrypted).toBe(
      firstUpdate.data.metaAppSecretEncrypted,
    );
    expect(oauthRow.tiktokClientSecretEncrypted).toBe(
      firstUpdate.data.tiktokClientSecretEncrypted,
    );

    const cleared = await request(app)
      .delete(`${SUPER_BASE}/meta`)
      .set("Cookie", cookie);
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.metaEnabled).toBe(false);
    expect(cleared.body.data.metaAppId).toBeNull();
    expect(cleared.body.data.hasMetaAppSecret).toBe(false);
    expect(oauthRow.metaAppSecretEncrypted).toBeNull();
    expect(oauthRow.tiktokClientSecretEncrypted).not.toBeNull();

    await new Promise((resolve) => setImmediate(resolve));
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "platform.oauth_config.update",
          entityType: "platform_oauth_config",
          shopId: null,
        }),
      }),
    );
  });

  /* ---------------- Shop provider toggles ---------------- */

  it("reflects the Super Admin DB toggle in /providers without leaking credentials", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const cookie = cookieFor(shopAdmin.id);

    const off = await request(app)
      .get(`${SHOP_BASE}/providers`)
      .set("Cookie", cookie);
    expect(off.status).toBe(200);
    expect(off.body.data).toEqual({
      meta: {
        configured: false,
        ads: false,
        messenger: false,
        instagram: false,
        whatsapp: false,
      },
      tiktok: { configured: false },
    });

    oauthRow = configuredMetaRow({
      tiktokEnabled: true,
      tiktokClientKey: "tt-key-1",
      tiktokClientSecretEncrypted: encryptSecret(RAW_TIKTOK_SECRET),
    });
    const on = await request(app)
      .get(`${SHOP_BASE}/providers`)
      .set("Cookie", cookie);
    expect(on.status).toBe(200);
    expect(on.body.data.meta).toEqual({
      configured: true,
      ads: true,
      messenger: true,
      instagram: true,
      whatsapp: true,
    });
    expect(on.body.data.tiktok).toEqual({ configured: true });
    const body = JSON.stringify(on.body);
    expect(body).not.toContain("1234567890");
    expect(body).not.toContain("tt-key-1");
    expect(body).not.toContain(RAW_META_SECRET);
    expect(body).not.toContain(RAW_TIKTOK_SECRET);
  });

  /* ---------------- Start & callback ---------------- */

  it("blocks /start when provider is unconfigured and builds correct authorize URLs", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    const cookie = cookieFor(shopAdmin.id);

    const blocked = await request(app)
      .post(`${SHOP_BASE}/start`)
      .set("Cookie", cookie)
      .send({ target: "meta_ads" });
    expect(blocked.status).toBe(422);
    expect(blocked.body.errors.target).toContain("not configured");

    oauthRow = configuredMetaRow();
    const ads = await startAndGetState("meta_ads");
    const adsUrl = new URL(ads.authorizeUrl);
    expect(adsUrl.origin + adsUrl.pathname).toBe(
      "https://www.facebook.com/v21.0/dialog/oauth",
    );
    expect(adsUrl.searchParams.get("client_id")).toBe("1234567890");
    expect(adsUrl.searchParams.get("scope")).toBe(
      "ads_read,ads_management,business_management",
    );
    expect(adsUrl.searchParams.get("redirect_uri")).toBe(
      "https://app.dzkom.test/api/shop/automation/oauth/meta/callback",
    );

    const wa = await startAndGetState("whatsapp");
    expect(new URL(wa.authorizeUrl).searchParams.get("scope")).toBe(
      "whatsapp_business_management,whatsapp_business_messaging,business_management",
    );

    oauthRow = configuredTiktokRow();
    const tiktok = await startAndGetState("tiktok");
    const tiktokUrl = new URL(tiktok.authorizeUrl);
    expect(tiktokUrl.origin + tiktokUrl.pathname).toBe(
      "https://www.tiktok.com/v2/auth/authorize/",
    );
    expect(tiktokUrl.searchParams.get("client_key")).toBe("tt-key-1");
    expect(tiktokUrl.searchParams.get("scope")).toBe("user.info.basic");
    expect(tiktokUrl.searchParams.get("redirect_uri")).toBe(
      "http://localhost:5173/api/shop/automation/oauth/tiktok/callback",
    );
  });

  it("redirects with a safe oauthError for invalid state and Login CSRF mismatch", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    oauthRow = configuredMetaRow();
    const { state, sessionId } = await startAndGetState("meta_ads");

    const invalid = await request(app)
      .get(`${SHOP_BASE}/meta/callback`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .query({ state: "forged.state", code: "auth-code" });
    expect(invalid.status).toBe(302);
    expect(invalid.headers.location).toContain("oauthError=");
    expect(globalThis.fetch).not.toHaveBeenCalled();

    prismaMock.user.findUnique.mockResolvedValue(otherShopAdmin);
    const csrf = await request(app)
      .get(`${SHOP_BASE}/meta/callback`)
      .set("Cookie", cookieFor(otherShopAdmin.id))
      .query({ state, code: "auth-code" });
    expect(csrf.status).toBe(302);
    expect(csrf.headers.location).toContain("oauthError=");
    expect(csrf.headers.location).not.toContain("oauthSession=");
    expect(sessions.find((s) => s.id === sessionId)?.status).toBe(
      "pending_callback",
    );
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("completes a valid Meta callback with 302, no tokens in URL, and encrypted bundle", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    oauthRow = configuredMetaRow();
    const { state, sessionId } = await startAndGetState("meta_ads");

    const callback = await request(app)
      .get(`${SHOP_BASE}/meta/callback`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .query({ state, code: "valid-meta-code" });

    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe(
      `https://app.dzkom.test/shop/automation/meta-ads?tab=settings&oauthSession=${sessionId}`,
    );
    expect(callback.headers.location).not.toContain("LONG_USER_TOKEN");
    expect(callback.headers.location).not.toContain(RAW_META_SECRET);

    const session = sessions.find((s) => s.id === sessionId);
    expect(session?.status).toBe("pending_selection");
    expect(session?.accessTokenEncrypted).toMatch(/^v1:/);
    const bundle = JSON.parse(
      decryptSecret(session?.accessTokenEncrypted ?? ""),
    ) as {
      userToken: string;
      pageTokens: Record<string, string>;
      tokensByCandidate: Record<string, string>;
    };
    expect(bundle.userToken).toBe("LONG_USER_TOKEN");
    expect(bundle.tokensByCandidate["act_1001"]).toBe("LONG_USER_TOKEN");
    expect(JSON.stringify(session?.candidatesJson)).not.toContain("TOKEN");
    expect(JSON.stringify(session?.candidatesJson)).not.toContain(
      RAW_META_SECRET,
    );
  });

  it("completes a valid TikTok callback and stores encrypted access + refresh tokens", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    oauthRow = configuredTiktokRow();
    const { state, sessionId } = await startAndGetState("tiktok");

    const callback = await request(app)
      .get(`${SHOP_BASE}/tiktok/callback`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .query({ state, code: "valid-tiktok-code", scopes: "user.info.basic" });

    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe(
      `http://localhost:5173/shop/automation/inbox?tab=channels&oauthSession=${sessionId}`,
    );
    expect(callback.headers.location).not.toContain("TT_ACCESS_TOKEN");
    expect(callback.headers.location).not.toContain(RAW_TIKTOK_SECRET);
    const session = sessions.find((s) => s.id === sessionId);
    expect(session?.status).toBe("pending_selection");
    expect(decryptSecret(session?.accessTokenEncrypted ?? "")).toBe(
      "TT_ACCESS_TOKEN",
    );
    expect(decryptSecret(session?.refreshTokenEncrypted ?? "")).toBe(
      "TT_REFRESH_TOKEN",
    );
  });

  /* ---------------- Session read & completion ---------------- */

  it("scopes session reads by shopId (404 cross-shop) and never exposes tokens", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    oauthRow = configuredMetaRow();
    const { state, sessionId } = await startAndGetState("messenger");

    await request(app)
      .get(`${SHOP_BASE}/meta/callback`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .query({ state, code: "valid-meta-code" });

    const allowed = await request(app)
      .get(`${SHOP_BASE}/sessions/${sessionId}`)
      .set("Cookie", cookieFor(shopAdmin.id));
    expect(allowed.status).toBe(200);
    expect(allowed.body.data).toEqual({
      id: sessionId,
      provider: "meta",
      target: "messenger",
      status: "pending_selection",
      candidates: [
        {
          id: "page_2001",
          name: "DZKOM Page",
          externalId: "page_2001",
        },
      ],
    });
    expect(JSON.stringify(allowed.body)).not.toContain("PAGE_TOKEN_2001");

    prismaMock.user.findUnique.mockResolvedValue(otherShopAdmin);
    const crossShop = await request(app)
      .get(`${SHOP_BASE}/sessions/${sessionId}`)
      .set("Cookie", cookieFor(otherShopAdmin.id));
    expect(crossShop.status).toBe(404);
  });

  it("saves a decryptable AES-256-GCM token on meta_ads completion and blocks replay (409)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    oauthRow = configuredMetaRow();
    const { state, sessionId } = await startAndGetState("meta_ads");

    await request(app)
      .get(`${SHOP_BASE}/meta/callback`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .query({ state, code: "valid-meta-code" });

    const completed = await request(app)
      .post(`${SHOP_BASE}/sessions/${sessionId}/complete`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ candidateId: "act_1001" });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe("completed");
    expect(metaSettings.connected).toBe(true);
    expect(metaSettings.connectionMode).toBe("oauth");
    expect(metaSettings.accountName).toBe("Main Ad Account");
    expect(metaSettings.adAccountId).toBe("act_1001");
    expect(metaSettings.accessTokenEncrypted).toMatch(/^v1:/);
    expect(decryptSecret(metaSettings.accessTokenEncrypted ?? "")).toBe(
      "LONG_USER_TOKEN",
    );
    expect(limitsUpserts).toBe(1);

    const replay = await request(app)
      .post(`${SHOP_BASE}/sessions/${sessionId}/complete`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ candidateId: "act_1001" });
    expect(replay.status).toBe(409);

    prismaMock.user.findUnique.mockResolvedValue(otherShopAdmin);
    const crossShop = await request(app)
      .post(`${SHOP_BASE}/sessions/${sessionId}/complete`)
      .set("Cookie", cookieFor(otherShopAdmin.id))
      .send({ candidateId: "act_1001" });
    expect(crossShop.status).toBe(404);

    await new Promise((resolve) => setImmediate(resolve));
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "meta_ads.oauth_connect",
          entityType: "meta_ads_settings",
          shopId: 42,
        }),
      }),
    );
  });

  it("saves encrypted token on inbox channel completion", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    oauthRow = configuredMetaRow();
    const { state, sessionId } = await startAndGetState("instagram");

    await request(app)
      .get(`${SHOP_BASE}/meta/callback`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .query({ state, code: "valid-meta-code" });

    const oauthSession = sessions.find((s) => s.id === sessionId);
    const bundle = JSON.parse(
      decryptSecret(oauthSession?.accessTokenEncrypted ?? ""),
    ) as { pageTokens: Record<string, string> };
    expect(bundle.pageTokens["page_2001"]).toBe("PAGE_TOKEN_2001");

    const completed = await request(app)
      .post(`${SHOP_BASE}/sessions/${sessionId}/complete`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ candidateId: "ig_3001" });
    expect(completed.status).toBe(200);
    expect(inboxCreated).toBe(1);
    expect(channels).toHaveLength(1);
    const channel = channels[0];
    expect(channel?.type).toBe("instagram");
    expect(channel?.connectionMode).toBe("oauth");
    expect(channel?.name).toBe("dzkom.shop");
    expect(channel?.metadataJson).toEqual({ handle: "@dzkom.shop", pageId: "page_2001" });
    expect(decryptSecret(channel?.accessTokenEncrypted ?? "")).toBe(
      "PAGE_TOKEN_2001",
    );

    await new Promise((resolve) => setImmediate(resolve));
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "inbox.oauth_connect",
          entityType: "inbox_channel",
          shopId: 42,
        }),
      }),
    );
  });

  it("clears accessTokenEncrypted, tokenExpiresAt and connectionMode on meta-ads disconnect", async () => {
    prismaMock.user.findUnique.mockResolvedValue(shopAdmin);
    oauthRow = configuredMetaRow();
    const { state, sessionId } = await startAndGetState("meta_ads");

    await request(app)
      .get(`${SHOP_BASE}/meta/callback`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .query({ state, code: "valid-meta-code" });

    await request(app)
      .post(`${SHOP_BASE}/sessions/${sessionId}/complete`)
      .set("Cookie", cookieFor(shopAdmin.id))
      .send({ candidateId: "act_1001" });
    expect(metaSettings.accessTokenEncrypted).not.toBeNull();
    expect(metaSettings.tokenExpiresAt).toBeInstanceOf(Date);

    const disconnected = await request(app)
      .post("/api/shop/automation/meta-ads/disconnect")
      .set("Cookie", cookieFor(shopAdmin.id));
    expect(disconnected.status).toBe(200);
    expect(disconnected.body.data).toMatchObject({
      connected: false,
      hasAccessToken: false,
      connectionMode: "manual",
      tokenExpiresAt: null,
    });
    expect(metaSettings.accessTokenEncrypted).toBeNull();
    expect(metaSettings.tokenExpiresAt).toBeNull();
    expect(metaSettings.connectionMode).toBe("manual");
  });
});
