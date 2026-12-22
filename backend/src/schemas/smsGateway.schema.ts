import { z } from "zod";

/* ================================================================
   Custom HTTP REST SMS gateway input validation.

   `apiKey` / `secretKey` are deliberately not trimmed and an empty
   string preserves the stored ciphertext. Only the explicit disconnect
   endpoint clears credentials. `endpointUrl` must be HTTPS by default;
   `http://` is allowed only when `requestConfig.allowHttp === true`.
   Deeper SSRF checks run in the controller/tester.
   ================================================================ */

const secretInput = z.string().max(2000, "Value is too long").optional();

const endpointUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === "" || /^https?:\/\/\S+$/i.test(v),
    "Enter a valid HTTP or HTTPS endpoint URL",
  )
  .nullable()
  .optional();

const fieldMapSchema = z
  .object({
    to: z.string().max(60).default("to"),
    message: z.string().max(60).default("message"),
    senderId: z.string().max(60).default("sender_id"),
    apiKey: z.string().max(60).default("api_key"),
    secretKey: z.string().max(60).default("secret_key"),
  })
  .strict();

const extraParamSchema = z
  .object({
    key: z.string().trim().min(1).max(60),
    value: z.string().max(200),
  })
  .strict();

const successCheckSchema = z
  .object({
    statusField: z.string().max(100).default(""),
    successValue: z.string().max(100).default(""),
    errorField: z.string().max(100).default(""),
  })
  .strict();

export const smsGatewayRequestConfigSchema = z
  .object({
    allowHttp: z.boolean().default(false),
    httpMethod: z.enum(["POST", "GET"]).default("POST"),
    contentType: z.enum(["json", "form"]).default("json"),
    phoneFormat: z.enum(["local", "880", "plus880"]).default("local"),
    fieldMap: fieldMapSchema.default({
      to: "to",
      message: "message",
      senderId: "sender_id",
      apiKey: "api_key",
      secretKey: "secret_key",
    }),
    extraParams: z.array(extraParamSchema).max(5).default([]),
    successCheck: successCheckSchema.default({
      statusField: "",
      successValue: "",
      errorField: "",
    }),
  })
  .strict()
  .superRefine((value, ctx) => {
    const statusField = value.successCheck.statusField.trim();
    const successValue = value.successCheck.successValue.trim();
    if ((statusField === "") !== (successValue === "")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["successCheck", statusField === "" ? "statusField" : "successValue"],
        message:
          "Status Field Path and Success Value must both be provided or both be empty",
      });
    }

    const seen = new Set<string>();
    for (const [index, param] of value.extraParams.entries()) {
      const key = param.key.trim();
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["extraParams", index, "key"],
          message: "Extra param keys must be unique",
        });
      }
      seen.add(key);

      const reserved = activeMappedFieldKeys(value.fieldMap);
      if (reserved.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["extraParams", index, "key"],
          message: "Extra param key conflicts with a mapped gateway field",
        });
      }
    }
  });

export type SmsGatewayRequestConfig = z.infer<
  typeof smsGatewayRequestConfigSchema
>;

export const DEFAULT_SMS_REQUEST_CONFIG: SmsGatewayRequestConfig = {
  allowHttp: false,
  httpMethod: "POST",
  contentType: "json",
  phoneFormat: "local",
  fieldMap: {
    to: "to",
    message: "message",
    senderId: "sender_id",
    apiKey: "api_key",
    secretKey: "secret_key",
  },
  extraParams: [],
  successCheck: {
    statusField: "",
    successValue: "",
    errorField: "",
  },
};

function activeMappedFieldKeys(
  fieldMap: SmsGatewayRequestConfig["fieldMap"],
): Set<string> {
  const keys = new Set<string>();
  const maybeAdd = (key: string) => {
    const trimmed = key.trim();
    if (trimmed) keys.add(trimmed);
  };

  maybeAdd(fieldMap.to);
  maybeAdd(fieldMap.message);
  maybeAdd(fieldMap.senderId);
  // Treat secret/auth fields as reserved regardless of auth mode to avoid
  // accidental collisions when auth mode changes.
  maybeAdd(fieldMap.apiKey);
  maybeAdd(fieldMap.secretKey);
  return keys;
}

