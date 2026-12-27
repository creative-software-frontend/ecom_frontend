import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { z } from "zod";
import { verifyAdminSessionToken } from "../lib/adminSession.js";
import {
  buildAuthorizeUrl,
  createOAuthNonce,
  createOAuthSessionId,
  exchangeMetaCodeForCandidates,
  exchangeTikTokCodeForCandidates,
  hashOAuthState,
  isProviderConfigured,
  loadPlatformOAuthConfig,
  parseOAuthCandidates,
  providerForTarget,
  readMetaTokenBundle,
  signOAuthState,
  verifyOAuthState,
  type OAuthCandidate,
  type OAuthExchangeResult,
} from "../lib/automationOAuth.js";
import { logAudit } from "../lib/auditLog.js";
import { decryptSecret, encryptSecret } from "../lib/crypto.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  completeOAuthSessionSchema,
  oauthCallbackQuerySchema,
  oauthSessionIdParamSchema,
  OAUTH_TARGETS,
  startOAuthSchema,
  type OAuthProvider,
  type OAuthTarget,
} from "../schemas/oauth.schema.js";
import { resolveOAuthBaseUrl } from "./adminSuperOAuthConfig.controller.js";

/* ================================================================
   Shop one-click OAuth endpoints — shopId ALWAYS comes from
   req.user.shopId. Secrets and upstream tokens stay server-side;
   redirects and JSON responses never contain credentials.
   ================================================================ */

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message: "Shop-scoped OAuth access required.",
    });
    return null;
  }
  return shopId;
}

function notFound(res: Response) {
  return res.status(404).json({ success: false, message: "OAuth session not found" });
}

function conflict(res: Response, message: string) {
  return res.status(409).json({ success: false, message });
}

function internalError(res: Response) {
  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
}

function oauthRedirectUrl(
  baseUrl: string,
  target: OAuthTarget,
  sessionId?: string,
  error?: string,
): string {
  const page =
    target === "meta_ads" ? "meta-ads?tab=settings" : "inbox?tab=channels";
  let url = `${baseUrl}/shop/automation/${page}`;
  if (sessionId) url += `&oauthSession=${encodeURIComponent(sessionId)}`;
  if (error) url += `&oauthError=${encodeURIComponent(error.slice(0, 160))}`;
  return url;
}

function safeTarget(value: string): OAuthTarget | null {
  const parsed = z.enum(OAUTH_TARGETS).safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** GET /api/shop/automation/oauth/providers */
export async function getOAuthProviders(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const config = await loadPlatformOAuthConfig();
    const metaConfigured = isProviderConfigured(config, "meta");
    const tiktokConfigured = isProviderConfigured(config, "tiktok");

    return res.json({
      success: true,
      data: {
        meta: {
          configured: metaConfigured,
          ads: metaConfigured,
          messenger: metaConfigured,
          instagram: metaConfigured,
          whatsapp: metaConfigured,
        },
        tiktok: {
          configured: tiktokConfigured,
        },
      },
    });
  } catch (error) {
    console.error("Error loading OAuth providers:", error);
    return internalError(res);
  }
}

/** POST /api/shop/automation/oauth/start */
export async function startOAuth(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = startOAuthSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { target } = parsed.data;
  const provider = providerForTarget(target);

  try {
    const config = await loadPlatformOAuthConfig();
    if (!isProviderConfigured(config, provider)) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: {
          target:
            provider === "meta"
              ? "Meta OAuth App is not configured by platform administration."
              : "TikTok OAuth App is not configured by platform administration.",
        },
      });
    }

    const user = req.user;
    if (!user) return internalError(res);
    const sessionId = createOAuthSessionId();
    const { state, stateHash, expiresAt } = signOAuthState({
      sessionId,
      shopId,
      userId: user.id,
      provider,
      target,
      nonce: createOAuthNonce(),
    });

    await prisma.oAuthSession.create({
      data: {
        id: sessionId,
        shopId,
        userId: user.id,
        provider,
        target,
        stateHash,
        status: "pending_callback",
        expiresAt,
      },
    });

    const authorizeUrl =
      target === "tiktok"
        ? buildAuthorizeUrl({
            config,
            provider: "tiktok",
            target: "tiktok",
            state,
          })
        : buildAuthorizeUrl({ config, provider: "meta", target, state });

    return res.json({ success: true, data: { authorizeUrl } });
  } catch (error) {
    console.error("Error starting OAuth:", error);
    return internalError(res);
  }
}

