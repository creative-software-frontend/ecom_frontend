import { z } from "zod";

/* ================================================================
   Automation Inbox input validation (Zod v4).
   Shop scope comes from req.user.shopId only — never from the client.
   ================================================================ */

export const inboxChannelTypeSchema = z.enum(
  ["messenger", "instagram", "whatsapp", "tiktok", "website", "telegram"],
  { error: "Select a valid channel type." },
);

export const inboxActiveChannelTypeSchema = z.enum(
  ["messenger", "instagram", "whatsapp", "tiktok", "website"],
  { error: "Select a valid channel type." },
);

export const inboxIdParamSchema = z.coerce
  .number({ error: "Enter a valid ID." })
  .int({ error: "ID must be a whole number." })
  .positive({ error: "ID must be positive." });

export const webhookUrlSchema = z
  .string({ error: "Enter a valid webhook URL." })
  .max(500, { error: "Webhook URL must be at most 500 characters." })
  .refine((value) => value === "" || /^https:\/\/\S+$/i.test(value), {
    error: "Webhook URL must start with https://.",
  })
  .nullable()
  .optional();

const trimmedString = (max: number, field: string) =>
  z
    .string({ error: `Enter ${field}.` })
    .trim()
    .max(max, { error: `${field} must be at most ${max} characters.` });

const accessTokenSchema = z
  .string({ error: "Enter a valid access token." })
  .max(2000, { error: "Access token must be at most 2000 characters." })
  .optional();

const positiveIdSchema = z
  .number({ error: "Enter a valid ID." })
  .int({ error: "ID must be a whole number." })
  .positive({ error: "ID must be positive." });

export const createInboxChannelSchema = z.strictObject({
  type: inboxChannelTypeSchema,
  name: trimmedString(120, "a channel name")
    .min(1, { error: "Channel name is required." }),
  handle: trimmedString(150, "a handle")
    .min(1, { error: "Handle is required." }),
  externalId: trimmedString(150, "an external ID").nullable().optional(),
  accessToken: accessTokenSchema,
  webhookUrl: webhookUrlSchema,
});

export const updateInboxChannelSchema = z.strictObject({
  name: trimmedString(120, "a channel name")
    .min(1, { error: "Channel name is required." })
    .optional(),
  handle: trimmedString(150, "a handle")
    .min(1, { error: "Handle is required." })
    .optional(),
  externalId: trimmedString(150, "an external ID").nullable().optional(),
  status: z.enum(["connected", "disconnected"], {
    error: "Select a valid channel status.",
  }).optional(),
  accessToken: accessTokenSchema,
  webhookUrl: webhookUrlSchema,
});

const inboxChannelFilterSchema = z.enum(
  ["all", "messenger", "instagram", "whatsapp", "tiktok", "website", "telegram"],
  { error: "Select a valid channel filter." },
);

export const inboxConversationsQuerySchema = z.object({
  channelType: inboxChannelFilterSchema.default("all"),
  status: z.enum(["all", "open", "closed"], {
    error: "Select a valid conversation status.",
  }).default("all"),
  q: trimmedString(100, "a search query").optional(),
});

export const createInboxConversationSchema = z.strictObject({
  channelId: positiveIdSchema,
  customerName: trimmedString(150, "a customer name")
    .min(1, { error: "Customer name is required." }),
  customerHandle: trimmedString(150, "a customer handle").nullable().optional(),
  customerPhone: trimmedString(32, "a customer phone").nullable().optional(),
  assignedUserId: positiveIdSchema.nullable().optional(),
  initialMessage: trimmedString(2000, "a message")
    .min(1, { error: "Initial message cannot be empty." })
    .optional(),
});

export const updateInboxConversationSchema = z.strictObject({
  status: z.enum(["open", "closed"], {
    error: "Select a valid conversation status.",
  }).optional(),
  assignedUserId: positiveIdSchema.nullable().optional(),
  markRead: z.boolean({ error: "Enter a valid boolean." }).optional(),
});

export const createInboxMessageSchema = z.strictObject({
  body: trimmedString(4000, "a message")
    .min(1, { error: "Message is required." }),
  senderType: z.enum(["agent", "customer", "ai"], {
    error: "Select a valid sender type.",
  }).default("agent"),
});

const inboxAgentLanguageSchema = z.enum(["English", "Bangla", "Bilingual"], {
  error: "Select a valid language.",
});

const inboxAgentToneSchema = z.enum(
  ["Friendly", "Professional", "Sales-focused"],
  { error: "Select a valid tone." },
);

const inboxAgentChannelsSchema = z
  .array(inboxActiveChannelTypeSchema, { error: "Select valid channels." })
  .max(5, { error: "Select at most 5 channels." });

const inboxAgentPromptSchema = trimmedString(3000, "a prompt").nullable().optional();

export const createInboxAgentSchema = z.strictObject({
  name: trimmedString(120, "an agent name")
    .min(1, { error: "Agent name is required." }),
  channels: inboxAgentChannelsSchema.default([]),
  language: inboxAgentLanguageSchema.default("English"),
  tone: inboxAgentToneSchema.default("Friendly"),
  prompt: inboxAgentPromptSchema,
  active: z.boolean({ error: "Enter a valid boolean." }).default(true),
});

export const updateInboxAgentSchema = z.strictObject({
  name: trimmedString(120, "an agent name")
    .min(1, { error: "Agent name is required." })
    .optional(),
  channels: inboxAgentChannelsSchema.optional(),
  language: inboxAgentLanguageSchema.optional(),
  tone: inboxAgentToneSchema.optional(),
  prompt: inboxAgentPromptSchema,
  active: z.boolean({ error: "Enter a valid boolean." }).optional(),
});

const teamMemberIdsSchema = z
  .array(positiveIdSchema, { error: "Select valid team members." })
  .max(100, { error: "Select at most 100 members." });

const teamChannelIdsSchema = z
  .array(positiveIdSchema, { error: "Select valid channels." })
  .max(50, { error: "Select at most 50 channels." });

export const createInboxTeamSchema = z.strictObject({
  name: trimmedString(120, "a team name")
    .min(1, { error: "Team name is required." }),
  memberIds: teamMemberIdsSchema.default([]),
  channelIds: teamChannelIdsSchema.default([]),
  notifyOnAssign: z.boolean({ error: "Enter a valid boolean." }).default(true),
});

export const updateInboxTeamSchema = z.strictObject({
  name: trimmedString(120, "a team name")
    .min(1, { error: "Team name is required." })
    .optional(),
  memberIds: teamMemberIdsSchema.optional(),
  channelIds: teamChannelIdsSchema.optional(),
  notifyOnAssign: z.boolean({ error: "Enter a valid boolean." }).optional(),
});