function coerceConfigInput(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const fieldMap =
    source.fieldMap &&
    typeof source.fieldMap === "object" &&
    !Array.isArray(source.fieldMap)
      ? (source.fieldMap as Record<string, unknown>)
      : {};
  const successCheck =
    source.successCheck &&
    typeof source.successCheck === "object" &&
    !Array.isArray(source.successCheck)
      ? (source.successCheck as Record<string, unknown>)
      : {};

  return {
    allowHttp:
      typeof source.allowHttp === "boolean"
        ? source.allowHttp
        : DEFAULT_SMS_REQUEST_CONFIG.allowHttp,
    httpMethod:
      source.httpMethod === "POST" || source.httpMethod === "GET"
        ? source.httpMethod
        : DEFAULT_SMS_REQUEST_CONFIG.httpMethod,
    contentType:
      source.contentType === "json" || source.contentType === "form"
        ? source.contentType
        : DEFAULT_SMS_REQUEST_CONFIG.contentType,
    phoneFormat:
      source.phoneFormat === "local" ||
      source.phoneFormat === "880" ||
      source.phoneFormat === "plus880"
        ? source.phoneFormat
        : DEFAULT_SMS_REQUEST_CONFIG.phoneFormat,
    fieldMap: {
      to:
        typeof fieldMap.to === "string"
          ? fieldMap.to
          : DEFAULT_SMS_REQUEST_CONFIG.fieldMap.to,
      message:
        typeof fieldMap.message === "string"
          ? fieldMap.message
          : DEFAULT_SMS_REQUEST_CONFIG.fieldMap.message,
      senderId:
        typeof fieldMap.senderId === "string"
          ? fieldMap.senderId
          : DEFAULT_SMS_REQUEST_CONFIG.fieldMap.senderId,
      apiKey:
        typeof fieldMap.apiKey === "string"
          ? fieldMap.apiKey
          : DEFAULT_SMS_REQUEST_CONFIG.fieldMap.apiKey,
      secretKey:
        typeof fieldMap.secretKey === "string"
          ? fieldMap.secretKey
          : DEFAULT_SMS_REQUEST_CONFIG.fieldMap.secretKey,
    },
    extraParams: Array.isArray(source.extraParams)
      ? source.extraParams
          .filter(
            (entry): entry is Record<string, unknown> =>
              !!entry && typeof entry === "object" && !Array.isArray(entry),
          )
          .map((entry) => ({
            key: typeof entry.key === "string" ? entry.key : "",
            value: typeof entry.value === "string" ? entry.value : "",
          }))
      : DEFAULT_SMS_REQUEST_CONFIG.extraParams,
    successCheck: {
      statusField:
        typeof successCheck.statusField === "string"
          ? successCheck.statusField
          : DEFAULT_SMS_REQUEST_CONFIG.successCheck.statusField,
      successValue:
        typeof successCheck.successValue === "string"
          ? successCheck.successValue
          : DEFAULT_SMS_REQUEST_CONFIG.successCheck.successValue,
      errorField:
        typeof successCheck.errorField === "string"
          ? successCheck.errorField
          : DEFAULT_SMS_REQUEST_CONFIG.successCheck.errorField,
    },
  };
}

/** Defensive DB reader: old/null/malformed rows resolve to safe defaults. */
export function normalizeSmsRequestConfig(raw: unknown): SmsGatewayRequestConfig {
  const parsed = smsGatewayRequestConfigSchema.safeParse(coerceConfigInput(raw));
  return parsed.success ? parsed.data : DEFAULT_SMS_REQUEST_CONFIG;
}

export const upsertSmsGatewaySchema = z
  .object({
    enabled: z.boolean().optional(),
    endpointUrl,
    apiKey: secretInput,
    secretKey: secretInput,
    senderId: z.string().trim().max(120).nullable().optional(),
    authHeader: z.enum(["bearer", "x-api-key", "payload"]).optional(),
    requestConfig: smsGatewayRequestConfigSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const candidate = value.endpointUrl?.trim() ?? "";
    if (candidate === "") return;
    const isHttp = /^http:\/\//i.test(candidate);
    const isHttps = /^https:\/\//i.test(candidate);
    if (!isHttp && !isHttps) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endpointUrl"],
        message: "Enter a valid HTTP or HTTPS endpoint URL",
      });
      return;
    }
    if (isHttp && value.requestConfig?.allowHttp !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endpointUrl"],
        message:
          "HTTP endpoints are allowed only when Allow HTTP (unencrypted) is enabled",
      });
    }
  });

export const toggleSmsGatewaySchema = z.object({
  enabled: z.boolean({ error: "enabled must be a boolean" }),
});

export const testSmsGatewaySchema = z.object({
  mobile: z
    .string()
    .trim()
    .regex(/^01[3-9]\d{8}$/, "Enter a valid BD mobile number (01XXXXXXXXX)"),
  message: z
    .string()
    .trim()
    .min(1)
    .max(320)
    .default("DZKOM SMS gateway test message."),
});

export const lockSmsGatewaySchema = z.object({
  isLocked: z.boolean({ error: "isLocked must be a boolean" }),
});

/** Super Admin OTP policy toggles + shop platform SMS billing controls. */
export const platformOtpSettingsSchema = z
  .object({
    registerOtpEnabled: z.boolean().optional(),
    loginOtpEnabled: z.boolean().optional(),
    shopSmsEnabled: z.boolean().optional(),
    smsRatePerPart: z
      .number()
      .finite()
      .min(0.01, "Rate must be at least 0.01")
      .max(50, "Rate must be 50.00 or less")
      .refine(
        (value) => Number.isInteger(Math.round(value * 100)),
        "Rate must have at most 2 decimal places",
      )
      .optional(),
  })
  .refine(
    (value) =>
      value.registerOtpEnabled !== undefined ||
      value.loginOtpEnabled !== undefined ||
      value.shopSmsEnabled !== undefined ||
      value.smsRatePerPart !== undefined,
    {
      message: "Provide at least one setting to update.",
      path: ["form"],
    },
  );

export const smsModeSchema = z.object({
  smsMode: z.enum(["own_gateway", "platform_sms"]),
});

export type UpsertSmsGatewayInput = z.infer<typeof upsertSmsGatewaySchema>;
export type TestSmsGatewayInput = z.infer<typeof testSmsGatewaySchema>;
