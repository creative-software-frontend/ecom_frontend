import { z } from "zod";

export const smsAudienceQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  source: z.enum(["all", "website", "manual"]).default("all"),
  days: z.enum(["7", "30", "90", "all"]).default("7"),
});

export const smsBroadcastSchema = z.object({
  title: z.string().trim().max(120).optional(),
  message: z
    .string()
    .trim()
    .min(1, "Message is required")
    .max(1000, "Message is too long"),
  q: z.string().trim().max(120).optional(),
  source: z.enum(["all", "website", "manual"]).default("all"),
  days: z.enum(["7", "30", "90", "all"]).default("7"),
});

export type SmsAudienceQuery = z.infer<typeof smsAudienceQuerySchema>;
export type SmsBroadcastInput = z.infer<typeof smsBroadcastSchema>;
