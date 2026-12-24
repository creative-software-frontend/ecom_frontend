import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SelectMap = Record<string, unknown>;
type WhereMap = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function applySelect(
  row: Record<string, unknown>,
  select: SelectMap | undefined,
): Record<string, unknown> {
  if (!select) return row;
  const output: Record<string, unknown> = {};
  for (const [key, enabled] of Object.entries(select)) {
    if (enabled) output[key] = row[key];
  }
  return output;
}

type DismissalRow = {
  id: number;
  shopId: number;
  ideaKey: string;
  dismissedDate: string;
};

const SHOP_ID = 7;
const OTHER_SHOP_ID = 8;
const USER_ID = 10;
const BASE = "/api/shop/automation/ai-studio";
const TODAY = new Date().toISOString().slice(0, 10);

const productRows: Array<Record<string, unknown>> = [
  {
    id: 101,
    shopId: SHOP_ID,
    name: "Premium Cotton Shirt",
    category: "Apparel",
    currentPrice: 850,
    stockQuantity: 3,
    stockAlertQty: 5,
    salesCount: 42,
    isFeatured: true,
    isActive: true,
    isBlocked: false,
    images: ["/uploads/shirt.webp"],
  },
  {
    id: 102,
    shopId: SHOP_ID,
    name: "Everyday Panjabi",
    category: "Apparel",
    currentPrice: 1200,
    stockQuantity: 18,
    stockAlertQty: null,
    salesCount: 25,
    isFeatured: false,
    isActive: true,
    isBlocked: false,
    images: ["/uploads/panjabi.webp"],
  },
  {
    id: 103,
    shopId: SHOP_ID,
    name: "Inactive Item",
    category: "General",
    currentPrice: 300,
    stockQuantity: 2,
    stockAlertQty: 5,
    salesCount: 99,
    isFeatured: false,
    isActive: false,
    isBlocked: false,
    images: [],
  },
  {
    id: 104,
    shopId: SHOP_ID,
    name: "Blocked Item",
    category: "General",
    currentPrice: 400,
    stockQuantity: 1,
    stockAlertQty: 5,
    salesCount: 88,
    isFeatured: false,
    isActive: true,
    isBlocked: true,
    images: [],
  },
  {
    id: 201,
    shopId: OTHER_SHOP_ID,
    name: "Other Shop Product",
    category: "Gadgets",
    currentPrice: 2500,
    stockQuantity: 9,
    stockAlertQty: 2,
    salesCount: 60,
    isFeatured: true,
    isActive: true,
    isBlocked: false,
    images: ["/uploads/gadget.webp"],
  },
];

function freshLibraryRows(): Array<Record<string, unknown>> {
  return [
    {
      id: 501,
      shopId: SHOP_ID,
      productId: 101,
      productName: "Premium Cotton Shirt",
      mode: "ad_copy",
      angle: "offer",
      language: "bangla_english",
      tone: "friendly",
      title: "Shirt Offer",
      body: "Order now with COD.",
      createdAt: new Date("2026-12-24T08:00:00.000Z"),
    },
    {
      id: 502,
      shopId: SHOP_ID,
      productId: null,
      productName: "Everyday Panjabi",
      mode: "hooks",
      angle: "urgency",
      language: "bangla",
      tone: "urgent",
      title: "Panjabi Hook",
      body: "স্টক সীমিত।",
      createdAt: new Date("2026-12-24T09:00:00.000Z"),
    },
    {
      id: 601,
      shopId: OTHER_SHOP_ID,
      productId: 201,
      productName: "Other Shop Product",
      mode: "ad_copy",
      angle: "offer",
      language: "english",
      tone: "premium",
      title: "Secret",
      body: "Other shop content.",
      createdAt: new Date("2026-12-24T10:00:00.000Z"),
    },
  ];
}

let libraryRows: Array<Record<string, unknown>> = freshLibraryRows();

let dismissals: DismissalRow[] = [];
let nextDismissalId = 1;
let nextLibraryId = 700;