/** Shared handler for GET /meta/callback and GET /tiktok/callback */
export async function handleOAuthCallback(
  provider: OAuthProvider,
  req: Request,
  res: Response,
) {
  let baseUrl = "http://localhost:5173";
  let target: OAuthTarget = provider === "meta" ? "meta_ads" : "tiktok";
  const fail = (message: string) =>
    res.redirect(302, oauthRedirectUrl(baseUrl, target, undefined, message));

  try {
    baseUrl = resolveOAuthBaseUrl(await loadPlatformOAuthConfig());
    const query = oauthCallbackQuerySchema.safeParse(req.query);
    if (!query.success) return fail("Invalid OAuth callback request.");

    const cookies = req.cookies as Record<string, unknown> | undefined;
    const cookieToken = cookies?.["admin_token"];
    const auth =
      typeof cookieToken === "string"
        ? verifyAdminSessionToken(cookieToken)
        : null;
    if (!auth) return fail("Authentication required to complete OAuth.");

    const authUser = await prisma.user.findUnique({
      where: { id: auth.id },
      select: { id: true, shopId: true, status: true },
    });
    if (!authUser || authUser.status !== "active" || !authUser.shopId) {
      return fail("Authentication required to complete OAuth.");
    }

    const state = query.data.state;
    const session = await prisma.oAuthSession.findUnique({
      where: { stateHash: hashOAuthState(state) },
    });
    const payload = session
      ? verifyOAuthState(state, session.stateHash)
      : null;

    // State signature, stored hash, 10-min TTL, and login-binding all checked.
    if (
      !session ||
      !payload ||
      session.id !== payload.sessionId ||
      session.shopId !== authUser.shopId ||
      session.userId !== authUser.id ||
      session.provider !== provider ||
      session.target !== payload.target
    ) {
      return fail("Invalid or expired OAuth state.");
    }

    const sessionTarget = safeTarget(session.target);
    if (!sessionTarget) return fail("Unsupported OAuth target.");
    target = sessionTarget;

    if (session.status !== "pending_callback") {
      return fail("This OAuth session has already been used.");
    }
    if (session.expiresAt <= new Date()) {
      return fail("Invalid or expired OAuth state.");
    }

    if (query.data.error || !query.data.code) {
      await prisma.oAuthSession.updateMany({
        where: { id: session.id, status: "pending_callback" },
        data: { status: "failed" },
      });
      return fail("Provider authorization was denied.");
    }

    // Single-use claim prevents replay of the same callback state.
    const claimed = await prisma.oAuthSession.updateMany({
      where: { id: session.id, status: "pending_callback" },
      data: { status: "failed" },
    });
    if (claimed.count !== 1) {
      return fail("This OAuth session has already been used.");
    }

    const config = await loadPlatformOAuthConfig();
    if (!isProviderConfigured(config, provider)) {
      return fail("OAuth App is no longer configured.");
    }

    const redirectUri = `${baseUrl}/api/shop/automation/oauth/${provider}/callback`;
    let result: OAuthExchangeResult;
    if (provider === "meta" && target !== "tiktok") {
      result = await exchangeMetaCodeForCandidates({
        config,
        target,
        code: query.data.code,
        redirectUri,
      });
    } else if (provider === "tiktok" && target === "tiktok") {
      result = await exchangeTikTokCodeForCandidates({
        config,
        code: query.data.code,
        redirectUri,
      });
    } else {
      return fail("Unsupported OAuth target.");
    }

    if (result.candidates.length === 0) {
      return fail("No connected accounts were found for this login.");
    }

    await prisma.oAuthSession.update({
      where: { id: session.id },
      data: {
        status: "pending_selection",
        accessTokenEncrypted: result.accessTokenEncrypted,
        refreshTokenEncrypted: result.refreshTokenEncrypted,
        tokenExpiresAt: result.tokenExpiresAt,
        candidatesJson: result.candidates as Prisma.InputJsonValue,
      },
    });

    return res.redirect(302, oauthRedirectUrl(baseUrl, target, session.id));
  } catch (error) {
    console.error("Error handling OAuth callback:", error);
    return fail("Could not complete the OAuth connection.");
  }
}

export async function handleMetaOAuthCallback(req: Request, res: Response) {
  return handleOAuthCallback("meta", req, res);
}

export async function handleTikTokOAuthCallback(req: Request, res: Response) {
  return handleOAuthCallback("tiktok", req, res);
}

/** GET /api/shop/automation/oauth/sessions/:id */
export async function getOAuthSession(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const params = oauthSessionIdParamSchema.safeParse(req.params);
  if (!params.success) return sendValidationError(res, params.error);

  try {
    const session = await prisma.oAuthSession.findFirst({
      where: { id: params.data.id, shopId },
    });
    if (!session || session.expiresAt <= new Date()) return notFound(res);

    return res.json({
      success: true,
      data: {
        id: session.id,
        provider: session.provider,
        target: session.target,
        status: session.status,
        candidates: parseOAuthCandidates(session.candidatesJson),
      },
    });
  } catch (error) {
    console.error("Error loading OAuth session:", error);
    return internalError(res);
  }
}

