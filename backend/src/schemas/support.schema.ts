import { z } from "zod";
import { fieldErrorsFromZod } from "../lib/validation.js";

/* ================================================================
   Support tickets. Categories and statuses mirror the string columns
   on SupportTicket so a crafted request cannot persist an unknown value.
   ================================================================ */

export const TICKET_CATEGORIES = [
  "pickup",
  "delivery",
  "payment",
  "billing",
  "service",
  "other",
] as const;
export const TICKET_STATUSES = ["open", "answered", "closed"] as const;
export const TICKET_STATUS_FILTERS = ["all", ...TICKET_STATUSES] as const;

const SUPPORT_ATTACHMENT_REGEX =
  /^\/uploads\/support\/[a-zA-Z0-9._-]+\.webp$/;

const attachmentUrlSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined) return null;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  })
  .refine(
    (value) => value === null || SUPPORT_ATTACHMENT_REGEX.test(value),
    "Invalid support attachment path.",
  )
  .refine((value) => value === null || value.length <= 500, {
    message: "Attachment path is too long.",
  });

const messageSchema = z
  .string()
  .trim()
  .min(1, "Message is required")
  .max(2000, "Message must be 2000 characters or fewer");

export const createTicketSchema = z.object({
  category: z.enum(TICKET_CATEGORIES),
  /** Blank input is treated as omitted; the server derives a readable title. */
  title: z
    .string()
    .trim()
    .max(200, "Title must be 200 characters or fewer")
    .optional()
    .transform((value) => (value ? value : undefined)),
  message: messageSchema,
  attachmentUrl: attachmentUrlSchema.optional(),
});

export const replyMessageSchema = z
  .object({
    message: z.string().trim().max(2000, "Message must be 2000 characters or fewer").default(""),
    attachmentUrl: attachmentUrlSchema.optional(),
  })
  .refine((data) => data.message.length > 0 || (data.attachmentUrl ?? null) !== null, {
    message: "Message or image attachment is required",
    path: ["message"],
  });

export const updateTicketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
});

export const shopSupportListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.enum(TICKET_STATUS_FILTERS).default("all"),
});

export const superSupportListQuerySchema = shopSupportListQuerySchema.extend({
  shopId: z.coerce.number().int().positive().optional(),
});

export const superCreateTicketSchema = createTicketSchema.extend({
  shopId: z.coerce.number().int().positive("Shop is required"),
});

export function formatSupportValidationErrors(
  error: z.ZodError,
): Record<string, string> {
  return fieldErrorsFromZod(error);
}

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type ReplyMessageInput = z.infer<typeof replyMessageSchema>;
export type UpdateTicketStatusInput = z.infer<
  typeof updateTicketStatusSchema
>;