function selectProduct(args: {
  where?: WhereMap;
  select?: SelectMap;
  take?: number;
}) {
  const where = args.where ?? {};
  let rows = productRows.filter((row) => {
    if (where.shopId !== undefined && row.shopId !== where.shopId) return false;
    if (where.isActive === true && row.isActive !== true) return false;
    if (where.isBlocked === false && row.isBlocked !== false) return false;
    if (where.id !== undefined && row.id !== where.id) return false;
    return true;
  });
  if (args.take !== undefined) rows = rows.slice(0, args.take);
  return rows.map((row) => applySelect(row, args.select));
}

const txMock = {
  aiGenerationUsage: {
    upsert: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
};

const prismaMock = {
  user: { findUnique: vi.fn() },
  auditLog: { create: vi.fn() },
  product: { findMany: vi.fn(), findFirst: vi.fn() },
  aiIdeaDismissal: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
  },
  aiStudioSettings: { upsert: vi.fn() },
  aiGenerationUsage: { findUnique: vi.fn() },
  aiContentItem: {
    findMany: vi.fn(),
    groupBy: vi.fn(),
    create: vi.fn(),
    deleteMany: vi.fn(),
  },
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

app.set("trust proxy", true);

const MARKETING_PERMISSIONS = {
  marketing: ["read", "update", "create", "delete"],
};

function authCookie(userId = USER_ID): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeUser(overrides: {
  shopId?: number | null;
  permissions?: Record<string, string[]>;
} = {}) {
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
      permissions: overrides.permissions ?? MARKETING_PERMISSIONS,
    },
    shop:
      shopId === null
        ? null
        : { id: shopId, name: `Shop ${shopId}`, slug: `shop-${shopId}`, status: "active" },
  };
}

function settingsRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    shopId: SHOP_ID,
    voiceDescription: "Polite, short sentences, friendly tone for COD shoppers.",
    avoidWords: "",
    defaultLanguage: "bangla_english",
    defaultTone: "friendly",
    prepareIdeasNightly: true,
    notifyIdeasReady: true,
    autoWriteTopCopies: false,
    dailyLimit: 40,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

function generateBody(overrides: Record<string, unknown> = {}) {
  return {
    mode: "ad_copy",
    angle: "offer",
    language: "bangla_english",
    tone: "friendly",
    count: 3,
    ...overrides,
  };
}

function libraryBody(overrides: Record<string, unknown> = {}) {
  return {
    mode: "ad_copy",
    productId: 101,
    productName: "Premium Cotton Shirt",
    angle: "offer",
    language: "bangla_english",
    tone: "friendly",
    title: "Fresh Title",
    body: "Fresh body text for COD shoppers.",
    ...overrides,
  };
}

function defaultUsageState() {
  let usedCount = 0;
  txMock.aiGenerationUsage.upsert.mockResolvedValue({ id: 1 });
  txMock.aiGenerationUsage.updateMany.mockImplementation(async (args: {
    where?: WhereMap;
    data?: { usedCount?: { increment?: number } };
  }) => {
    const limit = args.where?.usedCount as { lte?: number } | undefined;
    const increment = args.data?.usedCount?.increment ?? 0;
    if (limit?.lte !== undefined && usedCount > limit.lte) return { count: 0 };
    usedCount += increment;
    return { count: 1 };
  });
  txMock.aiGenerationUsage.findUniqueOrThrow.mockImplementation(async () => ({
    usedCount,
  }));
  prismaMock.aiGenerationUsage.findUnique.mockImplementation(async () => ({
    usedCount,
  }));
}

