import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

const SHOP_ID = 7;
const OTHER_SHOP_ID = 8;
const USER_ID = 10;
const BASE = "/api/shop/automation/inbox";

interface QueryArgs {
  where?: Where;
  orderBy?: Record<string, string>;
  select?: Record<string, boolean>;
  include?: Record<string, unknown>;
  data?: Row | Row[];
  by?: string[];
  _count?: Record<string, boolean>;
}

let users: Row[] = [];
let channels: Row[] = [];
let conversations: Row[] = [];
let messages: Row[] = [];
let agents: Row[] = [];
let teams: Row[] = [];
let teamMembers: Row[] = [];
let teamChannels: Row[] = [];
let nextId = 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function matches(row: Row, where?: Where): boolean {
  if (!where) return true;
  for (const [key, condition] of Object.entries(where)) {
    const actual = row[key];
    if (key === "OR" && Array.isArray(condition)) {
      if (!condition.some((sub) => matches(row, sub as Where))) return false;
      continue;
    }
    if (isRecord(condition) && !(condition instanceof Date)) {
      if ("in" in condition) {
        const list = condition.in;
        if (!Array.isArray(list) || !list.includes(actual)) return false;
      }
      if ("not" in condition && condition.not === null && actual === null) {
        return false;
      }
      if ("contains" in condition) {
        if (
          typeof actual !== "string" ||
          !actual
            .toLowerCase()
            .includes(String(condition.contains).toLowerCase())
        ) {
          return false;
        }
      }
      if ("gte" in condition) {
        if (!(actual instanceof Date) || actual < (condition.gte as Date)) {
          return false;
        }
      }
      if ("lte" in condition) {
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

function sortRows(rows: Row[], orderBy?: Record<string, string>): Row[] {
  if (!orderBy) return rows;
  const entry = Object.entries(orderBy)[0];
  if (!entry) return rows;
  const [key, direction] = entry;
  return [...rows].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    let cmp = 0;
    if (av instanceof Date && bv instanceof Date) {
      cmp = av.getTime() - bv.getTime();
    } else if (typeof av === "number" && typeof bv === "number") {
      cmp = av - bv;
    } else {
      cmp = String(av ?? "").localeCompare(String(bv ?? ""));
    }
    return direction === "desc" ? -cmp : cmp;
  });
}

function applyUpdate(row: Row, data: Row): Row {
  for (const [key, value] of Object.entries(data)) {
    if (isRecord(value) && "increment" in value) {
      row[key] = Number(row[key] ?? 0) + Number(value.increment);
    } else {
      row[key] = value;
    }
  }
  return row;
}

function transform(
  row: Row,
  args: QueryArgs = {},
  includeFn?: (r: Row, include: Record<string, unknown>) => Row,
): Row {
  let out = row;
  if (args.include && includeFn) out = includeFn(out, args.include);
  if (args.select) {
    const picked: Row = {};
    for (const [key, enabled] of Object.entries(args.select)) {
      if (enabled) picked[key] = out[key];
    }
    return picked;
  }
  return out;
}

function makeDelegate(
  getTable: () => Row[],
  defaults: Row = {},
  includeFn?: (r: Row, include: Record<string, unknown>) => Row,
) {
  return {
    findMany: vi.fn(async (args: QueryArgs = {}) => {
      const rows = getTable().filter((row) => matches(row, args.where));
      return sortRows(rows, args.orderBy).map((row) =>
        transform(row, args, includeFn),
      );
    }),
    findFirst: vi.fn(async (args: QueryArgs = {}) => {
      const row = getTable().find((item) => matches(item, args.where));
      return row ? transform(row, args, includeFn) : null;
    }),
    findUnique: vi.fn(async (args: { where: Where }) => {
      const row = getTable().find((item) => matches(item, args.where));
      return row ? transform(row) : null;
    }),
    create: vi.fn(async (args: { data: Row }) => {
      const row: Row = {
        id: nextId++,
        ...defaults,
        ...args.data,
        createdAt: new Date(),
      };
      getTable().push(row);
      return transform(row, {}, includeFn);
    }),
    update: vi.fn(async (args: { where: Where; data: Row }) => {
      const row = getTable().find((item) => matches(item, args.where));
      if (!row) return null;
      applyUpdate(row, args.data);
      return transform(row, {}, includeFn);
    }),
    updateMany: vi.fn(async (args: { where?: Where; data: Row }) => {
      const affected = getTable().filter((item) => matches(item, args.where));
      for (const row of affected) applyUpdate(row, args.data);
      return { count: affected.length };
    }),
    deleteMany: vi.fn(async (args: { where?: Where }) => {
      const table = getTable();
      const before = table.length;
      const kept = table.filter((item) => !matches(item, args.where));
      table.length = 0;
      table.push(...kept);
      return { count: before - table.length };
    }),
    createMany: vi.fn(async (args: { data: Row | Row[] }) => {
      const rows = Array.isArray(args.data) ? args.data : [args.data];
      for (const data of rows) {
        getTable().push({
          id: nextId++,
          createdAt: new Date(),
          ...data,
        });
      }
      return { count: rows.length };
    }),
    count: vi.fn(async (args: { where?: Where } = {}) =>
      getTable().filter((row) => matches(row, args.where)).length,
    ),
    groupBy: vi.fn(
      async (args: { by: string[]; where?: Where; _count?: Row }) => {
        const groups = new Map<string, Row>();
        for (const row of getTable().filter((item) => matches(item, args.where))) {
          const key = String(row[args.by[0] ?? ""]);
          const current = groups.get(key);
          if (current) {
            current._count._all += 1;
          } else {
            groups.set(key, {
              [args.by[0] ?? ""]: row[args.by[0] ?? ""],
              _count: { _all: 1 },
            });
          }
        }
        return [...groups.values()];
      },
    ),
  };
}

function includeTeam(row: Row, include: Record<string, unknown>): Row {
  const out: Row = { ...row };
  if (include.members) {
    out.members = teamMembers
      .filter((link) => link.teamId === row.id)
      .map((link) => ({
        user:
          users.find((user) => user.id === link.userId) ?? {
            id: link.userId,
            name: "",
            email: "",
          },
      }));
  }
  if (include.channels) {
    out.channels = teamChannels
      .filter((link) => link.teamId === row.id)
      .map((link) => ({
        channel:
          channels.find((channel) => channel.id === link.channelId) ?? {
            id: link.channelId,
            name: "",
            type: "",
          },
      }));
  }
  return out;
}

function includeConversation(row: Row, include: Record<string, unknown>): Row {
  const out: Row = { ...row };
  if (include.messages) {
    out.messages = sortRows(
      messages.filter((msg) => msg.conversationId === row.id),
      { createdAt: "asc" },
    );
  }
  return out;
}

const delegates = {
  user: makeDelegate(() => users),
  inboxChannel: makeDelegate(() => channels, {
    status: "connected",
    externalId: null,
    accessTokenEncrypted: null,
    webhookUrl: null,
  }),
  inboxConversation: makeDelegate(
    () => conversations,
    {
      preview: "",
      status: "open",
      unreadCount: 0,
      aiHandled: false,
      firstResponseAt: null,
    },
    includeConversation,
  ),
  inboxMessage: makeDelegate(() => messages),
  inboxAiAgent: makeDelegate(() => agents, { active: true, prompt: null }),
  inboxTeam: makeDelegate(() => teams, { notifyOnAssign: true }, includeTeam),
  inboxTeamMember: makeDelegate(() => teamMembers),
  inboxTeamChannel: makeDelegate(() => teamChannels),
};

const prismaMock = {
  ...delegates,
  $transaction: vi.fn(),
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { decryptSecret, encryptSecret } = await import("../src/lib/crypto.js");

app.set("trust proxy", true);

function authCookie(userId = USER_ID): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeUser(id: number, shopId: number | null, permissions: Record<string, string[]>) {
  return {
    id,
    email: `user${id}@example.com`,
    name: `User ${id}`,
    passwordHash: "hash",
    roleId: shopId === null ? 1 : 3,
    shopId,
    status: "active",
    role: {
      id: shopId === null ? 1 : 3,
      name: shopId === null ? "super_admin" : "shop_admin",
      displayName: "Admin",
      scope: shopId === null ? "platform" : "shop",
      permissions,
      isSystem: true,
    },
    shop:
      shopId === null
        ? null
        : { id: shopId, name: `Shop ${shopId}`, slug: `shop-${shopId}`, status: "active" },
  };
}

const FULL_PERMISSIONS = {
  marketing: ["read", "create", "update", "delete"],
};

function channelRow(overrides: Row = {}): Row {
  return {
    id: 1,
    shopId: SHOP_ID,
    type: "messenger",
    name: "Page Inbox",
    handle: "@shop",
    externalId: null,
    status: "connected",
    accessTokenEncrypted: null,
    webhookUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function conversationRow(overrides: Row = {}): Row {
  return {
    id: 20,
    shopId: SHOP_ID,
    channelId: 1,
    channelType: "messenger",
    customerName: "Rahim",
    customerHandle: null,
    customerPhone: null,
    preview: "Hi",
    status: "open",
    unreadCount: 2,
    assignedUserId: null,
    aiHandled: false,
    firstResponseAt: null,
    lastMessageAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function agentRow(overrides: Row = {}): Row {
  return {
    id: 30,
    shopId: SHOP_ID,
    name: "Sales Bot",
    channelsJson: ["messenger", "instagram"],
    language: "English",
    tone: "Friendly",
    prompt: null,
    active: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function teamRow(overrides: Row = {}): Row {
  return {
    id: 40,
    shopId: SHOP_ID,
    name: "Support Team",
    notifyOnAssign: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  users = [
    makeUser(USER_ID, SHOP_ID, FULL_PERMISSIONS),
    makeUser(2, null, { "*": ["*"] }),
    makeUser(11, OTHER_SHOP_ID, FULL_PERMISSIONS),
    makeUser(12, SHOP_ID, {}),
  ];
  channels = [];
  conversations = [];
  messages = [];
  agents = [];
  teams = [];
  teamMembers = [];
  teamChannels = [];
  nextId = 1000;

  prismaMock.$transaction.mockImplementation(
    async (cb: (tx: typeof delegates) => Promise<unknown>) => cb(delegates),
  );
});

describe("Automation Inbox — tenant-isolated backend", () => {
  it("rejects Super Admin (shopId: null) with 403", async () => {
    const res = await request(app)
      .get(`${BASE}/channels`)
      .set("Cookie", authCookie(2));
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it("rejects a shop user without marketing permission with 403", async () => {
    const res = await request(app)
      .get(`${BASE}/channels`)
      .set("Cookie", authCookie(12));
    expect(res.status).toBe(403);
  });

  it("blocks telegram on channel create (422)", async () => {
    const res = await request(app)
      .post(`${BASE}/channels`)
      .set("Cookie", authCookie())
      .send({ type: "telegram", name: "TG", handle: "@tg" });
    expect(res.status).toBe(422);
    expect(res.body.message).toBe("Telegram channel support is coming soon.");
    expect(channels).toHaveLength(0);
  });

  it("encrypts accessToken on create and never exposes raw or ciphertext", async () => {
    const rawToken = "super-secret-page-token-9876";
    const res = await request(app)
      .post(`${BASE}/channels`)
      .set("Cookie", authCookie())
      .send({
        type: "messenger",
        name: "Main Page",
        handle: "@main",
        accessToken: rawToken,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.hasAccessToken).toBe(true);
    expect(res.body.data.accessTokenPreview).toBe("••••9876");
    expect(JSON.stringify(res.body)).not.toContain(rawToken);
    expect(JSON.stringify(res.body)).not.toContain("accessTokenEncrypted");
    expect(res.body.data.status).toBe("connected");

    const stored = channels[0];
    expect(stored.accessTokenEncrypted).not.toBe(rawToken);
    expect(String(stored.accessTokenEncrypted)).toMatch(/^v1:/);
    expect(decryptSecret(String(stored.accessTokenEncrypted))).toBe(rawToken);
  });

  it("preserves ciphertext on empty accessToken and blocks cross-shop channel PATCH", async () => {
    const ciphertext = encryptSecret("existing-token-1234");
    channels = [channelRow({ id: 1, accessTokenEncrypted: ciphertext })];
    channels.push(channelRow({ id: 2, shopId: OTHER_SHOP_ID }));

    const preserved = await request(app)
      .patch(`${BASE}/channels/1`)
      .set("Cookie", authCookie())
      .send({ name: "Renamed", accessToken: "" });
    expect(preserved.status).toBe(200);
    expect(channels[0].accessTokenEncrypted).toBe(ciphertext);

    const rotated = await request(app)
      .patch(`${BASE}/channels/1`)
      .set("Cookie", authCookie())
      .send({ accessToken: "rotated-token-5678" });
    expect(rotated.status).toBe(200);
    expect(channels[0].accessTokenEncrypted).not.toBe(ciphertext);
    expect(decryptSecret(String(channels[0].accessTokenEncrypted))).toBe(
      "rotated-token-5678",
    );
    expect(JSON.stringify(rotated.body)).not.toContain("rotated-token-5678");

    const crossShop = await request(app)
      .patch(`${BASE}/channels/2`)
      .set("Cookie", authCookie())
      .send({ name: "Hijack" });
    expect(crossShop.status).toBe(404);
  });

  it("returns 404 on cross-shop channel DELETE and deletes own channel", async () => {
    channels = [
      channelRow({ id: 1 }),
      channelRow({ id: 2, shopId: OTHER_SHOP_ID }),
    ];
    const crossShop = await request(app)
      .delete(`${BASE}/channels/2`)
      .set("Cookie", authCookie());
    expect(crossShop.status).toBe(404);

    const own = await request(app)
      .delete(`${BASE}/channels/1`)
      .set("Cookie", authCookie());
    expect(own.status).toBe(200);
    expect(channels).toHaveLength(1);
    expect(channels[0].shopId).toBe(OTHER_SHOP_ID);
  });

  it("rejects cross-shop channelId or assignedUserId on conversation create", async () => {
    channels = [channelRow({ id: 1 }), channelRow({ id: 2, shopId: OTHER_SHOP_ID })];

    const badChannel = await request(app)
      .post(`${BASE}/conversations`)
      .set("Cookie", authCookie())
      .send({ channelId: 2, customerName: "Rahim" });
    expect(badChannel.status).toBe(404);

    const badUser = await request(app)
      .post(`${BASE}/conversations`)
      .set("Cookie", authCookie())
      .send({ channelId: 1, customerName: "Rahim", assignedUserId: 11 });
    expect(badUser.status).toBe(404);
    expect(conversations).toHaveLength(0);
  });

  it("creates a conversation with initial customer message and snapshot channelType", async () => {
    channels = [channelRow({ id: 1, type: "instagram" })];
    const res = await request(app)
      .post(`${BASE}/conversations`)
      .set("Cookie", authCookie())
      .send({
        channelId: 1,
        customerName: "Karim",
        customerHandle: "@karim",
        initialMessage: "Assalamu Alaikum, is this available?",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.channelType).toBe("instagram");
    expect(res.body.data.preview).toBe("Assalamu Alaikum, is this available?");
    expect(res.body.data.unreadCount).toBe(1);
    expect(messages).toHaveLength(1);
    expect(messages[0].senderType).toBe("customer");
    expect(messages[0].shopId).toBe(SHOP_ID);
  });

  it("returns 404 on cross-shop conversation GET", async () => {
    conversations = [
      conversationRow({ id: 20 }),
      conversationRow({ id: 21, shopId: OTHER_SHOP_ID }),
    ];
    const crossShop = await request(app)
      .get(`${BASE}/conversations/21`)
      .set("Cookie", authCookie());
    expect(crossShop.status).toBe(404);

    const own = await request(app)
      .get(`${BASE}/conversations/20`)
      .set("Cookie", authCookie());
    expect(own.status).toBe(200);
    expect(own.body.data.id).toBe(20);
  });

  it("resets unreadCount and conditionally sets firstResponseAt on agent reply", async () => {
    conversations = [
      conversationRow({ id: 20, unreadCount: 3, firstResponseAt: null }),
      conversationRow({ id: 21, shopId: OTHER_SHOP_ID, unreadCount: 4 }),
    ];

    const res = await request(app)
      .post(`${BASE}/conversations/20/messages`)
      .set("Cookie", authCookie())
      .send({ body: "Yes, available in Dhaka." });
    expect(res.status).toBe(201);
    expect(res.body.data.senderType).toBe("agent");
    expect(res.body.data.senderUserId).toBe(USER_ID);
    expect(conversations[0].unreadCount).toBe(0);
    expect(conversations[0].preview).toBe("Yes, available in Dhaka.");
    expect(conversations[0].firstResponseAt).toBeInstanceOf(Date);

    const updateManyCalls = delegates.inboxConversation.updateMany.mock.calls;
    expect(updateManyCalls.length).toBeGreaterThan(0);
    const lastCall = updateManyCalls[updateManyCalls.length - 1]?.[0];
    expect(lastCall?.where).toMatchObject({
      id: 20,
      shopId: SHOP_ID,
      firstResponseAt: null,
    });
    expect(lastCall?.data.firstResponseAt).toBeInstanceOf(Date);

    const crossShop = await request(app)
      .post(`${BASE}/conversations/21/messages`)
      .set("Cookie", authCookie())
      .send({ body: "Hijack" });
    expect(crossShop.status).toBe(404);
  });

  it("increments unreadCount on customer message and marks aiHandled on ai message", async () => {
    conversations = [conversationRow({ id: 20, unreadCount: 1 })];

    const customer = await request(app)
      .post(`${BASE}/conversations/20/messages`)
      .set("Cookie", authCookie())
      .send({ body: "Any discount?", senderType: "customer" });
    expect(customer.status).toBe(201);
    expect(customer.body.data.senderUserId).toBeNull();
    expect(conversations[0].unreadCount).toBe(2);

    const ai = await request(app)
      .post(`${BASE}/conversations/20/messages`)
      .set("Cookie", authCookie())
      .send({ body: "10% off today!", senderType: "ai" });
    expect(ai.status).toBe(201);
    expect(conversations[0].aiHandled).toBe(true);
    expect(conversations[0].unreadCount).toBe(0);
  });

  it("rejects cross-shop agent PATCH/DELETE and normalizes invalid channelsJson", async () => {
    agents = [
      agentRow({
        id: 30,
        channelsJson: ["messenger", 42, null, "whatsapp"],
      }),
      agentRow({ id: 31, shopId: OTHER_SHOP_ID }),
    ];

    const list = await request(app)
      .get(`${BASE}/agents`)
      .set("Cookie", authCookie());
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].channels).toEqual(["messenger", "whatsapp"]);

    const badPatch = await request(app)
      .patch(`${BASE}/agents/31`)
      .set("Cookie", authCookie())
      .send({ active: false });
    expect(badPatch.status).toBe(404);

    const badDelete = await request(app)
      .delete(`${BASE}/agents/31`)
      .set("Cookie", authCookie());
    expect(badDelete.status).toBe(404);

    const goodPatch = await request(app)
      .patch(`${BASE}/agents/30`)
      .set("Cookie", authCookie())
      .send({ name: "Support Bot", channels: ["website", "website"] });
    expect(goodPatch.status).toBe(200);
    expect(goodPatch.body.data.channels).toEqual(["website"]);
  });

  it("rejects telegram in agent channels and dedupes active channels on create", async () => {
    const bad = await request(app)
      .post(`${BASE}/agents`)
      .set("Cookie", authCookie())
      .send({ name: "Bot", channels: ["telegram"] });
    expect(bad.status).toBe(422);

    const good = await request(app)
      .post(`${BASE}/agents`)
      .set("Cookie", authCookie())
      .send({ name: "Bot", channels: ["messenger", "messenger", "tiktok"] });
    expect(good.status).toBe(201);
    expect(good.body.data.channels).toEqual(["messenger", "tiktok"]);
    expect(good.body.data.language).toBe("English");
    expect(good.body.data.tone).toBe("Friendly");
  });

  it("rejects cross-shop memberIds/channelIds on team create and returns flattened display lists", async () => {
    channels = [
      channelRow({ id: 1 }),
      channelRow({ id: 2, shopId: OTHER_SHOP_ID }),
    ];
    teams = [teamRow({ id: 40 })];
    teamMembers = [
      { id: 1, shopId: SHOP_ID, teamId: 40, userId: USER_ID, createdAt: new Date() },
    ];
    teamChannels = [
      { id: 1, shopId: SHOP_ID, teamId: 40, channelId: 1, createdAt: new Date() },
    ];

    const badMember = await request(app)
      .post(`${BASE}/teams`)
      .set("Cookie", authCookie())
      .send({ name: "Sales", memberIds: [11] });
    expect(badMember.status).toBe(404);

    const badChannel = await request(app)
      .post(`${BASE}/teams`)
      .set("Cookie", authCookie())
      .send({ name: "Sales", channelIds: [2] });
    expect(badChannel.status).toBe(404);

    const good = await request(app)
      .post(`${BASE}/teams`)
      .set("Cookie", authCookie())
      .send({ name: "Sales", memberIds: [USER_ID, USER_ID], channelIds: [1] });
    expect(good.status).toBe(201);
    expect(good.body.data.memberIds).toEqual([USER_ID]);
    expect(good.body.data.channelIds).toEqual([1]);

    const list = await request(app)
      .get(`${BASE}/teams`)
      .set("Cookie", authCookie());
    expect(list.status).toBe(200);
    const supportTeam = list.body.data.find((team: Row) => team.id === 40);
    expect(supportTeam.memberIds).toEqual([USER_ID]);
    expect(supportTeam.channelIds).toEqual([1]);
    expect(supportTeam.members[0].email).toBe("user10@example.com");
    expect(supportTeam.channels[0].type).toBe("messenger");
  });

  it("returns 404 on cross-shop team DELETE", async () => {
    teams = [teamRow({ id: 40 }), teamRow({ id: 41, shopId: OTHER_SHOP_ID })];
    const crossShop = await request(app)
      .delete(`${BASE}/teams/41`)
      .set("Cookie", authCookie());
    expect(crossShop.status).toBe(404);

    const own = await request(app)
      .delete(`${BASE}/teams/40`)
      .set("Cookie", authCookie());
    expect(own.status).toBe(200);
    expect(teams).toHaveLength(1);
    expect(teams[0].shopId).toBe(OTHER_SHOP_ID);
  });

  it("returns zero-state shop-scoped reports", async () => {
    const res = await request(app)
      .get(`${BASE}/reports`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      totalConversations: 0,
      openConversations: 0,
      aiHandledCount: 0,
      aiHandledPercent: 0,
      avgFirstResponseMinutes: null,
      channelBreakdown: [],
      ordersCreated: 0,
    });
  });

  it("returns real shop-scoped populated reports", async () => {
    const created = new Date("2026-12-24T10:00:00Z");
    conversations = [
      conversationRow({
        id: 20,
        channelType: "messenger",
        status: "open",
        aiHandled: true,
        createdAt: created,
        firstResponseAt: new Date(created.getTime() + 2 * 60_000),
      }),
      conversationRow({
        id: 21,
        channelType: "instagram",
        status: "closed",
        aiHandled: false,
        createdAt: created,
        firstResponseAt: new Date(created.getTime() + 4 * 60_000),
      }),
      conversationRow({
        id: 22,
        channelType: "messenger",
        status: "open",
        aiHandled: false,
        createdAt: created,
        firstResponseAt: null,
      }),
      conversationRow({
        id: 23,
        shopId: OTHER_SHOP_ID,
        channelType: "whatsapp",
        status: "open",
        aiHandled: true,
        createdAt: created,
        firstResponseAt: new Date(created.getTime() + 99 * 60_000),
      }),
    ];

    const res = await request(app)
      .get(`${BASE}/reports`)
      .set("Cookie", authCookie());
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      totalConversations: 3,
      openConversations: 2,
      aiHandledCount: 1,
      aiHandledPercent: 33,
      avgFirstResponseMinutes: 3,
      channelBreakdown: [
        { channelType: "messenger", count: 2 },
        { channelType: "instagram", count: 1 },
      ],
      ordersCreated: 0,
    });
  });
});
