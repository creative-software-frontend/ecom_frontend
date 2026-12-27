import { z } from "zod";
import { IS_PRODUCTION } from "../config/env.js";

/* ================================================================
   Platform OAuth App config + one-click shop OAuth input validation.

   Secrets are never trimmed and an empty string preserves the stored
   ciphertext. Only an explicit provider disconnect clears credentials.
   ================================================================ */

export const OAUTH_TARGETS = [
  "meta_ads",
  "messenger",
  "instagram",
  "whatsapp",
  "tiktok",
] as const;
export type OAuthTarget = (typeof OAUTH_TARGETS)[number];

export const OAUTH_PROVIDERS = ["meta", "tiktok"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

/** Returns a clean origin (no path/query/hash/userinfo), or null if invalid. */
export function normalizePublicOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (trimmed === "") return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    if (IS_PRODUCTION || parsed.protocol !== "http:") return null;
  }
  if (parsed.username !== "" || parsed.password !== "") return null;
  if (parsed.search !== "" || parsed.hash !== "") return null;
  if (parsed.pathname !== "" && parsed.pathname !== "/") return null;
  if (parsed.hostname === "") return null;

  return `${parsed.protocol}//${parsed.host}`;
}

const optionalId = z
  .string()
  .trim()
  .max(120, { error: "Value must be 120 characters or fewer" })
  .nullable()
  .optional();

const optionalSecret = z
  .string()
  .max(500, { error: "Secret must be 500 characters or fewer" })
  .optional();

export const updatePlatformOAuthConfigSchema = z.strictObject({
  publicBaseUrl: z
    .string()
    .trim()
    .max(255, { error: "Public base URL must be 255 characters or fewer" })
    .refine((value) => value === "" || normalizePublicOrigin(value) !== null, {
      error:
        "Public base URL must be a valid origin without path, query, hash, or userinfo (HTTPS required in production)",
    })
    .nullable()
    .optional(),
  metaEnabled: z.boolean().optional(),
  metaAppId: optionalId,
  metaAppSecret: optionalSecret,
  metaGraphVersion: z
    .string()
    .trim()
    .max(20, { error: "Graph version must be 20 characters or fewer" })
    .regex(/^v\d+\.\d+$/, {
      error: "Graph version must look like v21.0",
    })
    .optional(),
  tiktokEnabled: z.boolean().optional(),
  tiktokClientKey: optionalId,
  tiktokClientSecret: optionalSecret,
  tiktokScopes: z
    .string()
    .trim()
    .max(255, { error: "Scopes must be 255 characters or fewer" })
    .optional(),
});

export const oauthProviderParamSchema = z.enum(OAUTH_PROVIDERS, {
  error: "Provider must be meta or tiktok",
});

export const startOAuthSchema = z.strictObject({
  target: z.enum(OAUTH_TARGETS, { error: "Unsupported OAuth target" }),
});

export const oauthCallbackQuerySchema = z.object({
  state: z.string().min(1, { error: "Missing OAuth state" }),
  code: z.string().min(1).optional(),
  error: z.string().optional(),
  error_description: z.string().optional(),
});

export const oauthSessionIdParamSchema = z.strictObject({
  id: z.string().uuid({ error: "Invalid OAuth session id" }),
});

export const completeOAuthSessionSchema = z.strictObject({
  candidateId: z
    .string()
    .trim()
    .min(1, { error: "Candidate id is required" })
    .max(200, { error: "Candidate id is too long" })
    .optional(),
});

export type UpdatePlatformOAuthConfigInput = z.infer<
  typeof updatePlatformOAuthConfigSchema
>;