function primeDefaults() {
  dismissals = [];
  libraryRows = freshLibraryRows();
  nextDismissalId = 1;
  nextLibraryId = 700;
  defaultUsageState();

  prismaMock.user.findUnique.mockResolvedValue(makeUser());
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });

  prismaMock.product.findMany.mockImplementation(selectProduct);
  prismaMock.product.findFirst.mockImplementation((args: {
    where?: WhereMap;
    select?: SelectMap;
  }) => selectProduct(args)[0] ?? null);

  prismaMock.aiIdeaDismissal.findMany.mockImplementation((args: {
    where?: WhereMap;
  }) => {
    const where = args.where ?? {};
    return dismissals.filter((row) => {
      if (where.shopId !== undefined && row.shopId !== where.shopId) return false;
      if (where.dismissedDate !== undefined && row.dismissedDate !== where.dismissedDate)
        return false;
      return true;
    });
  });
  prismaMock.aiIdeaDismissal.upsert.mockImplementation((args: {
    where: { shopId_ideaKey_dismissedDate: WhereMap };
    create: Omit<DismissalRow, "id">;
  }) => {
    const key = args.where.shopId_ideaKey_dismissedDate;
    const existing = dismissals.find(
      (row) =>
        row.shopId === key.shopId &&
        row.ideaKey === key.ideaKey &&
        row.dismissedDate === key.dismissedDate,
    );
    if (existing) return existing;
    const created: DismissalRow = { id: nextDismissalId++, ...args.create };
    dismissals.push(created);
    return created;
  });
  prismaMock.aiIdeaDismissal.deleteMany.mockImplementation((args: {
    where?: WhereMap;
  }) => {
    const where = args.where ?? {};
    const before = dismissals.length;
    dismissals = dismissals.filter((row) => {
      if (where.shopId !== undefined && row.shopId !== where.shopId) return true;
      if (where.dismissedDate !== undefined && row.dismissedDate !== where.dismissedDate)
        return true;
      return false;
    });
    return { count: before - dismissals.length };
  });

  prismaMock.aiStudioSettings.upsert.mockImplementation((args: {
    create?: Record<string, unknown>;
    update?: Record<string, unknown>;
  }) => settingsRow({ ...args.create, ...args.update }));

  prismaMock.$transaction.mockImplementation((arg: unknown) => {
    if (Array.isArray(arg)) return Promise.all(arg);
    if (typeof arg === "function") {
      return (arg as (tx: typeof txMock) => unknown)(txMock);
    }
    return Promise.resolve(arg);
  });

  prismaMock.aiContentItem.findMany.mockImplementation((args: {
    where?: WhereMap;
  }) => {
    const where = args.where ?? {};
    return libraryRows
      .filter((row) => {
        if (where.shopId !== undefined && row.shopId !== where.shopId) return false;
        if (where.mode !== undefined && row.mode !== where.mode) return false;
        return true;
      })
      .sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt)),
      );
  });
  prismaMock.aiContentItem.groupBy.mockImplementation((args: {
    where?: WhereMap;
  }) => {
    const where = args.where ?? {};
    const counts = new Map<string, number>();
    for (const row of libraryRows) {
      if (where.shopId !== undefined && row.shopId !== where.shopId) continue;
      const mode = String(row.mode);
      counts.set(mode, (counts.get(mode) ?? 0) + 1);
    }
    return [...counts.entries()].map(([mode, count]) => ({
      mode,
      _count: { _all: count },
    }));
  });
  prismaMock.aiContentItem.create.mockImplementation((args: {
    data: Record<string, unknown>;
  }) => {
    const created = {
      id: nextLibraryId++,
      createdAt: new Date("2026-12-24T12:00:00.000Z"),
      ...args.data,
    };
    libraryRows.push(created);
    return created;
  });
  prismaMock.aiContentItem.deleteMany.mockImplementation((args: {
    where?: WhereMap;
  }) => {
    const where = args.where ?? {};
    const before = libraryRows.length;
    for (let i = libraryRows.length - 1; i >= 0; i -= 1) {
      const row = libraryRows[i];
      if (!row) continue;
      if (where.shopId !== undefined && row.shopId !== where.shopId) continue;
      if (where.id !== undefined && row.id !== where.id) continue;
      libraryRows.splice(i, 1);
    }
    return { count: before - libraryRows.length };
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  primeDefaults();
});

/* ================================================================
   Tenant + permission guards
   ================================================================ */

describe("AI Studio tenant isolation", () => {
  it("rejects Super Admin (shopId null) with 403 on products, settings and generate", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeUser({ shopId: null }));

    for (const [method, path, body] of [
      ["get", "/products", undefined],
      ["get", "/settings", undefined],
      ["post", "/generate", generateBody()],
    ] as const) {
      const call = body === undefined ? request(app)[method](`${BASE}${path}`) : request(app)[method](`${BASE}${path}`).send(body);
      const res = await call.set("Cookie", authCookie());
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ success: false, message: "Shop access required." });
    }
    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a shop user missing marketing permission with 403", async () => {
    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ permissions: { settings: ["read", "update"] } }),
    );

    const products = await request(app)
      .get(`${BASE}/products`)
      .set("Cookie", authCookie());
    expect(products.status).toBe(403);

    const generate = await request(app)
      .post(`${BASE}/generate`)
      .set("Cookie", authCookie())
      .send(generateBody());
    expect(generate.status).toBe(403);
  });
});

