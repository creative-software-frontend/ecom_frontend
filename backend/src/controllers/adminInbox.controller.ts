import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import type {
  InboxAiAgent,
  InboxChannel,
  InboxMessage,
  InboxTeam,
} from "../../generated/prisma/client.js";
import { encryptSecret, maskSecret } from "../lib/crypto.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  createInboxAgentSchema,
  createInboxChannelSchema,
  createInboxConversationSchema,
  createInboxMessageSchema,
  createInboxTeamSchema,
  inboxConversationsQuerySchema,
  inboxIdParamSchema,
  updateInboxAgentSchema,
  updateInboxChannelSchema,
  updateInboxConversationSchema,
  updateInboxTeamSchema,
} from "../schemas/inbox.schema.js";

/* ================================================================
   Automation Inbox — tenant-isolated backend.
   Every handler uses req.user.shopId only; never body/query/params.
   Channel tokens are AES-256-GCM ciphertext at rest and are never
   returned in API responses.
   ================================================================ */

type DbClient = typeof prisma | Prisma.TransactionClient;

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (typeof shopId !== "number" || !Number.isInteger(shopId) || shopId <= 0) {
    res.status(403).json({
      success: false,
      message: "Shop access required.",
    });
    return null;
  }
  return shopId;
}

function parseRouteId(req: Request, res: Response): number | null {
  const parsed = inboxIdParamSchema.safeParse(req.params.id);
  if (!parsed.success) {
    sendValidationError(res, parsed.error);
    return null;
  }
  return parsed.data;
}

function notFound(res: Response, message = "Not found.") {
  return res.status(404).json({ success: false, message });
}

function internalError(res: Response) {
  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
}

