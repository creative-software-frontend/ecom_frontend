import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../generated/prisma/client.js";

type WhereMap = Record<string, unknown>;
type SelectMap = Record<string, unknown>;

const SHOP_ID = 7;
const OTHER_SHOP_ID = 8;
const USER_ID = 10;
const BASE = "/api/shop/automation/meta-ads";
const TODAY = new Date(
  Date.UTC(
    new Date().getUTCFullYear(),
    new Date().getUTCMonth(),
    new Date().getUTCDate(),
  ),
);
const YESTERDAY = new Date(TODAY);
YESTERDAY.setUTCDate(YESTERDAY.getUTCDate() - 1);

interface SettingsRow extends Record<string, unknown> {
  id: number;
  shopId: number;
  connected: boolean;
  accountName: string;
  adAccountId: string;
  usdRate: Prisma.Decimal;
  targetRealCpaBdt: number;
  syncFrequency: string;
  attributionWindow: string;
  lastSyncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface LimitsRow extends Record<string, unknown> {
  id: number;
  shopId: number;
  accountName: string;
  adAccountId: string;
  accountHealth: string;
  paymentCardLast4: string;
  dailySpendLimitUsd: Prisma.Decimal;
  monthlySpendLimitUsd: Prisma.Decimal;
  currentDailySpendUsd: Prisma.Decimal;
  currentMonthlySpendUsd: Prisma.Decimal;
  maxActiveCampaigns: number;
  activeCampaigns: number;
  alertsEnabled: boolean;
  spendCapWarningEnabled: boolean;
  spendCapWarningPercent: number;
  highReturnEnabled: boolean;
  highReturnRateAlertPercent: number;
  highCpaEnabled: boolean;
  highRealCpaAlertBdt: number;
  createdAt: Date;
  updatedAt: Date;
}

interface CampaignRow extends Record<string, unknown> {
  id: number;
  shopId: number;
  externalCampaignId: string | null;
  name: string;
  objective: string;
  status: string;
  verdict: string;
  spendUsd: Prisma.Decimal;
  clicks: number;
  ctr: Prisma.Decimal;
  orders: number;
  delivered: number;
  returned: number;
  revenueBdt: number;
  recommendation: string;
  createdAt: Date;
  updatedAt: Date;
}

interface CreativeRow extends Record<string, unknown> {
  id: number;
  shopId: number;
  campaignId: number | null;
  title: string;
  format: string;
  campaignName: string;
  hook: string;
  spendUsd: Prisma.Decimal;
  ctr: Prisma.Decimal;
  orders: number;
  delivered: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

interface ExpenseRow extends Record<string, unknown> {
  id: number;
  shopId: number;
  campaignId: number | null;
  expenseDate: Date;
  campaignName: string;
  description: string;
  amountUsd: Prisma.Decimal;
  category: string;
  status: string;
  expenseVoucherId: number | null;
  syncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface HeadRow extends Record<string, unknown> {
  id: number;
  shopId: number;
  title: string;
}

interface VoucherRow extends Record<string, unknown> {
  id: number;
  shopId: number;
  headId: number;
  createdById: number | null;
  expenseDate: Date;
  amount: Prisma.Decimal;
  details: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function matches(row: Record<string, unknown>, where?: WhereMap): boolean {
  if (!where) return true;
  for (const [key, condition] of Object.entries(where)) {
    const actual = row[key];
    if (
      isRecord(condition) &&
      !(condition instanceof Date) &&
      !(condition instanceof Prisma.Decimal)
    ) {
      if (condition.gte !== undefined) {
        if (!(actual instanceof Date) || actual < (condition.gte as Date)) {
          return false;
        }
      }
      if (condition.lte !== undefined) {
        if (!(actual instanceof Date) || actual > (condition.lte as Date)) {
          return false;
        }
      }
      continue;
    }
    if (actual !== condition) return false;
  }
  return true;
}

function applySelect(
  row: Record<string, unknown>,
  select?: SelectMap,
): Record<string, unknown> {
  if (!select) return row;
  const output: Record<string, unknown> = {};
  for (const [key, enabled] of Object.entries(select)) {
    if (enabled) output[key] = row[key];
  }
  return output;
}

function toDec(value: unknown): Prisma.Decimal {
  if (value instanceof Prisma.Decimal) return value;
  if (typeof value === "string" || typeof value === "number") {
    return new Prisma.Decimal(value);
  }
  return new Prisma.Decimal(0);
}

const prismaMock = {
  user: { findUnique: vi.fn() },
  auditLog: { create: vi.fn() },
  metaAdsSettings: { upsert: vi.fn(), update: vi.fn() },
  metaAdsAccountLimits: {
    upsert: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  metaAdCampaign: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  metaAdCreative: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  metaAdExpense: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  expenseHead: { upsert: vi.fn() },
  expenseVoucher: { create: vi.fn() },
  $transaction: vi.fn(),
};

const txMock = {
  metaAdsSettings: prismaMock.metaAdsSettings,
  metaAdsAccountLimits: prismaMock.metaAdsAccountLimits,
  metaAdExpense: prismaMock.metaAdExpense,
  expenseHead: prismaMock.expenseHead,
  expenseVoucher: prismaMock.expenseVoucher,
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

app.set("trust proxy", true);

const FULL_PERMISSIONS = {
  marketing: ["read", "update", "create", "delete"],
  expenses: ["read", "update", "create", "delete"],
};

function authCookie(userId = USER_ID): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeUser(
  overrides: {
    shopId?: number | null;
    permissions?: Record<string, string[]>;
  } = {},
) {
  const shopId = overrides.shopId === undefined ? SHOP_ID : overrides.shopId;
  return {
    id: USER_ID,
    email: "user@example.com",
    name: "Test User",
    status: "active",
    shopId,
    roleId: 3,
    role: {
      id: 3,
      name: shopId === null ? "super_admin" : "shop_admin",
      displayName: "Admin",
      permissions: overrides.permissions ?? FULL_PERMISSIONS,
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

function settingsRow(overrides: Record<string, unknown> = {}): SettingsRow {
  return {
    id: 1,
    shopId: SHOP_ID,
    connected: false,
    accountName: "",
    adAccountId: "",
    usdRate: new Prisma.Decimal("122.0000"),
    targetRealCpaBdt: 350,
    syncFrequency: "hourly",
    attributionWindow: "7d_click_1d_view",
    lastSyncedAt: null,
    createdAt: TODAY,
    updatedAt: TODAY,
    ...overrides,
  } as SettingsRow;
}

function limitsRow(overrides: Record<string, unknown> = {}): LimitsRow {
  return {
    id: 1,
    shopId: SHOP_ID,
    accountName: "Old Shop",
    adAccountId: "act_old",
    accountHealth: "healthy",
    paymentCardLast4: "4242",
    dailySpendLimitUsd: new Prisma.Decimal("100.00"),
    monthlySpendLimitUsd: new Prisma.Decimal("2000.00"),
    currentDailySpendUsd: new Prisma.Decimal("15.00"),
    currentMonthlySpendUsd: new Prisma.Decimal("320.00"),
    maxActiveCampaigns: 10,
    activeCampaigns: 2,
    alertsEnabled: true,
    spendCapWarningEnabled: true,
    spendCapWarningPercent: 80,
    highReturnEnabled: true,
    highReturnRateAlertPercent: 35,
    highCpaEnabled: true,
    highRealCpaAlertBdt: 280,
    createdAt: TODAY,
    updatedAt: TODAY,
    ...overrides,
  } as LimitsRow;
}

function campaignRow(overrides: Record<string, unknown> = {}): CampaignRow {
  return {
    id: 101,
    shopId: SHOP_ID,
    externalCampaignId: null,
    name: "Summer Sale",
    objective: "Sales conversions",
    status: "active",
    verdict: "scale",
    spendUsd: new Prisma.Decimal("10.00"),
    clicks: 500,
    ctr: new Prisma.Decimal("2.50"),
    orders: 20,
    delivered: 16,
    returned: 4,
    revenueBdt: 24000,
    recommendation: "Scale budget",
    createdAt: TODAY,
    updatedAt: TODAY,
    ...overrides,
  } as CampaignRow;
}

function creativeRow(overrides: Record<string, unknown> = {}): CreativeRow {
  return {
    id: 201,
    shopId: SHOP_ID,
    campaignId: 101,
    title: "Reel A",
    format: "Reel 9:16",
    campaignName: "Summer Sale",
    hook: "Limited stock",
    spendUsd: new Prisma.Decimal("3.00"),
    ctr: new Prisma.Decimal("3.10"),
    orders: 10,
    delivered: 8,
    status: "winner",
    createdAt: TODAY,
    updatedAt: TODAY,
    ...overrides,
  } as CreativeRow;
}

function expenseRow(overrides: Record<string, unknown> = {}): ExpenseRow {
  return {
    id: 301,
    shopId: SHOP_ID,
    campaignId: 101,
    expenseDate: TODAY,
    campaignName: "Summer Sale",
    description: "Day 1 boost",
    amountUsd: new Prisma.Decimal("12.34"),
    category: "ads_spend",
    status: "pending",
    expenseVoucherId: null,
    syncedAt: null,
    createdAt: TODAY,
    updatedAt: TODAY,
    ...overrides,
  } as ExpenseRow;
}

let settings: SettingsRow[];
let limits: LimitsRow[];
let campaigns: CampaignRow[];
let creatives: CreativeRow[];
let expenses: ExpenseRow[];
let heads: HeadRow[];
let vouchers: VoucherRow[];
let nextId: number;

function primeDefaults() {
  settings = [settingsRow()];
  limits = [limitsRow()];
  campaigns = [
    campaignRow(),
    campaignRow({
      id: 102,
      name: "Test Watch",
      verdict: "watch",
      spendUsd: new Prisma.Decimal("5.00"),
      clicks: 200,
      ctr: new Prisma.Decimal("1.25"),
      orders: 4,
      delivered: 2,
      returned: 1,
      revenueBdt: 3000,
      recommendation: "Watch closely",
    }),
    campaignRow({
      id: 901,
      shopId: OTHER_SHOP_ID,
      name: "Foreign Campaign",
    }),
  ];
  creatives = [
    creativeRow(),
    creativeRow({
      id: 202,
      title: "Image B",
      format: "Image 1:1",
      status: "fatigue",
    }),
    creativeRow({
      id: 901,
      shopId: OTHER_SHOP_ID,
      campaignId: 901,
      title: "Foreign Creative",
    }),
  ];
  expenses = [
    expenseRow(),
    expenseRow({
      id: 302,
      campaignId: null,
      expenseDate: YESTERDAY,
      campaignName: "Test Watch",
      description: "",
      amountUsd: new Prisma.Decimal("1.00"),
      category: "boost",
      status: "synced",
      expenseVoucherId: 55,
    }),
    expenseRow({
      id: 901,
      shopId: OTHER_SHOP_ID,
      campaignId: 901,
      campaignName: "Foreign Expense",
      amountUsd: new Prisma.Decimal("9.99"),
    }),
  ];
  heads = [];
  vouchers = [];
  nextId = 1000;

  prismaMock.user.findUnique.mockResolvedValue(makeUser());
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  prismaMock.$transaction.mockImplementation(
    async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock),
  );

  prismaMock.metaAdsSettings.upsert.mockImplementation(
    (args: {
      where: { shopId: number };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => {
      const shopId = args.where.shopId;
      let row = settings.find((item) => item.shopId === shopId);
      if (row) {
        const data = { ...args.update };
        if (data.usdRate !== undefined) data.usdRate = toDec(data.usdRate);
        Object.assign(row, data);
        return row;
      }
      const data = { ...args.create };
      if (data.usdRate !== undefined) data.usdRate = toDec(data.usdRate);
      row = settingsRow({ id: nextId++, shopId, ...data });
      settings.push(row);
      return row;
    },
  );

  prismaMock.metaAdsSettings.update.mockImplementation(
    (args: { where: { shopId: number }; data: Record<string, unknown> }) => {
      const row = settings.find((item) => item.shopId === args.where.shopId);
      if (!row) throw new Error("Settings not found");
      Object.assign(row, args.data);
      return row;
    },
  );

  prismaMock.metaAdsAccountLimits.upsert.mockImplementation(
    (args: {
      where: { shopId: number };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => {
      const shopId = args.where.shopId;
      let row = limits.find((item) => item.shopId === shopId);
      if (row) {
        Object.assign(row, args.update);
        return row;
      }
      row = limitsRow({ id: nextId++, shopId, ...args.create });
      limits.push(row);
      return row;
    },
  );

  prismaMock.metaAdsAccountLimits.findUnique.mockImplementation(
    (args: { where: { shopId: number } }) =>
      limits.find((item) => item.shopId === args.where.shopId) ?? null,
  );

  prismaMock.metaAdsAccountLimits.update.mockImplementation(
    (args: { where: { shopId: number }; data: Record<string, unknown> }) => {
      const row = limits.find((item) => item.shopId === args.where.shopId);
      if (!row) throw new Error("Limits not found");
      Object.assign(row, args.data);
      return row;
    },
  );

  prismaMock.metaAdCampaign.findMany.mockImplementation(
    (args: { where?: WhereMap }) =>
      campaigns.filter((row) => matches(row, args.where)),
  );

  prismaMock.metaAdCampaign.findFirst.mockImplementation(
    (args: { where?: WhereMap; select?: SelectMap }) => {
      const row = campaigns.find((item) => matches(item, args.where));
      return row ? applySelect(row, args.select) : null;
    },
  );

  prismaMock.metaAdCampaign.count.mockImplementation(
    (args: { where?: WhereMap }) =>
      campaigns.filter((row) => matches(row, args.where)).length,
  );

  prismaMock.metaAdCampaign.create.mockImplementation(
    (args: { data: Record<string, unknown> }) => {
      const data = { ...args.data };
      if (data.spendUsd !== undefined) data.spendUsd = toDec(data.spendUsd);
      if (data.ctr !== undefined) data.ctr = toDec(data.ctr);
      const row = campaignRow({ id: nextId++, ...data });
      campaigns.push(row);
      return row;
    },
  );

  prismaMock.metaAdCampaign.update.mockImplementation(
    (args: { where: { id: number }; data: Record<string, unknown> }) => {
      const row = campaigns.find((item) => item.id === args.where.id);
      if (!row) throw new Error("Campaign not found");
      const data = { ...args.data };
      if (data.spendUsd !== undefined) data.spendUsd = toDec(data.spendUsd);
      if (data.ctr !== undefined) data.ctr = toDec(data.ctr);
      Object.assign(row, data);
      return row;
    },
  );

  prismaMock.metaAdCampaign.deleteMany.mockImplementation(
    (args: { where?: WhereMap }) => {
      const before = campaigns.length;
      campaigns = campaigns.filter((row) => !matches(row, args.where));
      return { count: before - campaigns.length };
    },
  );

  prismaMock.metaAdCreative.findMany.mockImplementation(
    (args: { where?: WhereMap }) =>
      creatives.filter((row) => matches(row, args.where)),
  );

  prismaMock.metaAdCreative.findFirst.mockImplementation(
    (args: { where?: WhereMap; select?: SelectMap }) => {
      const row = creatives.find((item) => matches(item, args.where));
      return row ? applySelect(row, args.select) : null;
    },
  );

  prismaMock.metaAdCreative.create.mockImplementation(
    (args: { data: Record<string, unknown> }) => {
      const data = { ...args.data };
      if (data.spendUsd !== undefined) data.spendUsd = toDec(data.spendUsd);
      if (data.ctr !== undefined) data.ctr = toDec(data.ctr);
      const row = creativeRow({ id: nextId++, ...data });
      creatives.push(row);
      return row;
    },
  );

  prismaMock.metaAdCreative.update.mockImplementation(
    (args: { where: { id: number }; data: Record<string, unknown> }) => {
      const row = creatives.find((item) => item.id === args.where.id);
      if (!row) throw new Error("Creative not found");
      const data = { ...args.data };
      if (data.spendUsd !== undefined) data.spendUsd = toDec(data.spendUsd);
      if (data.ctr !== undefined) data.ctr = toDec(data.ctr);
      Object.assign(row, data);
      return row;
    },
  );

  prismaMock.metaAdCreative.deleteMany.mockImplementation(
    (args: { where?: WhereMap }) => {
      const before = creatives.length;
      creatives = creatives.filter((row) => !matches(row, args.where));
      return { count: before - creatives.length };
    },
  );

  prismaMock.metaAdExpense.findMany.mockImplementation(
    (args: { where?: WhereMap }) =>
      expenses.filter((row) => matches(row, args.where)),
  );

  prismaMock.metaAdExpense.findFirst.mockImplementation(
    (args: { where?: WhereMap; select?: SelectMap }) => {
      const row = expenses.find((item) => matches(item, args.where));
      return row ? applySelect(row, args.select) : null;
    },
  );

  prismaMock.metaAdExpense.create.mockImplementation(
    (args: { data: Record<string, unknown> }) => {
      const data = { ...args.data };
      if (data.amountUsd !== undefined) data.amountUsd = toDec(data.amountUsd);
      const row = expenseRow({ id: nextId++, ...data });
      expenses.push(row);
      return row;
    },
  );

  prismaMock.metaAdExpense.updateMany.mockImplementation(
    (args: { where?: WhereMap; data: Record<string, unknown> }) => {
      let count = 0;
      for (const row of expenses) {
        if (!matches(row, args.where)) continue;
        Object.assign(row, args.data);
        count += 1;
      }
      return { count };
    },
  );

  prismaMock.metaAdExpense.update.mockImplementation(
    (args: { where: { id: number }; data: Record<string, unknown> }) => {
      const row = expenses.find((item) => item.id === args.where.id);
      if (!row) throw new Error("Expense not found");
      Object.assign(row, args.data);
      return row;
    },
  );

  prismaMock.metaAdExpense.deleteMany.mockImplementation(
    (args: { where?: WhereMap }) => {
      const before = expenses.length;
      expenses = expenses.filter((row) => !matches(row, args.where));
      return { count: before - expenses.length };
    },
  );

  prismaMock.expenseHead.upsert.mockImplementation(
    (args: {
      where: { shopId_title: { shopId: number; title: string } };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => {
      const key = args.where.shopId_title;
      let row = heads.find(
        (item) => item.shopId === key.shopId && item.title === key.title,
      );
      if (row) {
        Object.assign(row, args.update);
        return row;
      }
      row = {
        id: nextId++,
        shopId: key.shopId,
        title: key.title,
        ...args.create,
      };
      heads.push(row);
      return row;
    },
  );

  prismaMock.expenseVoucher.create.mockImplementation(
    (args: { data: Record<string, unknown> }) => {
      const data = { ...args.data };
      if (data.amount !== undefined) data.amount = toDec(data.amount);
      const row: VoucherRow = {
        id: nextId++,
        shopId: SHOP_ID,
        headId: 0,
        createdById: null,
        expenseDate: TODAY,
        amount: new Prisma.Decimal(0),
        details: "",
        ...data,
      };
      vouchers.push(row);
      return row;
    },
  );
}

describe("Meta Ads backend", () => {
  beforeEach(() => {
    primeDefaults();
  });

  it("forbids Super Admin (shopId: null) on shop-scoped endpoints", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeUser({ shopId: null }));
    for (const path of ["/summary", "/settings", "/campaigns"]) {
      const res = await request(app)
        .get(`${BASE}${path}`)
        .set("Cookie", authCookie());
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    }
  });

  it("forbids users without marketing permissions", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ permissions: { expenses: ["read", "create"] } }),
    );
    const read = await request(app)
      .get(`${BASE}/summary`)
      .set("Cookie", authCookie());
    expect(read.status).toBe(403);

    const create = await request(app)
      .post(`${BASE}/campaigns`)
      .set("Cookie", authCookie())
      .send({ name: "No permission" });
    expect(create.status).toBe(403);
  });

  it("requires expenses:create on single and bulk sync", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({
        permissions: { marketing: ["read", "update", "create", "delete"] },
      }),
    );
    const single = await request(app)
      .post(`${BASE}/expenses/301/sync`)
      .set("Cookie", authCookie());
    expect(single.status).toBe(403);

    const bulk = await request(app)
      .post(`${BASE}/expenses/sync-pending`)
      .set("Cookie", authCookie());
    expect(bulk.status).toBe(403);
    expect(vouchers).toHaveLength(0);
  });

  it("POST /connect rejects invalid adAccountId, spoofed pixelId, and succeeds with valid payload", async () => {
    const invalid = await request(app)
      .post(`${BASE}/connect`)
      .set("Cookie", authCookie())
      .send({ accountName: "My Store", adAccountId: "123456789" });
    expect(invalid.status).toBe(422);
    expect(invalid.body.errors.adAccountId).toMatch(/act_/);

    const spoofed = await request(app)
      .post(`${BASE}/connect`)
      .set("Cookie", authCookie())
      .send({
        accountName: "My Store",
        adAccountId: "act_123456789",
        pixelId: "999999999999999",
      });
    expect(spoofed.status).toBe(422);
    expect(JSON.stringify(spoofed.body.errors)).toContain("pixelId");

    const connected = await request(app)
      .post(`${BASE}/connect`)
      .set("Cookie", authCookie())
      .send({
        accountName: "My Store Ads",
        adAccountId: "act_123456789",
        usdRate: "122.5000",
      });
    expect(connected.status).toBe(200);
    expect(connected.body.data.connected).toBe(true);
    expect(connected.body.data.adAccountId).toBe("act_123456789");
    expect(connected.body.data.usdRate).toBe("122.5000");
    expect(limits[0]?.accountName).toBe("My Store Ads");
    expect(limits[0]?.adAccountId).toBe("act_123456789");
  });

  it("POST /sync returns 422 when disconnected and 200 when connected", async () => {
    const disconnected = await request(app)
      .post(`${BASE}/sync`)
      .set("Cookie", authCookie());
    expect(disconnected.status).toBe(422);
    expect(disconnected.body.message).toBe(
      "Connect a Meta ad account before syncing.",
    );

    await request(app)
      .post(`${BASE}/connect`)
      .set("Cookie", authCookie())
      .send({ accountName: "My Store Ads", adAccountId: "act_123456789" });

    const synced = await request(app)
      .post(`${BASE}/sync`)
      .set("Cookie", authCookie());
    expect(synced.status).toBe(200);
    expect(synced.body.data.connected).toBe(true);
    expect(synced.body.data.providerMode).toBe("manual_preview");
    expect(synced.body.data.lastSyncedAt).toBeTruthy();

    const afterDisconnect = await request(app)
      .post(`${BASE}/disconnect`)
      .set("Cookie", authCookie());
    expect(afterDisconnect.body.data.connected).toBe(false);
  });

  it("GET /summary computes KPIs accurately with exact Decimal math", async () => {
    const res = await request(app)
      .get(`${BASE}/summary`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(200);
    expect(res.body.data.kpis).toEqual({
      spendUsd: "15.00",
      spendBdt: 1830,
      orders: 24,
      delivered: 18,
      returned: 5,
      deliveryRate: "75.0",
      realCpaBdt: 102,
      roas: "14.75",
    });
    expect(res.body.data.alerts).toEqual({
      topScale: 1,
      highReturn: 0,
      fatigueCount: 1,
    });
    expect(res.body.data.usdRate).toBe("122.0000");
    expect(res.body.data.dailyTrends).toHaveLength(7);
    const todayTrend = res.body.data.dailyTrends.at(-1);
    expect(todayTrend.date).toBe(TODAY.toISOString().slice(0, 10));
    expect(todayTrend.spendUsd).toBe("12.34");
    expect(todayTrend.spendBdt).toBe(1505);
    expect(todayTrend.expenseCount).toBe(1);
  });

  it("GET /settings and /limits normalize Decimals and mirror account details", async () => {
    const updated = await request(app)
      .put(`${BASE}/settings`)
      .set("Cookie", authCookie())
      .send({
        accountName: "Renamed Ads",
        adAccountId: "act_987654321",
        usdRate: 122.5,
        targetRealCpaBdt: 400,
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data.usdRate).toBe("122.5000");
    expect(limits[0]?.accountName).toBe("Renamed Ads");
    expect(limits[0]?.adAccountId).toBe("act_987654321");

    const limitsRes = await request(app)
      .get(`${BASE}/limits`)
      .set("Cookie", authCookie());
    expect(limitsRes.status).toBe(200);
    expect(limitsRes.body.data.activeCampaigns).toBe(2);
    expect(limitsRes.body.data.dailySpendLimitUsd).toBe("100.00");
    expect(limitsRes.body.data.monthlySpendLimitUsd).toBe("2000.00");
  });

  it("campaign CRUD enforces shop isolation and normalizes decimal strings", async () => {
    const created = await request(app)
      .post(`${BASE}/campaigns`)
      .set("Cookie", authCookie())
      .send({ name: "New Campaign", spendUsd: "19.5", ctr: 3.456 });
    expect(created.status).toBe(422);
    expect(created.body.errors.ctr).toBeDefined();

    const valid = await request(app)
      .post(`${BASE}/campaigns`)
      .set("Cookie", authCookie())
      .send({ name: "New Campaign", spendUsd: "19.5", ctr: 3.45 });
    expect(valid.status).toBe(201);
    expect(valid.body.data.spendUsd).toBe("19.50");
    expect(valid.body.data.ctr).toBe("3.45");

    const crossUpdate = await request(app)
      .put(`${BASE}/campaigns/901`)
      .set("Cookie", authCookie())
      .send({ name: "Hijacked" });
    expect(crossUpdate.status).toBe(404);
    expect(campaigns.find((row) => row.id === 901)?.name).toBe(
      "Foreign Campaign",
    );

    const crossStatus = await request(app)
      .patch(`${BASE}/campaigns/901/status`)
      .set("Cookie", authCookie())
      .send({ status: "paused" });
    expect(crossStatus.status).toBe(404);
    expect(campaigns.find((row) => row.id === 901)?.status).toBe("active");

    const crossDelete = await request(app)
      .delete(`${BASE}/campaigns/901`)
      .set("Cookie", authCookie());
    expect(crossDelete.status).toBe(404);
    expect(campaigns.find((row) => row.id === 901)).toBeDefined();

    const ownUpdate = await request(app)
      .put(`${BASE}/campaigns/101`)
      .set("Cookie", authCookie())
      .send({ verdict: "pause", spendUsd: 8.25 });
    expect(ownUpdate.status).toBe(200);
    expect(ownUpdate.body.data.spendUsd).toBe("8.25");

    const ownStatus = await request(app)
      .patch(`${BASE}/campaigns/101/status`)
      .set("Cookie", authCookie())
      .send({ status: "paused" });
    expect(ownStatus.status).toBe(200);
    expect(ownStatus.body.data.status).toBe("paused");

    const ownDelete = await request(app)
      .delete(`${BASE}/campaigns/101`)
      .set("Cookie", authCookie());
    expect(ownDelete.status).toBe(200);
    expect(campaigns.find((row) => row.id === 101)).toBeUndefined();
  });

  it("creative create/update/delete enforce campaign and row shop ownership", async () => {
    const crossCampaign = await request(app)
      .post(`${BASE}/creatives`)
      .set("Cookie", authCookie())
      .send({
        campaignId: 901,
        title: "Hijacked Creative",
        format: "Carousel",
      });
    expect(crossCampaign.status).toBe(404);
    expect(creatives).toHaveLength(3);

    const created = await request(app)
      .post(`${BASE}/creatives`)
      .set("Cookie", authCookie())
      .send({
        campaignId: 101,
        title: "Carousel C",
        format: "Carousel",
        spendUsd: "1.20",
      });
    expect(created.status).toBe(201);
    expect(created.body.data.spendUsd).toBe("1.20");

    const crossUpdate = await request(app)
      .put(`${BASE}/creatives/901`)
      .set("Cookie", authCookie())
      .send({ title: "Hijacked" });
    expect(crossUpdate.status).toBe(404);

    const crossDelete = await request(app)
      .delete(`${BASE}/creatives/901`)
      .set("Cookie", authCookie());
    expect(crossDelete.status).toBe(404);

    const filtered = await request(app)
      .get(`${BASE}/creatives?format=Reel%209:16`)
      .set("Cookie", authCookie());
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.items).toHaveLength(1);
    expect(filtered.body.data.counts["Reel 9:16"]).toBe(1);
  });

  it("expense creation rejects cross-shop campaignId and synced deletion returns 409", async () => {
    const crossCampaign = await request(app)
      .post(`${BASE}/expenses`)
      .set("Cookie", authCookie())
      .send({
        campaignId: 901,
        expenseDate: "2026-12-24",
        campaignName: "Hijacked",
        amountUsd: "5.00",
      });
    expect(crossCampaign.status).toBe(404);

    const precision = await request(app)
      .post(`${BASE}/expenses`)
      .set("Cookie", authCookie())
      .send({
        expenseDate: "2026-12-24",
        campaignName: "Precision",
        amountUsd: "5.123",
      });
    expect(precision.status).toBe(422);

    const created = await request(app)
      .post(`${BASE}/expenses`)
      .set("Cookie", authCookie())
      .send({
        campaignId: 101,
        expenseDate: "2026-12-24",
        campaignName: "Summer Sale",
        description: "New boost",
        amountUsd: "2.50",
        category: "boost",
      });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("pending");
    expect(created.body.data.expenseVoucherId).toBeNull();
    expect(created.body.data.expenseDate).toBe("2026-12-24T00:00:00.000Z");

    const deleteSynced = await request(app)
      .delete(`${BASE}/expenses/302`)
      .set("Cookie", authCookie());
    expect(deleteSynced.status).toBe(409);
    expect(deleteSynced.body.message).toBe(
      "Synced expenses cannot be deleted.",
    );

    const deletePending = await request(app)
      .delete(`${BASE}/expenses/301`)
      .set("Cookie", authCookie());
    expect(deletePending.status).toBe(200);
  });

  it("syncs an expense idempotently with exact Decimal BDT voucher amount", async () => {
    const first = await request(app)
      .post(`${BASE}/expenses/301/sync`)
      .set("Cookie", authCookie());
    expect(first.status).toBe(200);
    expect(heads).toHaveLength(1);
    expect(heads[0]?.title).toBe("Meta Ads");
    expect(heads[0]?.shopId).toBe(SHOP_ID);
    expect(vouchers).toHaveLength(1);

    const voucher = vouchers[0];
    expect(voucher?.amount.toFixed(2)).toBe("1505.48");
    expect(voucher?.details).toBe("Summer Sale - Day 1 boost ($12.34)");
    expect(voucher?.createdById).toBe(USER_ID);
    expect(voucher?.expenseDate).toEqual(TODAY);
    expect(first.body.data.voucher.amount).toBe("1505.48");
    expect(first.body.data.expense.expenseVoucherId).toBe(voucher?.id);
    expect(expenses.find((row) => row.id === 301)?.status).toBe("synced");

    const repeat = await request(app)
      .post(`${BASE}/expenses/301/sync`)
      .set("Cookie", authCookie());
    expect(repeat.status).toBe(409);
    expect(vouchers).toHaveLength(1);

    const listed = await request(app)
      .get(`${BASE}/expenses`)
      .set("Cookie", authCookie());
    expect(listed.status).toBe(200);
    expect(listed.body.data.totals).toEqual({
      totalUsd: "13.34",
      totalBdt: "1627.48",
      pendingCount: 0,
      pendingBdt: "0.00",
      syncedCount: 2,
      syncedBdt: "1627.48",
    });
  });

  it("sync avoids JS floating-point drift on half-cent BDT amounts", async () => {
    settings[0]!.usdRate = new Prisma.Decimal("14.5000");
    await request(app)
      .post(`${BASE}/expenses`)
      .set("Cookie", authCookie())
      .send({
        expenseDate: "2026-12-24",
        campaignName: "Precision Ads",
        amountUsd: "0.01",
      });

    const pending = expenses.find(
      (row) => row.shopId === SHOP_ID && row.campaignName === "Precision Ads",
    );
    expect(pending).toBeDefined();

    const res = await request(app)
      .post(`${BASE}/expenses/${pending?.id}/sync`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(200);
    // 0.01 * 14.5000 = 0.145 -> HALF_UP = 0.15 (float math yields 0.14)
    expect(res.body.data.voucher.amount).toBe("0.15");
    expect(vouchers[0]?.amount.toFixed(2)).toBe("0.15");
  });

  it("syncing a cross-shop expense returns 404 and creates no voucher", async () => {
    const res = await request(app)
      .post(`${BASE}/expenses/901/sync`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(404);
    expect(vouchers).toHaveLength(0);
    expect(expenses.find((row) => row.id === 901)?.status).toBe("pending");
  });

  it("POST /expenses/sync-pending syncs only shop pending rows and returns accurate syncedCount", async () => {
    await request(app)
      .post(`${BASE}/expenses`)
      .set("Cookie", authCookie())
      .send({
        expenseDate: "2026-12-24",
        campaignName: "Another Boost",
        amountUsd: "3.00",
      });

    const res = await request(app)
      .post(`${BASE}/expenses/sync-pending`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(200);
    expect(res.body.data.syncedCount).toBe(2);
    expect(vouchers).toHaveLength(2);
    expect(heads).toHaveLength(1);
    expect(prismaMock.expenseHead.upsert).toHaveBeenCalledTimes(1);
    expect(
      expenses
        .filter((row) => row.shopId === SHOP_ID)
        .every(
          (row) => row.status === "synced" && row.expenseVoucherId !== null,
        ),
    ).toBe(true);
    expect(expenses.find((row) => row.id === 901)?.status).toBe("pending");

    const repeat = await request(app)
      .post(`${BASE}/expenses/sync-pending`)
      .set("Cookie", authCookie());
    expect(repeat.status).toBe(200);
    expect(repeat.body.data.syncedCount).toBe(0);
    expect(vouchers).toHaveLength(2);
  });
});