/* ================================================================
   Products & idea cards
   ================================================================ */

describe("AI Studio products and ideas", () => {
  it("GET /products filters by shopId, isActive and isBlocked, and maps price/stock", async () => {
    const res = await request(app)
      .get(`${BASE}/products`)
      .set("Cookie", authCookie());

    expect(res.status).toBe(200);
    expect(prismaMock.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: SHOP_ID, isActive: true, isBlocked: false },
        orderBy: [{ salesCount: "desc" }, { createdAt: "desc" }],
      }),
    );
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.items[0]).toMatchObject({
      id: 101,
      name: "Premium Cotton Shirt",
      priceBdt: 850,
      stock: 3,
      salesCount: 42,
    });
    expect(res.body.data.items[0]).not.toHaveProperty("currentPrice");
    expect(res.body.data.items[0]).not.toHaveProperty("stockQuantity");
  });

  it("GET /ideas excludes dismissed keys, dismiss is idempotent, DELETE restores", async () => {
    const initial = await request(app)
      .get(`${BASE}/ideas?batch=a`)
      .set("Cookie", authCookie());
    expect(initial.status).toBe(200);
    expect(initial.body.data.batch).toBe("a");
    expect(initial.body.data.date).toBe(TODAY);
    expect(initial.body.data.dismissedCount).toBe(0);
    expect(initial.body.data.items.length).toBeGreaterThan(0);

    const firstKey = String(initial.body.data.items[0].id);
    const secondKey = String(initial.body.data.items[1].id);

    const dismiss1 = await request(app)
      .post(`${BASE}/ideas/dismiss`)
      .set("Cookie", authCookie())
      .send({ ideaKey: firstKey });
    expect(dismiss1.status).toBe(200);
    expect(dismiss1.body.data).toEqual({ ideaKey: firstKey, dismissedDate: TODAY });

    const dismiss2 = await request(app)
      .post(`${BASE}/ideas/dismiss`)
      .set("Cookie", authCookie())
      .send({ ideaKey: firstKey });
    expect(dismiss2.status).toBe(200);
    expect(dismissals).toHaveLength(1);
    expect(prismaMock.aiIdeaDismissal.upsert).toHaveBeenCalledTimes(2);
    expect(prismaMock.aiIdeaDismissal.upsert).toHaveBeenNthCalledWith(2, {
      where: {
        shopId_ideaKey_dismissedDate: {
          shopId: SHOP_ID,
          ideaKey: firstKey,
          dismissedDate: TODAY,
        },
      },
      create: { shopId: SHOP_ID, ideaKey: firstKey, dismissedDate: TODAY },
      update: {},
    });

    const withDismissal = await request(app)
      .get(`${BASE}/ideas?batch=a`)
      .set("Cookie", authCookie());
    expect(withDismissal.body.data.dismissedCount).toBe(1);
    expect(withDismissal.body.data.items.map((item: { id: string }) => item.id)).not.toContain(firstKey);
    expect(withDismissal.body.data.items.map((item: { id: string }) => item.id)).toContain(secondKey);

    await request(app)
      .post(`${BASE}/ideas/dismiss`)
      .set("Cookie", authCookie())
      .send({ ideaKey: secondKey });

    const restored = await request(app)
      .delete(`${BASE}/ideas/dismiss`)
      .set("Cookie", authCookie());
    expect(restored.status).toBe(200);
    expect(restored.body.data).toEqual({ restoredCount: 2 });
    expect(prismaMock.aiIdeaDismissal.deleteMany).toHaveBeenCalledWith({
      where: { shopId: SHOP_ID, dismissedDate: TODAY },
    });

    const afterRestore = await request(app)
      .get(`${BASE}/ideas?batch=a`)
      .set("Cookie", authCookie());
    expect(afterRestore.body.data.dismissedCount).toBe(0);
    expect(afterRestore.body.data.items.map((item: { id: string }) => item.id)).toContain(firstKey);
  });

  it("GET /ideas?batch=b returns alternate cards", async () => {
    const a = await request(app)
      .get(`${BASE}/ideas?batch=a`)
      .set("Cookie", authCookie());
    const b = await request(app)
      .get(`${BASE}/ideas?batch=b`)
      .set("Cookie", authCookie());
    expect(b.status).toBe(200);
    expect(b.body.data.items.length).toBeGreaterThan(0);
    expect(a.body.data.items.map((item: { id: string }) => item.id)).not.toEqual(
      b.body.data.items.map((item: { id: string }) => item.id),
    );
  });
});

