import { z } from "zod"

// Pixel IDs are free-form here — real format validation lives in the backend.
export const marketingSchema = z.object({
  facebook: z.object({
    enabled: z.boolean(),
    pixel_id: z.string().trim().max(60, "Pixel ID is too long"),
    test_event_code: z.string().trim().max(60, "Test event code is too long"),
    // Input for a *new* token. Empty string means "keep the existing one".
    token_input: z.string().max(2000, "Token is too long"),
  }),
  tiktok: z.object({
    enabled: z.boolean(),
    pixel_id: z.string().trim().max(60, "Pixel ID is too long"),
    token_input: z.string().max(2000, "Token is too long"),
  }),
  gtm: z.object({
    enabled: z.boolean(),
    container_id: z
      .string()
      .trim()
      .max(40, "Container ID is too long")
      .regex(/^(GTM-[A-Z0-9]{1,15})?$/, "Format must be GTM-XXXXXX"),
  }),
})

export type MarketingFormValues = z.infer<typeof marketingSchema>

// Default form values — token_input always starts empty (server never sends
// real tokens). Token saved/updated metadata comes from the query response.
export const defaultMarketingValues: MarketingFormValues = {
  facebook: {
    enabled: false,
    pixel_id: "",
    test_event_code: "",
    token_input: "",
  },
  tiktok: {
    enabled: false,
    pixel_id: "",
    token_input: "",
  },
  gtm: {
    enabled: false,
    container_id: "",
  },
}
