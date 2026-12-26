import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import type { Prisma } from "../../generated/prisma/client.js";
import { z } from "zod";
import {
  ensurePlatformOAuthConfig,
  resolveOAuthBaseUrl,
  type PlatformOAuthRow,
} from "../controllers/adminSuperOAuthConfig.controller.js";
import { JWT_SECRET } from "../config/env.js";
import { encryptSecret, decryptSecret } from "./crypto.js";
import {
  OAUTH_TARGETS,
  type OAuthProvider,
  type OAuthTarget,
} from "../schemas/oauth.schema.js";

/* ================================================================
   One-click OAuth infrastructure for Meta and TikTok.

   Provider app secrets are decrypted only in server memory while
   exchanging an authorization code. Upstream tokens are stored ONLY
   as encrypted bundles on OAuthSession / shop settings / channels;
   candidatesJson holds safe display metadata exclusively.
   ================================================================ */

export const OAUTH_STATE_TTL_SECONDS = 10 * 60;
const UPSTREAM_TIMEOUT_MS = 15_000;

export const META_TARGET_SCOPES: Record<Exclude<OAuthTarget, "tiktok">, string> =
  {
    meta_ads: "ads_read,ads_management,business_management",
    messenger: "pages_show_list,pages_messaging,pages_read_engagement",
    instagram: "pages_show_list,instagram_basic,instagram_manage_messages",
    whatsapp:
      "whatsapp_business_management,whatsapp_business_messaging,business_management",
  };

export const oauthCandidateSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  externalId: z.string().min(1),
  handle: z.string().optional(),
  pageId: z.string().optional(),
  wabaId: z.string().optional(),
  businessId: z.string().optional(),
});

export const oauthCandidatesSchema = z.array(oauthCandidateSchema);
export type OAuthCandidate = z.infer<typeof oauthCandidateSchema>;

const oauthStatePayloadSchema = z.strictObject({
  sessionId: z.string().uuid(),
  shopId: z.number().int().positive(),
  userId: z.number().int().positive(),
  provider: z.enum(["meta", "tiktok"]),
  target: z.enum(OAUTH_TARGETS),
  nonce: z.string().min(1),
  exp: z.number().int(),
});
export type OAuthStatePayload = z.infer<typeof oauthStatePayloadSchema>;

const metaTokenBundleSchema = z.strictObject({
  userToken: z.string().min(1),
  pageTokens: z.record(z.string(), z.string()),
  tokensByCandidate: z.record(z.string(), z.string()),
});
export type MetaTokenBundle = z.infer<typeof metaTokenBundleSchema>;

export type OAuthExchangeResult = {
  candidates: OAuthCandidate[];
  accessTokenEncrypted: string;
  refreshTokenEncrypted: string | null;
  tokenExpiresAt: Date | null;
};

export function providerForTarget(target: OAuthTarget): OAuthProvider {
  return target === "tiktok" ? "tiktok" : "meta";
}

export function createOAuthSessionId(): string {
  return randomUUID();
}

export function createOAuthNonce(): string {
  return randomBytes(24).toString("base64url");
}

export function hashOAuthState(state: string): string {
  return createHash("sha256").update(state, "utf8").digest("hex");
}

function signStateBody(body: string): string {
  return createHmac("sha256", JWT_SECRET).update(body).digest("base64url");
}

function timingSafeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

/** HMAC-signed state bound to a shop, user, provider, target and 10-min TTL. */
export function signOAuthState(input: {
  sessionId: string;
  shopId: number;
  userId: number;
  provider: OAuthProvider;
  target: OAuthTarget;
  nonce: string;
}): { state: string; stateHash: string; expiresAt: Date } {
  const exp = Math.floor(Date.now() / 1000) + OAUTH_STATE_TTL_SECONDS;
  const payload: OAuthStatePayload = { ...input, exp };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const state = `${body}.${signStateBody(body)}`;
  return {
    state,
    stateHash: hashOAuthState(state),
    expiresAt: new Date(exp * 1000),
  };
}