/* ================================================================
   Generation & quota reservation
   ================================================================ */

describe("AI Studio generation", () => {
  it("rejects another shop's productId with 404 without reserving quota", async () => {
    const res = await request(app)
      .post(`${BASE}/generate`)
      .set("Cookie", authCookie())
      .send(generateBody({ productId: 201 }));

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Product not found.");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("returns 429 when the atomic updateMany reservation fails", async () => {
    txMock.aiGenerationUsage.updateMany.mockResolvedValue({ count: 0 });

    const res = await request(app)
      .post(`${BASE}/generate`)
      .set("Cookie", authCookie())
      .send(generateBody({ count: 3 }));

    expect(res.status).toBe(429);
    expect(res.body.message).toBe("Daily AI generation limit reached.");
    expect(txMock.aiGenerationUsage.updateMany).toHaveBeenCalledWith({
      where: {
        shopId: SHOP_ID,
        usageDate: TODAY,
        usedCount: { lte: 40 - 3 },
      },
      data: { usedCount: { increment: 3 } },
    });
  });

  it("returns 429 when count exceeds dailyLimit", async () => {
    const res = await request(app)
      .post(`${BASE}/generate`)
      .set("Cookie", authCookie())
      .send(generateBody({ count: 5 }));

    expect(res.status).toBe(200);

    prismaMock.aiStudioSettings.upsert.mockResolvedValue(settingsRow({ dailyLimit: 2 }));
    const blocked = await request(app)
      .post(`${BASE}/generate`)
      .set("Cookie", authCookie())
      .send(generateBody({ count: 5 }));
    expect(blocked.status).toBe(429);
  });

  it("returns exact requested counts (1, 3, 5) with providerMode template_preview", async () => {
    let expectedUsed = 0;
    for (const count of [1, 3, 5] as const) {
      expectedUsed += count;
      const res = await request(app)
        .post(`${BASE}/generate`)
        .set("Cookie", authCookie())
        .send(
          generateBody({
            productId: 101,
            mode: count === 1 ? "hooks" : count === 3 ? "ad_copy" : "video_script",
            language: count === 1 ? "bangla" : count === 3 ? "bangla_english" : "english",
            count,
          }),
        );

      expect(res.status).toBe(200);
      expect(res.body.data.items).toHaveLength(count);
      expect(res.body.data.providerMode).toBe("template_preview");
      expect(res.body.data.dailyLimit).toBe(40);
      expect(res.body.data.usedToday).toBe(expectedUsed);
      const first = res.body.data.items[0];
      expect(first.productName).toBe("Premium Cotton Shirt");
      expect(first.mode).toBe(count === 1 ? "hooks" : count === 3 ? "ad_copy" : "video_script");
      if (count === 3) expect(first.body).toContain("৳850");
    }
  });
});

/* ================================================================
   Library
   ================================================================ */