/** Whitelisted channel DTO — never exposes ciphertext or decrypted tokens. */
function toSafeChannel(row: InboxChannel) {
  return {
    id: row.id,
    shopId: row.shopId,
    type: row.type,
    name: row.name,
    handle: row.handle,
    externalId: row.externalId,
    status: row.status,
    webhookUrl: row.webhookUrl,
    hasAccessToken: row.accessTokenEncrypted !== null,
    accessTokenPreview: maskSecret(row.accessTokenEncrypted).preview,
    connectionMode: row.connectionMode,
    tokenExpiresAt: row.tokenExpiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function parseAgentChannels(value: Prisma.JsonValue): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function toSafeAgent(row: InboxAiAgent) {
  return {
    id: row.id,
    shopId: row.shopId,
    name: row.name,
    channels: parseAgentChannels(row.channelsJson),
    language: row.language,
    tone: row.tone,
    prompt: row.prompt,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

type TeamWithRelations = InboxTeam & {
  members: { user: { id: number; name: string; email: string } }[];
  channels: { channel: { id: number; name: string; type: string } }[];
};

function toSafeTeam(row: TeamWithRelations) {
  const members = row.members.map((link) => link.user);
  const channels = row.channels.map((link) => link.channel);
  return {
    id: row.id,
    shopId: row.shopId,
    name: row.name,
    notifyOnAssign: row.notifyOnAssign,
    memberIds: members.map((member) => member.id),
    channelIds: channels.map((channel) => channel.id),
    members,
    channels,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function teamBasics(
  row: InboxTeam,
  memberIds: number[],
  channelIds: number[],
) {
  return {
    id: row.id,
    shopId: row.shopId,
    name: row.name,
    notifyOnAssign: row.notifyOnAssign,
    memberIds,
    channelIds,
    members: [],
    channels: [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function verifyShopUsers(
  db: DbClient,
  shopId: number,
  userIds: number[],
): Promise<boolean> {
  const uniqueIds = [...new Set(userIds)];
  if (uniqueIds.length === 0) return true;
  const found = await db.user.findMany({
    where: { id: { in: uniqueIds }, shopId },
    select: { id: true },
  });
  return found.length === uniqueIds.length;
}

async function verifyShopChannels(
  db: DbClient,
  shopId: number,
  channelIds: number[],
): Promise<boolean> {
  const uniqueIds = [...new Set(channelIds)];
  if (uniqueIds.length === 0) return true;
  const found = await db.inboxChannel.findMany({
    where: { id: { in: uniqueIds }, shopId },
    select: { id: true },
  });
  return found.length === uniqueIds.length;
}

async function verifyShopSingleUser(
  shopId: number,
  userId: number,
): Promise<boolean> {
  const found = await prisma.user.findFirst({
    where: { id: userId, shopId },
    select: { id: true },
  });
  return found !== null;
}

/* ----------------------------------------------------------------
   Channels
   ---------------------------------------------------------------- */

export async function listInboxChannels(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const rows = await prisma.inboxChannel.findMany({
      where: { shopId },
      orderBy: { createdAt: "desc" },
    });
    return res.status(200).json({ success: true, data: rows.map(toSafeChannel) });
  } catch {
    return internalError(res);
  }
}

export async function createInboxChannel(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = createInboxChannelSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;
  if (data.type === "telegram") {
    return res.status(422).json({
      success: false,
      message: "Telegram channel support is coming soon.",
    });
  }

  try {
    const accessTokenEncrypted =
      typeof data.accessToken === "string" && data.accessToken.length > 0
        ? encryptSecret(data.accessToken)
        : null;

    const created = await prisma.inboxChannel.create({
      data: {
        shopId,
        type: data.type,
        name: data.name,
        handle: data.handle,
        externalId: data.externalId ?? null,
        status: "connected",
        accessTokenEncrypted,
        webhookUrl: data.webhookUrl ?? null,
      },
    });
    return res.status(201).json({ success: true, data: toSafeChannel(created) });
  } catch {
    return internalError(res);
  }
}

export async function updateInboxChannel(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  const parsed = updateInboxChannelSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await prisma.inboxChannel.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Channel not found.");

    const patch = parsed.data;
    const update: Prisma.InboxChannelUncheckedUpdateInput = {};
    if (patch.name !== undefined) update.name = patch.name;
    if (patch.handle !== undefined) update.handle = patch.handle;
    if (patch.externalId !== undefined) update.externalId = patch.externalId;
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.webhookUrl !== undefined) update.webhookUrl = patch.webhookUrl;
    // Empty accessToken preserves the existing ciphertext.
    if (typeof patch.accessToken === "string" && patch.accessToken.length > 0) {
      update.accessTokenEncrypted = encryptSecret(patch.accessToken);
    }

    const updated = await prisma.inboxChannel.update({
      where: { id: existing.id },
      data: update,
    });
    return res.status(200).json({ success: true, data: toSafeChannel(updated) });
  } catch {
    return internalError(res);
  }
}

export async function deleteInboxChannel(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  try {
    const result = await prisma.inboxChannel.deleteMany({
      where: { id, shopId },
    });
    if (result.count === 0) return notFound(res, "Channel not found.");
    return res.status(200).json({ success: true, data: { id } });
  } catch {
    return internalError(res);
  }
}

/* ----------------------------------------------------------------
   Conversations & messages
   ---------------------------------------------------------------- */

export async function listInboxConversations(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = inboxConversationsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { channelType, status, q } = parsed.data;
  const where: Prisma.InboxConversationWhereInput = { shopId };
  if (channelType !== "all") where.channelType = channelType;
  if (status !== "all") where.status = status;
  if (q) {
    where.OR = [
      { customerName: { contains: q } },
      { preview: { contains: q } },
    ];
  }

  try {
    const rows = await prisma.inboxConversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
    });
    return res.status(200).json({ success: true, data: rows });
  } catch {
    return internalError(res);
  }
}

export async function createInboxConversation(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = createInboxConversationSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;
  try {
    const channel = await prisma.inboxChannel.findFirst({
      where: { id: data.channelId, shopId },
      select: { id: true, type: true },
    });
    if (!channel) return notFound(res, "Channel not found.");

    if (data.assignedUserId != null) {
      const valid = await verifyShopSingleUser(shopId, data.assignedUserId);
      if (!valid) {
        return notFound(
          res,
          "One or more users were not found in this shop.",
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const conversation = await tx.inboxConversation.create({
        data: {
          shopId,
          channelId: channel.id,
          channelType: channel.type,
          customerName: data.customerName,
          customerHandle: data.customerHandle ?? null,
          customerPhone: data.customerPhone ?? null,
          preview: data.initialMessage ? data.initialMessage.slice(0, 300) : "",
          unreadCount: data.initialMessage ? 1 : 0,
          assignedUserId: data.assignedUserId ?? null,
          status: "open",
        },
      });

      if (data.initialMessage) {
        await tx.inboxMessage.create({
          data: {
            shopId,
            conversationId: conversation.id,
            senderType: "customer",
            senderUserId: null,
            body: data.initialMessage,
          },
        });
      }

      return conversation;
    });

    return res.status(201).json({ success: true, data: created });
  } catch {
    return internalError(res);
  }
}

export async function getInboxConversationById(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  try {
    const row = await prisma.inboxConversation.findFirst({
      where: { id, shopId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!row) return notFound(res, "Conversation not found.");
    return res.status(200).json({ success: true, data: row });
  } catch {
    return internalError(res);
  }
}

export async function updateInboxConversation(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  const parsed = updateInboxConversationSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await prisma.inboxConversation.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Conversation not found.");

    const patch = parsed.data;
    if (patch.assignedUserId != null) {
      const valid = await verifyShopSingleUser(shopId, patch.assignedUserId);
      if (!valid) {
        return notFound(
          res,
          "One or more users were not found in this shop.",
        );
      }
    }

    const update: Prisma.InboxConversationUncheckedUpdateInput = {};
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.assignedUserId !== undefined) {
      update.assignedUserId = patch.assignedUserId;
    }
    if (patch.markRead === true) update.unreadCount = 0;

    const updated = await prisma.inboxConversation.update({
      where: { id: existing.id },
      data: update,
    });
    return res.status(200).json({ success: true, data: updated });
  } catch {
    return internalError(res);
  }
}

export async function createInboxMessage(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const conversationId = parseRouteId(req, res);
  if (conversationId === null) return;

  const parsed = createInboxMessageSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;
  try {
    const conversation = await prisma.inboxConversation.findFirst({
      where: { id: conversationId, shopId },
      select: { id: true },
    });
    if (!conversation) return notFound(res, "Conversation not found.");

    const now = new Date();
    const message: InboxMessage = await prisma.$transaction(async (tx) => {
      const created = await tx.inboxMessage.create({
        data: {
          shopId,
          conversationId,
          senderType: data.senderType,
          senderUserId:
            data.senderType === "agent" ? (req.user?.id ?? null) : null,
          body: data.body,
        },
      });

      await tx.inboxConversation.update({
        where: { id: conversationId },
        data: {
          preview: data.body.slice(0, 300),
          lastMessageAt: now,
          unreadCount:
            data.senderType === "customer" ? { increment: 1 } : 0,
          ...(data.senderType === "ai" ? { aiHandled: true } : {}),
        },
      });

      if (data.senderType === "agent" || data.senderType === "ai") {
        await tx.inboxConversation.updateMany({
          where: { id: conversationId, shopId, firstResponseAt: null },
          data: { firstResponseAt: now },
        });
      }

      return created;
    });

    return res.status(201).json({ success: true, data: message });
  } catch {
    return internalError(res);
  }
}

/* ----------------------------------------------------------------
   AI agents
   ---------------------------------------------------------------- */

export async function listInboxAgents(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const rows = await prisma.inboxAiAgent.findMany({
      where: { shopId },
      orderBy: { createdAt: "desc" },
    });
    return res.status(200).json({ success: true, data: rows.map(toSafeAgent) });
  } catch {
    return internalError(res);
  }
}

export async function createInboxAgent(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = createInboxAgentSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;
  try {
    const created = await prisma.inboxAiAgent.create({
      data: {
        shopId,
        name: data.name,
        channelsJson: [...new Set(data.channels)],
        language: data.language,
        tone: data.tone,
        prompt: data.prompt ?? null,
        active: data.active,
      },
    });
    return res.status(201).json({ success: true, data: toSafeAgent(created) });
  } catch {
    return internalError(res);
  }
}

export async function updateInboxAgent(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  const parsed = updateInboxAgentSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await prisma.inboxAiAgent.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res, "AI agent not found.");

    const patch = parsed.data;
    const update: Prisma.InboxAiAgentUncheckedUpdateInput = {};
    if (patch.name !== undefined) update.name = patch.name;
    if (patch.channels !== undefined) {
      update.channelsJson = [...new Set(patch.channels)];
    }
    if (patch.language !== undefined) update.language = patch.language;
    if (patch.tone !== undefined) update.tone = patch.tone;
    if (patch.prompt !== undefined) update.prompt = patch.prompt;
    if (patch.active !== undefined) update.active = patch.active;

    const updated = await prisma.inboxAiAgent.update({
      where: { id: existing.id },
      data: update,
    });
    return res.status(200).json({ success: true, data: toSafeAgent(updated) });
  } catch {
    return internalError(res);
  }
}

export async function deleteInboxAgent(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  try {
    const result = await prisma.inboxAiAgent.deleteMany({
      where: { id, shopId },
    });
    if (result.count === 0) return notFound(res, "AI agent not found.");
    return res.status(200).json({ success: true, data: { id } });
  } catch {
    return internalError(res);
  }
}

/* ----------------------------------------------------------------
   Teams
   ---------------------------------------------------------------- */

export async function listInboxTeams(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const rows = await prisma.inboxTeam.findMany({
      where: { shopId },
      include: {
        members: {
          select: { user: { select: { id: true, name: true, email: true } } },
        },
        channels: {
          select: {
            channel: { select: { id: true, name: true, type: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return res.status(200).json({ success: true, data: rows.map(toSafeTeam) });
  } catch {
    return internalError(res);
  }
}

export async function createInboxTeam(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = createInboxTeamSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const data = parsed.data;
  const memberIds = [...new Set(data.memberIds)];
  const channelIds = [...new Set(data.channelIds)];

  try {
    const created = await prisma.$transaction(async (tx) => {
      const usersOk = await verifyShopUsers(tx, shopId, memberIds);
      if (!usersOk) return null;
      const channelsOk = await verifyShopChannels(tx, shopId, channelIds);
      if (!channelsOk) return null;

      const team = await tx.inboxTeam.create({
        data: {
          shopId,
          name: data.name,
          notifyOnAssign: data.notifyOnAssign,
        },
      });

      if (memberIds.length > 0) {
        await tx.inboxTeamMember.createMany({
          data: memberIds.map((userId) => ({
            shopId,
            teamId: team.id,
            userId,
          })),
        });
      }
      if (channelIds.length > 0) {
        await tx.inboxTeamChannel.createMany({
          data: channelIds.map((channelId) => ({
            shopId,
            teamId: team.id,
            channelId,
          })),
        });
      }
      return team;
    });

    if (created === null) {
      return notFound(
        res,
        "One or more users or channels were not found in this shop.",
      );
    }
    return res
      .status(201)
      .json({ success: true, data: teamBasics(created, memberIds, channelIds) });
  } catch {
    return internalError(res);
  }
}

export async function updateInboxTeam(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  const parsed = updateInboxTeamSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const patch = parsed.data;
  try {
    const existing = await prisma.inboxTeam.findFirst({
      where: { id, shopId },
      include: { members: true, channels: true },
    });
    if (!existing) return notFound(res, "Team not found.");

    const memberIds =
      patch.memberIds !== undefined
        ? [...new Set(patch.memberIds)]
        : existing.members.map((link) => link.userId);
    const channelIds =
      patch.channelIds !== undefined
        ? [...new Set(patch.channelIds)]
        : existing.channels.map((link) => link.channelId);

    const usersOk = await verifyShopUsers(prisma, shopId, memberIds);
    if (!usersOk) {
      return notFound(res, "One or more users were not found in this shop.");
    }
    const channelsOk = await verifyShopChannels(prisma, shopId, channelIds);
    if (!channelsOk) {
      return notFound(res, "One or more channels were not found in this shop.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const update: Prisma.InboxTeamUncheckedUpdateInput = {};
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.notifyOnAssign !== undefined) {
        update.notifyOnAssign = patch.notifyOnAssign;
      }
      const team = await tx.inboxTeam.update({
        where: { id: existing.id },
        data: update,
      });

      if (patch.memberIds !== undefined) {
        await tx.inboxTeamMember.deleteMany({ where: { teamId: id, shopId } });
        if (memberIds.length > 0) {
          await tx.inboxTeamMember.createMany({
            data: memberIds.map((userId) => ({
              shopId,
              teamId: id,
              userId,
            })),
          });
        }
      }
      if (patch.channelIds !== undefined) {
        await tx.inboxTeamChannel.deleteMany({ where: { teamId: id, shopId } });
        if (channelIds.length > 0) {
          await tx.inboxTeamChannel.createMany({
            data: channelIds.map((channelId) => ({
              shopId,
              teamId: id,
              channelId,
            })),
          });
        }
      }
      return team;
    });

    return res
      .status(200)
      .json({ success: true, data: teamBasics(updated, memberIds, channelIds) });
  } catch {
    return internalError(res);
  }
}

export async function deleteInboxTeam(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseRouteId(req, res);
  if (id === null) return;

  try {
    const result = await prisma.inboxTeam.deleteMany({
      where: { id, shopId },
    });
    if (result.count === 0) return notFound(res, "Team not found.");
    return res.status(200).json({ success: true, data: { id } });
  } catch {
    return internalError(res);
  }
}

/* ----------------------------------------------------------------
   Reports
   ---------------------------------------------------------------- */

export async function getInboxReports(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const [
      totalConversations,
      openConversations,
      aiHandledCount,
      firstResponseRows,
      breakdown,
    ] = await Promise.all([
      prisma.inboxConversation.count({ where: { shopId } }),
      prisma.inboxConversation.count({ where: { shopId, status: "open" } }),
      prisma.inboxConversation.count({ where: { shopId, aiHandled: true } }),
      prisma.inboxConversation.findMany({
        where: { shopId, firstResponseAt: { not: null } },
        select: { createdAt: true, firstResponseAt: true },
      }),
      prisma.inboxConversation.groupBy({
        by: ["channelType"],
        where: { shopId },
        _count: { _all: true },
      }),
    ]);

    const aiHandledPercent =
      totalConversations === 0
        ? 0
        : Math.round((aiHandledCount / totalConversations) * 100);

    const responseMinutes = firstResponseRows
      .filter(
        (row): row is { createdAt: Date; firstResponseAt: Date } =>
          row.firstResponseAt !== null,
      )
      .map(
        (row) =>
          (row.firstResponseAt.getTime() - row.createdAt.getTime()) / 60_000,
      );

    const avgFirstResponseMinutes =
      responseMinutes.length === 0
        ? null
        : Math.round(
            (responseMinutes.reduce((sum, value) => sum + value, 0) /
              responseMinutes.length) *
              10,
          ) / 10;

    const channelBreakdown = breakdown.map((row) => ({
      channelType: row.channelType,
      count: row._count._all,
    }));

    return res.status(200).json({
      success: true,
      data: {
        totalConversations,
        openConversations,
        aiHandledCount,
        aiHandledPercent,
        avgFirstResponseMinutes,
        channelBreakdown,
        ordersCreated: 0,
      },
    });
  } catch {
    return internalError(res);
  }
}
