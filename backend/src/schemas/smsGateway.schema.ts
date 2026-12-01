import { z } from "zod";

/* ================================================================
   Custom HTTP REST SMS gateway input validation.

   `apiKey` is deliberately not trimmed and an empty string preserves
   the stored ciphertext. Only the explicit disconnect endpoint clears
   credentials. `endpointUrl` must be an HTTPS URL (or empty to clear);
   deeper SSRF checks run in the controller via the tester guard.
   ================================================================ */

const endpointUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === "" || /^https:\/\/\S+$/i.test(v),
    "Enter a valid HTTPS endpoint URL",
  )
  .nullable()
  .optional();

const secretInput = z.string().max(2000, "Value is too long").optional();

export const upsertSmsGatewaySchema = z.object({
  enabled: z.boolean().optional(),
  endpointUrl,
  apiKey: secretInput,
  senderId: z.string().trim().max(120).nullable().optional(),
  authHeader: z.enum(["bearer", "x-api-key"]).optional(),
});

export const toggleSmsGatewaySchema = z.object({
  enabled: z.boolean({ error: "enabled must be a boolean" }),
});

export const testSmsGatewaySchema = z.object({
  mobile: z
    .string()
    .trim()
    .regex(
      /^01[3-9]\d{8}$/,
      "Enter a valid BD mobile number (01XXXXXXXXX)",
    ),
  message: z
    .string()
    .trim()
    .min(1)
    .max(320)
    .default("Power Zenox SMS gateway test message."),
});

export const lockSmsGatewaySchema = z.object({
  isLocked: z.boolean({ error: "isLocked must be a boolean" }),
});

export type UpsertSmsGatewayInput = z.infer<typeof upsertSmsGatewaySchema>;
export type TestSmsGatewayInput = z.infer<typeof testSmsGatewaySchema>;