/** POST /api/shop/automation/oauth/sessions/:id/complete */
export async function completeOAuthSession(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const params = oauthSessionIdParamSchema.safeParse(req.params);
  if (!params.success) return sendValidationError(res, params.error);

  const body = completeOAuthSessionSchema.safeParse(req.body);
  if (!body.success) return sendValidationError(res, body.error);

  try {
    const session = await prisma.oAuthSession.findFirst({
      where: { id: params.data.id, shopId },
    });
    if (!session || session.expiresAt <= new Date()) return notFound(res);
    if (session.status !== "pending_selection") {
      return conflict(res, "This OAuth session is not awaiting selection.");
    }

    const target = safeTarget(session.target);
    if (!target) return conflict(res, "Unsupported OAuth target.");

    const candidates = parseOAuthCandidates(session.candidatesJson);
    const chosen: OAuthCandidate | undefined = body.data.candidateId
      ? candidates.find((candidate) => candidate.id === body.data.candidateId)
      : candidates.length === 1
        ? candidates[0]
        : undefined;
    if (!chosen) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { candidateId: "Select a valid connected account." },
      });
    }

    let plainToken: string | null = null;
    if (session.provider === "meta") {
      const bundle = readMetaTokenBundle(session.accessTokenEncrypted);
      plainToken = bundle?.tokensByCandidate[chosen.id] ?? bundle?.userToken ?? null;
    } else if (session.accessTokenEncrypted) {
      plainToken = decryptSecret(session.accessTokenEncrypted);
    }
    if (!plainToken) {
      return conflict(res, "OAuth session token is unavailable.");
    }

    // Atomic single-use claim; replay returns 409.
    const claimed = await prisma.oAuthSession.updateMany({
      where: { id: session.id, shopId, status: "pending_selection" },
      data: { status: "completed" },
    });
    if (claimed.count !== 1) {
      return conflict(res, "This OAuth session has already been completed.");
    }

    const encryptedToken = encryptSecret(plainToken);

    if (target === "meta_ads") {
      const accountName = chosen.name.slice(0, 150);
      const adAccountId = chosen.externalId.slice(0, 80);

      const settings = await prisma.$transaction(async (tx) => {
        const saved = await tx.metaAdsSettings.upsert({
          where: { shopId },
          create: {
            shopId,
            connected: true,
            accountName,
            adAccountId,
            accessTokenEncrypted: encryptedToken,
            tokenExpiresAt: session.tokenExpiresAt,
            connectionMode: "oauth",
          },
          update: {
            connected: true,
            accountName,
            adAccountId,
            accessTokenEncrypted: encryptedToken,
            tokenExpiresAt: session.tokenExpiresAt,
            connectionMode: "oauth",
          },
        });
        await tx.metaAdsAccountLimits.upsert({
          where: { shopId },
          create: { shopId, accountName, adAccountId },
          update: { accountName, adAccountId },
        });
        return saved;
      });

      void logAudit({
        req,
        action: "meta_ads.oauth_connect",
        entityType: "meta_ads_settings",
        entityId: settings.id,
        targetShopId: shopId,
        metadata: {
          provider: session.provider,
          target,
          adAccountId,
        },
      });

      return res.json({
        success: true,
        data: {
          id: session.id,
          provider: session.provider,
          target,
          status: "completed",
          candidate: {
            id: chosen.id,
            name: chosen.name,
            externalId: chosen.externalId,
          },
        },
      });
    }

    const metadata: Record<string, string> = {};
    if (chosen.handle) metadata.handle = chosen.handle;
    if (chosen.pageId) metadata.pageId = chosen.pageId;
    if (chosen.wabaId) metadata.wabaId = chosen.wabaId;
    if (chosen.businessId) metadata.businessId = chosen.businessId;

    const channelData = {
      name: chosen.name.slice(0, 120),
      handle: (chosen.handle ?? chosen.name).slice(0, 150),
      externalId: chosen.externalId.slice(0, 150),
      status: "connected",
      accessTokenEncrypted: encryptedToken,
      refreshTokenEncrypted: session.refreshTokenEncrypted,
      tokenExpiresAt: session.tokenExpiresAt,
      connectionMode: "oauth",
      metadataJson: metadata as Prisma.InputJsonValue,
    };

    const existing = await prisma.inboxChannel.findFirst({
      where: { shopId, type: target, externalId: chosen.externalId.slice(0, 150) },
      select: { id: true },
    });
    const channel = existing
      ? await prisma.inboxChannel.update({
          where: { id: existing.id },
          data: channelData,
        })
      : await prisma.inboxChannel.create({
          data: { shopId, type: target, ...channelData },
        });

    void logAudit({
      req,
      action: "inbox.oauth_connect",
      entityType: "inbox_channel",
      entityId: channel.id,
      targetShopId: shopId,
      metadata: {
        provider: session.provider,
        target,
        externalId: chosen.externalId,
      },
    });

    return res.json({
      success: true,
      data: {
        id: session.id,
        provider: session.provider,
        target,
        status: "completed",
        candidate: {
          id: chosen.id,
          name: chosen.name,
          externalId: chosen.externalId,
        },
      },
    });
  } catch (error) {
    console.error("Error completing OAuth session:", error);
    return internalError(res);
  }
}