describe("AI Studio library", () => {
  it("GET /library filters by shopId and optional mode, with mode counts", async () => {
    const all = await request(app)
      .get(`${BASE}/library`)
      .set("Cookie", authCookie());
    expect(all.status).toBe(200);
    expect(prismaMock.aiContentItem.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { shopId: SHOP_ID } }),
    );
    expect(all.body.data.items.map((item: { id: number }) => item.id)).toEqual([502, 501]);
    expect(all.body.data.counts).toEqual({
      all: 2,
      ad_copy: 1,
      video_script: 0,
      hooks: 1,
    });

    const filtered = await request(app)
      .get(`${BASE}/library?mode=ad_copy`)
      .set("Cookie", authCookie());
    expect(filtered.status).toBe(200);
    expect(prismaMock.aiContentItem.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { shopId: SHOP_ID, mode: "ad_copy" } }),
    );
    expect(filtered.body.data.items).toHaveLength(1);
  });

  it("POST /library rejects another shop's productId with 404 and forbids spoofed shopId", async () => {
    const otherShop = await request(app)
      .post(`${BASE}/library`)
      .set("Cookie", authCookie())
      .send(libraryBody({ productId: 201 }));
    expect(otherShop.status).toBe(404);
    expect(prismaMock.aiContentItem.create).not.toHaveBeenCalled();

    const spoofed = await request(app)
      .post(`${BASE}/library`)
      .set("Cookie", authCookie())
      .send(libraryBody({ shopId: OTHER_SHOP_ID }));
    expect(spoofed.status).toBe(422);
    expect(String(spoofed.body.errors.form)).toContain("shopId");
  });

  it("POST /library creates an item scoped to req.user.shopId", async () => {
    const res = await request(app)
      .post(`${BASE}/library`)
      .set("Cookie", authCookie())
      .send(libraryBody());

    expect(res.status).toBe(201);
    expect(prismaMock.aiContentItem.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ shopId: SHOP_ID, productId: 101 }),
    });
    expect(res.body.data.shopId).toBe(SHOP_ID);
  });

  it("DELETE /library/:id returns 404 when the item belongs to another shop", async () => {
    prismaMock.aiContentItem.deleteMany.mockResolvedValueOnce({ count: 0 });

    const res = await request(app)
      .delete(`${BASE}/library/601`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(404);
    expect(prismaMock.aiContentItem.deleteMany).toHaveBeenCalledWith({
      where: { id: 601, shopId: SHOP_ID },
    });
  });

  it("DELETE /library/:id validates id and deletes own item", async () => {
    const invalid = await request(app)
      .delete(`${BASE}/library/not-a-number`)
      .set("Cookie", authCookie());
    expect(invalid.status).toBe(422);

    const res = await request(app)
      .delete(`${BASE}/library/501`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ deleted: true });
  });
});

/* ================================================================
   Settings & Ad Doctor
   ================================================================ */

describe("AI Studio settings and ad doctor", () => {
  it("GET /settings returns settings with usedToday and aiConnected false", async () => {
    const res = await request(app)
      .get(`${BASE}/settings`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(200);
    expect(res.body.data.usedToday).toBe(0);
    expect(res.body.data.aiConnected).toBe(false);
    expect(res.body.data.dailyLimit).toBe(40);
  });

  it("PUT /settings forces autoWriteTopCopies false and rejects spoofed dailyLimit", async () => {
    const spoofed = await request(app)
      .put(`${BASE}/settings`)
      .set("Cookie", authCookie())
      .send({ dailyLimit: 9999 });
    expect(spoofed.status).toBe(422);
    expect(String(spoofed.body.errors.form)).toContain("dailyLimit");

    const res = await request(app)
      .put(`${BASE}/settings`)
      .set("Cookie", authCookie())
      .send({
        voiceDescription: "Short and polite.",
        avoidWords: "cheap, fake",
        defaultLanguage: "english",
        defaultTone: "premium",
        prepareIdeasNightly: false,
        notifyIdeasReady: false,
        autoWriteTopCopies: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.autoWriteTopCopies).toBe(false);
    expect(res.body.data.dailyLimit).toBe(40);
    expect(res.body.data.defaultLanguage).toBe("english");
    expect(res.body.data.aiConnected).toBe(false);
    expect(prismaMock.aiStudioSettings.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId: SHOP_ID },
        update: expect.objectContaining({ autoWriteTopCopies: false }),
      }),
    );
  });

  it("GET /ad-doctor returns the disconnected placeholder payload", async () => {
    const res = await request(app)
      .get(`${BASE}/ad-doctor`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ connected: false, summary: null, rows: [] });
  });
});
