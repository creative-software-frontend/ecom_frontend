import { z } from "zod";

export const marketingSettingsSaveSchema = z.object({
  facebook: z.object({
    enabled: z.boolean(),
    pixel_id: z.string().trim().max(60).default(""),
    test_event_code: z.string().trim().max(60).default(""),
    token_input: z.string().max(2000).optional().default(""),
  }),
  tiktok: z.object({
    enabled: z.boolean(),
    pixel_id: z.string().trim().max(60).default(""),
    token_input: z.string().max(2000).optional().default(""),
  }),
  gtm: z.object({
    enabled: z.boolean(),
    container_id: z
      .string()
      .trim()
      .max(40)
      .regex(/^(GTM-[A-Z0-9]{1,15})?$/, "Format must be GTM-XXXXXX")
      .default(""),
  }),
});

export const lockMarketingSettingsSchema = z.object({
  isLocked: z.boolean(),
});

export type MarketingSettingsSaveInput = z.infer<
  typeof marketingSettingsSaveSchema
>;