/** Verifies signature, stored state hash, payload shape and expiration. */
export function verifyOAuthState(
  state: string,
  expectedStateHash: string,
): OAuthStatePayload | null {
  const parts = state.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;

  if (!timingSafeStringEqual(signature, signStateBody(body))) return null;
  if (!timingSafeStringEqual(hashOAuthState(state), expectedStateHash)) {
    return null;
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const parsed = oauthStatePayloadSchema.safeParse(decoded);
  if (!parsed.success) return null;
  if (parsed.data.exp * 1000 <= Date.now()) return null;
  return parsed.data;
}

type AuthorizeUrlParams =
  | {
      config: PlatformOAuthRow;
      provider: "meta";
      target: Exclude<OAuthTarget, "tiktok">;
      state: string;
    }
  | {
      config: PlatformOAuthRow;
      provider: "tiktok";
      target: "tiktok";
      state: string;
    };

export function buildAuthorizeUrl(params: AuthorizeUrlParams): string {
  const baseUrl = resolveOAuthBaseUrl(params.config);
  const redirectUri = `${baseUrl}/api/shop/automation/oauth/${params.provider}/callback`;

  if (params.provider === "meta") {
    if (!params.config.metaAppId) {
      throw new Error("Meta OAuth App is not configured");
    }
    const url = new URL(
      `https://www.facebook.com/${params.config.metaGraphVersion}/dialog/oauth`,
    );
    url.searchParams.set("client_id", params.config.metaAppId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", params.state);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", META_TARGET_SCOPES[params.target]);
    return url.toString();
  }

  if (!params.config.tiktokClientKey) {
    throw new Error("TikTok OAuth App is not configured");
  }
  const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
  url.searchParams.set("client_key", params.config.tiktokClientKey);
  url.searchParams.set("scope", params.config.tiktokScopes);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", params.state);
  return url.toString();
}

export function isProviderConfigured(
  config: PlatformOAuthRow,
  provider: OAuthProvider,
): boolean {
  if (provider === "meta") {
    return (
      config.metaEnabled &&
      Boolean(config.metaAppId?.trim()) &&
      Boolean(config.metaAppSecretEncrypted)
    );
  }
  return (
    config.tiktokEnabled &&
    Boolean(config.tiktokClientKey?.trim()) &&
    Boolean(config.tiktokClientSecretEncrypted)
  );
}

function readMetaCredentials(config: PlatformOAuthRow): {
  appId: string;
  appSecret: string;
  version: string;
} {
  if (!isProviderConfigured(config, "meta") || !config.metaAppId || !config.metaAppSecretEncrypted) {
    throw new Error("Meta OAuth App is not configured");
  }
  return {
    appId: config.metaAppId,
    appSecret: decryptSecret(config.metaAppSecretEncrypted),
    version: config.metaGraphVersion,
  };
}

function readTikTokCredentials(config: PlatformOAuthRow): {
  clientKey: string;
  clientSecret: string;
  scopes: string;
} {
  if (
    !isProviderConfigured(config, "tiktok") ||
    !config.tiktokClientKey ||
    !config.tiktokClientSecretEncrypted
  ) {
    throw new Error("TikTok OAuth App is not configured");
  }
  return {
    clientKey: config.tiktokClientKey,
    clientSecret: decryptSecret(config.tiktokClientSecretEncrypted),
    scopes: config.tiktokScopes,
  };
}

async function fetchUpstreamJson(
  url: string,
  init: RequestInit = {},
): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Upstream OAuth request failed (HTTP ${response.status})`);
  }
  return response.json();
}

const metaTokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive().optional(),
});

const metaAccountsSchema = z.object({
  data: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().optional(),
        access_token: z.string().optional(),
        instagram_business_account: z
          .object({
            id: z.string().min(1),
            username: z.string().optional(),
          })
          .nullable()
          .optional(),
      }),
    )
    .default([]),
});

const metaAdAccountsSchema = z.object({
  data: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().optional(),
      }),
    )
    .default([]),
});

const metaBusinessesSchema = z.object({
  data: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().optional(),
        owned_whatsapp_business_accounts: z
          .object({
            data: z
              .array(
                z.object({
                  id: z.string().optional(),
                  name: z.string().optional(),
                  phone_numbers: z
                    .object({
                      data: z
                        .array(
                          z.object({
                            id: z.string().min(1),
                            display_phone_number: z.string().optional(),
                            phone_number: z.string().optional(),
                          }),
                        )
                        .default([]),
                    })
                    .nullable()
                    .optional(),
                }),
              )
              .default([]),
          })
          .nullable()
          .optional(),
      }),
    )
    .default([]),
});

function parseOrThrow<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new Error("Unexpected OAuth provider response");
  }
  return parsed.data;
}

/** Exchanges a Meta code for a long-lived token and safe account candidates. */
export async function exchangeMetaCodeForCandidates(params: {
  config: PlatformOAuthRow;
  target: Exclude<OAuthTarget, "tiktok">;
  code: string;
  redirectUri: string;
}): Promise<OAuthExchangeResult> {
  const { appId, appSecret, version } = readMetaCredentials(params.config);
  const graphBase = `https://graph.facebook.com/${version}`;

  const shortResponse = parseOrThrow(
    metaTokenSchema,
    await fetchUpstreamJson(`${graphBase}/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: params.redirectUri,
        code: params.code,
      }),
    }),
  );

  const longUrl = new URL(`${graphBase}/oauth/access_token`);
  longUrl.searchParams.set("grant_type", "fb_exchange_token");
  longUrl.searchParams.set("client_id", appId);
  longUrl.searchParams.set("client_secret", appSecret);
  longUrl.searchParams.set("fb_exchange_token", shortResponse.access_token);

  const longResponse = parseOrThrow(
    metaTokenSchema,
    await fetchUpstreamJson(longUrl.toString()),
  );
  const userToken = longResponse.access_token;

  const pageTokens: Record<string, string> = {};
  const tokensByCandidate: Record<string, string> = {};
  const candidates: OAuthCandidate[] = [];

  if (params.target === "meta_ads") {
    const accounts = parseOrThrow(
      metaAdAccountsSchema,
      await fetchUpstreamJson(
        `${graphBase}/me/adaccounts?fields=id,name&limit=100`,
        { headers: { Authorization: `Bearer ${userToken}` } },
      ),
    );
    for (const account of accounts.data) {
      candidates.push({
        id: account.id,
        name: account.name?.trim() || account.id,
        externalId: account.id,
      });
      tokensByCandidate[account.id] = userToken;
    }
  } else if (params.target === "messenger" || params.target === "instagram") {
    const fields =
      params.target === "instagram"
        ? "id,name,access_token,instagram_business_account"
        : "id,name,access_token";
    const accounts = parseOrThrow(
      metaAccountsSchema,
      await fetchUpstreamJson(
        `${graphBase}/me/accounts?fields=${fields}&limit=100`,
        { headers: { Authorization: `Bearer ${userToken}` } },
      ),
    );
    for (const account of accounts.data) {
      const pageToken = account.access_token ?? userToken;
      pageTokens[account.id] = pageToken;
      if (params.target === "messenger") {
        candidates.push({
          id: account.id,
          name: account.name?.trim() || account.id,
          externalId: account.id,
        });
        tokensByCandidate[account.id] = pageToken;
      } else if (account.instagram_business_account) {
        const ig = account.instagram_business_account;
        candidates.push({
          id: ig.id,
          name: ig.username?.trim() || account.name?.trim() || ig.id,
          externalId: ig.id,
          ...(ig.username ? { handle: `@${ig.username.replace(/^@/, "")}` } : {}),
          pageId: account.id,
        });
        tokensByCandidate[ig.id] = pageToken;
      }
    }
  } else {
    const businesses = parseOrThrow(
      metaBusinessesSchema,
      await fetchUpstreamJson(
        `${graphBase}/me/businesses?fields=id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number,phone_number}}&limit=100`,
        { headers: { Authorization: `Bearer ${userToken}` } },
      ),
    );
    for (const business of businesses.data) {
      for (const waba of business.owned_whatsapp_business_accounts?.data ?? []) {
        for (const phone of waba.phone_numbers?.data ?? []) {
          const name =
            phone.display_phone_number?.trim() ||
            waba.name?.trim() ||
            phone.phone_number?.trim() ||
            phone.id;
          candidates.push({
            id: phone.id,
            name,
            externalId: phone.id,
            ...(phone.phone_number ? { handle: phone.phone_number } : {}),
            ...(waba.id ? { wabaId: waba.id } : {}),
            ...(business.id ? { businessId: business.id } : {}),
          });
          tokensByCandidate[phone.id] = userToken;
        }
      }
    }
  }

  const bundle: MetaTokenBundle = {
    userToken,
    pageTokens,
    tokensByCandidate,
  };

  return {
    candidates,
    accessTokenEncrypted: encryptSecret(JSON.stringify(bundle)),
    refreshTokenEncrypted: null,
    tokenExpiresAt: longResponse.expires_in
      ? new Date(Date.now() + longResponse.expires_in * 1000)
      : null,
  };
}

const tiktokTokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().optional(),
  expires_in: z.number().positive().optional(),
  open_id: z.string().optional(),
});

const tiktokUserInfoSchema = z.object({
  data: z.object({
    user: z.object({
      open_id: z.string().min(1),
      display_name: z.string().optional(),
    }),
  }),
});

/** Exchanges a TikTok code for an access/refresh token and one candidate. */
export async function exchangeTikTokCodeForCandidates(params: {
  config: PlatformOAuthRow;
  code: string;
  redirectUri: string;
}): Promise<OAuthExchangeResult> {
  const { clientKey, clientSecret } = readTikTokCredentials(params.config);

  const tokenResponse = parseOrThrow(
    tiktokTokenSchema,
    await fetchUpstreamJson("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        code: params.code,
        grant_type: "authorization_code",
        redirect_uri: params.redirectUri,
      }),
    }),
  );

  const infoResponse = parseOrThrow(
    tiktokUserInfoSchema,
    await fetchUpstreamJson(
      "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name",
      { headers: { Authorization: `Bearer ${tokenResponse.access_token}` } },
    ),
  );

  const openId = infoResponse.data.user.open_id || tokenResponse.open_id || "";
  if (!openId) throw new Error("Unexpected OAuth provider response");

  const displayName = infoResponse.data.user.display_name?.trim() || openId;
  const candidates: OAuthCandidate[] = [
    {
      id: openId,
      name: displayName,
      externalId: openId,
      ...(displayName !== openId ? { handle: displayName } : {}),
    },
  ];

  return {
    candidates,
    accessTokenEncrypted: encryptSecret(tokenResponse.access_token),
    refreshTokenEncrypted: tokenResponse.refresh_token
      ? encryptSecret(tokenResponse.refresh_token)
      : null,
    tokenExpiresAt: tokenResponse.expires_in
      ? new Date(Date.now() + tokenResponse.expires_in * 1000)
      : null,
  };
}

/** Safe candidates reader — never interprets arbitrary JSON as token material. */
export function parseOAuthCandidates(raw: Prisma.JsonValue | null): OAuthCandidate[] {
  const parsed = oauthCandidatesSchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

/** Decrypts the Meta token bundle held on an OAuthSession. */
export function readMetaTokenBundle(
  encrypted: string | null,
): MetaTokenBundle | null {
  if (!encrypted) return null;
  try {
    const parsed = metaTokenBundleSchema.safeParse(
      JSON.parse(decryptSecret(encrypted)),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function loadPlatformOAuthConfig(): Promise<PlatformOAuthRow> {
  return ensurePlatformOAuthConfig();
}
