import type { Request, Response } from "express";
import { sendValidationError } from "../lib/validation.js";
import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { JWT_SECRET } from "../config/env.js";
import {
  adminCookieOptions,
  generateRefreshFamilyId,
  generateRefreshToken,
  getBearerToken,
  hashRefreshToken,
  issueAdminSessionCookie,
  MOBILE_REFRESH_TTL_MS,
  MOBILE_SESSION_TTL_SECONDS,
  signAdminSessionToken,
  verifyAdminSessionToken,
} from "../lib/adminSession.js";
import { prisma } from "../lib/prisma.js";
import { logAudit } from "../lib/auditLog.js";
import { generateShopSlug, isShopSlugUniqueConflict } from "../lib/shopSlug.js";
import { createDefaultLandingPageInTx } from "../lib/defaultLandingPage.js";
import { seedDefaultShopCatalogInTx } from "../lib/defaultShopCatalog.js";
import { sendTestSms } from "../lib/smsGatewayTester.js";

const DUMMY_PASSWORD_HASH =
  "$2b$12$ovTjS60rfPUAij6cC069qeltkyg7GtK7Ety/1nzknk1bx8YRFuxdK";

const MOBILE_VERIFICATION_EXPIRY_MS = 10 * 60 * 1000;
const MOBILE_VERIFICATION_MAX_ATTEMPTS = 5;
const BD_MOBILE_PATTERN = /^01[3-9]\d{8}$/;

/** Login OTPs use a shorter lifetime and a 60-second per-mobile resend lock. */
const LOGIN_OTP_EXPIRY_MS = 5 * 60 * 1000;
const LOGIN_OTP_COOLDOWN_MS = 60 * 1000;
const LOGIN_OTP_HASH_DOMAIN = "login-otp";

type PlatformSmsConfigRow = {
  enabled: boolean;
  endpointUrl: string | null;
  apiKey: string | null;
  secretKey: string | null;
  senderId: string | null;
  authHeader: string;
  requestConfig: unknown;
  registerOtpEnabled: boolean;
  loginOtpEnabled: boolean;
};

type EffectivePlatformOtpPolicy = {
  gatewayReady: boolean;
  registerOtpEnabled: boolean;
  loginOtpEnabled: boolean;
  config: PlatformSmsConfigRow | null;
};

async function getEffectivePlatformOtpPolicy(): Promise<EffectivePlatformOtpPolicy> {
  const row = await prisma.platformSmsConfig.findUnique({
    where: { id: 1 },
    select: {
      enabled: true,
      endpointUrl: true,
      apiKey: true,
      secretKey: true,
      senderId: true,
      authHeader: true,
      requestConfig: true,
      registerOtpEnabled: true,
      loginOtpEnabled: true,
    },
  });

  const gatewayReady = Boolean(
    row?.enabled && row.endpointUrl?.trim() && row.apiKey,
  );

  return {
    gatewayReady,
    registerOtpEnabled: Boolean(gatewayReady && row?.registerOtpEnabled),
    loginOtpEnabled: Boolean(gatewayReady && row?.loginOtpEnabled),
    config: row,
  };
}

const registrationMobileSchema = z.object({
  mobile: z
    .string()
    .trim()
    .regex(BD_MOBILE_PATTERN, "Enter a valid BD mobile number"),
});

const requestMobileVerificationSchema = registrationMobileSchema.extend({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address")),
});

const verifyMobileSchema = registrationMobileSchema.extend({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1),
  clientType: z
    .preprocess(
      (value) =>
        typeof value === "string" ? value.trim().toLowerCase() : value,
      z.enum(["web", "mobile"]).optional(),
    ),
  deviceName: z.string().trim().max(120).optional(),
});

/** Same mobile/code shape as registration, plus mobile session fields. */
const verifyLoginOtpSchema = registrationMobileSchema.extend({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
  clientType: loginSchema.shape.clientType,
  deviceName: loginSchema.shape.deviceName,
});

const registrationSchema = z.object({
  shopName: z.string().trim().min(1, "Shop name is required").max(150),
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address")),
  mobile: z
    .string()
    .trim()
    .regex(BD_MOBILE_PATTERN, "Enter a valid mobile number"),
  address: z.string().trim().max(500).optional(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  verificationToken: z.string().min(32).max(128).optional(),
});

function hashVerificationValue(purpose: string, value: string): string {
  return createHmac("sha256", JWT_SECRET)
    .update(`${purpose}:${value}`)
    .digest("hex");
}

function hashesMatch(expectedHash: string, actualHash: string): boolean {
  return (
    /^[a-f0-9]{64}$/i.test(expectedHash) &&
    timingSafeEqual(
      Buffer.from(expectedHash, "hex"),
      Buffer.from(actualHash, "hex"),
    )
  );
}

class InvalidMobileVerificationError extends Error {}

type UserWithRelations = NonNullable<
  Awaited<ReturnType<typeof prisma.user.findUnique>>
> & {
  role: { id: number; name: string; displayName: string; permissions: unknown };
  shop: {
    id: number;
    name: string;
    slug: string;
    status: string;
    accountBalance: Prisma.Decimal;
    smsBalance: Prisma.Decimal;
    orderFee: Prisma.Decimal;
  } | null;
};

function toAuthResponse(user: UserWithRelations) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role.name,
    roleDisplayName: user.role.displayName,
    permissions:
      (user.role.permissions as Record<string, string[]> | null) ?? {},
    shopId: user.shopId,
    shop: user.shop
      ? {
          id: user.shop.id,
          name: user.shop.name,
          slug: user.shop.slug,
          status: user.shop.status,
          accountBalance: Number(user.shop.accountBalance ?? 0),
          smsBalance: Number(user.shop.smsBalance ?? 0),
          orderFee: Number(user.shop.orderFee ?? 2),
        }
      : null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function isMobileLogin(
  req: Request,
  clientType: "web" | "mobile" | undefined,
): boolean {
  const header = req.headers["x-client-type"];
  const headerValues = Array.isArray(header) ? header : [header];
  const headerRequestsMobile = headerValues.some(
    (value) =>
      typeof value === "string" && value.trim().toLowerCase() === "mobile",
  );
  return clientType === "mobile" || headerRequestsMobile;
}

/**
 * Single source of truth for login session issuance. Web gets the sliding
 * httpOnly cookie; mobile gets a Bearer token plus a refresh token. Password
 * and OTP logins MUST use this helper so both channels behave identically.
 */
async function issueAdminSessionResponse(
  req: Request,
  res: Response,
  user: UserWithRelations,
  options: {
    clientType?: "web" | "mobile";
    deviceName?: string;
    loginMethod: "password" | "otp";
  },
) {
  const { clientType, deviceName, loginMethod } = options;
  const mobileLogin = isMobileLogin(req, clientType);
  const token = mobileLogin ? signAdminSessionToken(user.id) : null;
  let refreshToken: string | null = null;

  if (mobileLogin) {
    const now = new Date();
    refreshToken = generateRefreshToken();
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashRefreshToken(refreshToken),
        familyId: generateRefreshFamilyId(),
        deviceName: deviceName ?? null,
        expiresAt: new Date(now.getTime() + MOBILE_REFRESH_TTL_MS),
      },
    });
  } else {
    // Web sessions keep the existing 30-minute sliding httpOnly cookie.
    issueAdminSessionCookie(res, user.id);
  }

  // Fire-and-forget lastLoginAt update
  prisma.user
    .update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    })
    .catch((err: unknown) =>
      console.error("Failed to update lastLoginAt:", err),
    );

  // Fire-and-forget login audit — userId passed explicitly since req.user
  // isn't populated yet (login runs before requireAuth)
  void logAudit({
    req,
    userId: user.id,
    action: "login",
    metadata: { email: user.email, role: user.role.name, method: loginMethod },
    targetShopId: user.shopId,
  });

  return res.status(200).json({
    success: true,
    data: toAuthResponse(user),
    ...(token !== null ? { token } : {}),
    ...(refreshToken !== null
      ? {
          refreshToken,
          expiresIn: MOBILE_SESSION_TTL_SECONDS,
        }
      : {}),
  });
}

async function authenticateWithPassword(
  req: Request,
  res: Response,
  scope: "shop" | "platform",
) {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    return res
      .status(401)
      .json({ success: false, message: "Invalid email or password" });
  }

  const { email, password, clientType, deviceName } = parsed.data;

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      include: { role: true, shop: true },
    });

    const passwordMatches = await bcrypt.compare(
      password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!user || !passwordMatches) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });
    }

    if (
      scope === "shop" &&
      (user.shopId === null || user.role.name === "super_admin")
    ) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });
    }

    if (
      scope === "platform" &&
      (user.shopId !== null || user.role.name !== "super_admin")
    ) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });
    }

    if (user.status !== "active") {
      return res
        .status(403)
        .json({ success: false, message: "Your account is inactive." });
    }

    if (scope === "shop" && user.shop?.status !== "active") {
      return res
        .status(403)
        .json({ success: false, message: "This shop is inactive." });
    }

    return await issueAdminSessionResponse(
      req,
      res,
      user as UserWithRelations,
      { clientType, deviceName, loginMethod: "password" },
    );
  } catch (error) {
    console.error("Error during login:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function login(req: Request, res: Response) {
  return authenticateWithPassword(req, res, "shop");
}

export async function adminLogin(req: Request, res: Response) {
  return authenticateWithPassword(req, res, "platform");
}

const refreshSchema = z.object({
  refreshToken: z.string().trim().min(20).max(256),
});

export async function refresh(req: Request, res: Response) {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    // Never leak format details for an invalid refresh token.
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired refresh token" });
  }

  const tokenHash = hashRefreshToken(parsed.data.refreshToken);
  const now = new Date();

  try {
    const result = await prisma.$transaction(async (tx) => {
      const row = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: { include: { role: true, shop: true } } },
      });

      if (!row) {
        return {
          ok: false as const,
          status: 401 as const,
          message: "Invalid or expired refresh token",
        };
      }

      // Reuse of a revoked token compromises the whole family. Return a
      // sentinel (do NOT throw) so the revocation commits with the transaction.
      if (row.revokedAt !== null) {
        await tx.refreshToken.updateMany({
          where: { familyId: row.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return {
          ok: false as const,
          status: 401 as const,
          message: "Invalid or expired refresh token",
        };
      }

      if (row.expiresAt <= now) {
        await tx.refreshToken.updateMany({
          where: { id: row.id, revokedAt: null },
          data: { revokedAt: now },
        });
        return {
          ok: false as const,
          status: 401 as const,
          message: "Invalid or expired refresh token",
        };
      }

      const user = row.user;
      if (
        user.status !== "active" ||
        (user.shopId !== null && user.shop?.status !== "active")
      ) {
        await tx.refreshToken.updateMany({
          where: { familyId: row.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return {
          ok: false as const,
          status: 403 as const,
          message: "Your account or shop is inactive.",
        };
      }

      // Atomic compare-and-set: only one concurrent rotation can win.
      const claimed = await tx.refreshToken.updateMany({
        where: { id: row.id, revokedAt: null },
        data: { revokedAt: now, lastUsedAt: now },
      });
      if (claimed.count !== 1) {
        return {
          ok: false as const,
          status: 401 as const,
          message: "Invalid or expired refresh token",
        };
      }

      const newRefreshToken = generateRefreshToken();
      await tx.refreshToken.create({
        data: {
          userId: row.userId,
          tokenHash: hashRefreshToken(newRefreshToken),
          familyId: row.familyId,
          deviceName: row.deviceName,
          expiresAt: new Date(now.getTime() + MOBILE_REFRESH_TTL_MS),
        },
      });

      return {
        ok: true as const,
        token: signAdminSessionToken(row.userId),
        refreshToken: newRefreshToken,
        user: user as UserWithRelations,
      };
    });

    if (!result.ok) {
      return res
        .status(result.status)
        .json({ success: false, message: result.message });
    }

    return res.status(200).json({
      success: true,
      data: toAuthResponse(result.user),
      token: result.token,
      refreshToken: result.refreshToken,
      expiresIn: MOBILE_SESSION_TTL_SECONDS,
    });
  } catch (error) {
    console.error("Error during refresh:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function getOtpPolicy(_req: Request, res: Response) {
  try {
    const policy = await getEffectivePlatformOtpPolicy();
    return res.status(200).json({
      success: true,
      data: {
        registerOtpEnabled: policy.registerOtpEnabled,
        loginOtpEnabled: policy.loginOtpEnabled,
      },
    });
  } catch (error) {
    console.error("Error loading OTP policy:", error);
    return res.status(200).json({
      success: true,
      data: { registerOtpEnabled: false, loginOtpEnabled: false },
    });
  }
}

/** One response for every request outcome — no account enumeration, no code. */
function loginOtpAcceptedResponse(res: Response) {
  return res.status(200).json({
    success: true,
    data: {
      expiresInSeconds: LOGIN_OTP_EXPIRY_MS / 1000,
      message:
        "If an active shop account uses this mobile number, a login code has been sent.",
    },
  });
}

function loginOtpDisabledResponse(res: Response) {
  return res.status(409).json({
    success: false,
    message: "Mobile OTP login is not currently enabled.",
  });
}

async function invalidateLoginOtpChallenge(challengeId: number): Promise<void> {
  try {
    await prisma.mobileVerification.updateMany({
      where: {
        id: challengeId,
        purpose: "login",
        consumedAt: null,
        verifiedAt: null,
      },
      data: { consumedAt: new Date() },
    });
  } catch (error) {
    console.error("Error invalidating undelivered login OTP challenge:", error);
  }
}

export async function requestLoginOtp(req: Request, res: Response) {
  const parsed = registrationMobileSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error, {
      firstPathSegmentOnly: true,
    });
  }
  const { mobile } = parsed.data;

  let policy: EffectivePlatformOtpPolicy;
  try {
    policy = await getEffectivePlatformOtpPolicy();
  } catch (error) {
    console.error("Error loading OTP policy for login verification:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to send a login code" });
  }
  if (!policy.loginOtpEnabled || !policy.config) {
    return loginOtpDisabledResponse(res);
  }

  try {
    // Super Admin (shopId === null) and inactive accounts/shops are treated
    // exactly like unknown numbers: no challenge, no SMS, identical 200 body.
    const user = await prisma.user.findUnique({
      where: { mobile },
      include: { role: true, shop: true },
    });
    if (
      !user ||
      user.shopId === null ||
      user.status !== "active" ||
      user.shop?.status !== "active"
    ) {
      return loginOtpAcceptedResponse(res);
    }

    const now = new Date();
    const recentChallenge = await prisma.mobileVerification.findFirst({
      where: { mobile, purpose: "login" },
      orderBy: { createdAt: "desc" },
    });
    if (
      recentChallenge &&
      now.getTime() - recentChallenge.createdAt.getTime() < LOGIN_OTP_COOLDOWN_MS
    ) {
      return loginOtpAcceptedResponse(res);
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    let challengeId: number;
    try {
      challengeId = await prisma.$transaction(async (transaction) => {
        await transaction.mobileVerification.deleteMany({
          where: { expiresAt: { lt: now } },
        });
        await transaction.mobileVerification.updateMany({
          where: { mobile, purpose: "login", consumedAt: null },
          data: { consumedAt: now },
        });
        const challenge = await transaction.mobileVerification.create({
          data: {
            mobile,
            purpose: "login",
            codeHash: hashVerificationValue(LOGIN_OTP_HASH_DOMAIN, code),
            expiresAt: new Date(now.getTime() + LOGIN_OTP_EXPIRY_MS),
          },
          select: { id: true },
        });
        return challenge.id;
      });
    } catch (error) {
      console.error("Error creating shop login mobile verification:", error);
      return res
        .status(500)
        .json({ success: false, message: "Unable to send a login code" });
    }

    try {
      const result = await sendTestSms(
        {
          endpointUrl: policy.config.endpointUrl,
          apiKey: policy.config.apiKey,
          secretKey: policy.config.secretKey,
          senderId: policy.config.senderId,
          authHeader: policy.config.authHeader,
          requestConfig: policy.config.requestConfig,
        },
        mobile,
        `Your DZKOM login verification code is ${code}. It expires in 5 minutes. Do not share this code.`,
      );

      if (!result.ok) {
        console.error("Login OTP SMS delivery failed", {
          mobile,
          status: result.status,
          errorCode: result.errorCode,
          httpStatus: result.httpStatus,
        });
        await invalidateLoginOtpChallenge(challengeId);
        return res.status(502).json({
          success: false,
          message:
            "Unable to send login code via SMS. Please try again shortly.",
        });
      }
    } catch (error) {
      console.error("Login OTP SMS dispatch error", {
        mobile,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      await invalidateLoginOtpChallenge(challengeId);
      return res.status(502).json({
        success: false,
        message: "Unable to send login code via SMS. Please try again shortly.",
      });
    }

    return loginOtpAcceptedResponse(res);
  } catch (error) {
    console.error("Error during login OTP request:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to send a login code" });
  }
}

export async function verifyLoginOtp(req: Request, res: Response) {
  const parsed = verifyLoginOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error, {
      firstPathSegmentOnly: true,
    });
  }

  const { mobile, code, clientType, deviceName } = parsed.data;

  let policy: EffectivePlatformOtpPolicy;
  try {
    policy = await getEffectivePlatformOtpPolicy();
  } catch (error) {
    console.error("Error loading OTP policy for login verification:", error);
    return res.status(500).json({ success: false, message: "Unable to verify login code" });
  }
  if (!policy.loginOtpEnabled) {
    return loginOtpDisabledResponse(res);
  }

  const now = new Date();
  try {
    const challenge = await prisma.mobileVerification.findFirst({
      where: {
        mobile,
        purpose: "login",
        verifiedAt: null,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!challenge) {
      return res.status(422).json({
        success: false,
        message: "The verification code is invalid or expired",
      });
    }

    if (challenge.attempts >= MOBILE_VERIFICATION_MAX_ATTEMPTS) {
      return res.status(422).json({
        success: false,
        message: "Too many incorrect codes. Request a new verification code.",
      });
    }

    const submittedHash = hashVerificationValue(LOGIN_OTP_HASH_DOMAIN, code);
    if (!hashesMatch(challenge.codeHash, submittedHash)) {
      await prisma.mobileVerification.updateMany({
        where: {
          id: challenge.id,
          purpose: "login",
          attempts: { lt: MOBILE_VERIFICATION_MAX_ATTEMPTS },
          verifiedAt: null,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { attempts: { increment: 1 } },
      });
      return res.status(422).json({
        success: false,
        message: "The verification code is incorrect",
        errors: { code: "The verification code is incorrect" },
      });
    }

    // Atomic claim: exactly one concurrent request may consume this challenge.
    const claimed = await prisma.mobileVerification.updateMany({
      where: {
        id: challenge.id,
        purpose: "login",
        attempts: { lt: MOBILE_VERIFICATION_MAX_ATTEMPTS },
        verifiedAt: null,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { verifiedAt: now, consumedAt: now },
    });
    if (claimed.count !== 1) {
      return res.status(422).json({
        success: false,
        message: "The verification code is invalid or expired",
      });
    }

    // Re-check account state after claiming — it may have changed since send.
    const user = await prisma.user.findUnique({
      where: { mobile },
      include: { role: true, shop: true },
    });
    if (!user || user.shopId === null) {
      return res.status(401).json({
        success: false,
        message: "Invalid mobile number or verification code",
      });
    }
    if (user.status !== "active") {
      return res
        .status(403)
        .json({ success: false, message: "Your account is inactive." });
    }
    if (user.shop?.status !== "active") {
      return res
        .status(403)
        .json({ success: false, message: "This shop is inactive." });
    }

    return await issueAdminSessionResponse(
      req,
      res,
      user as UserWithRelations,
      { clientType, deviceName, loginMethod: "otp" },
    );
  } catch (error) {
    console.error("Error verifying login mobile:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to verify login code" });
  }
}

export async function requestRegistrationMobileVerification(
  req: Request,
  res: Response,
) {
  const parsed = requestMobileVerificationSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error, {
      firstPathSegmentOnly: true,
    });
  }

  const { email, mobile } = parsed.data;
  try {
    const [existingEmail, existingMobile] = await Promise.all([
      prisma.user.findUnique({
        where: { email },
        select: { id: true },
      }),
      prisma.user.findUnique({
        where: { mobile },
        select: { id: true },
      }),
    ]);

    const errors: Record<string, string> = {};
    if (existingEmail) errors.email = "This email is already registered";
    if (existingMobile) {
      errors.mobile = "This mobile number is already registered";
    }
    if (Object.keys(errors).length > 0) {
      return res.status(409).json({
        success: false,
        message: "An account already uses this email or mobile number",
        errors,
      });
    }
  } catch (error) {
    console.error("Error checking shop registration uniqueness:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to check registration details",
    });
  }

  let policy: EffectivePlatformOtpPolicy;
  try {
    policy = await getEffectivePlatformOtpPolicy();
  } catch (error) {
    console.error("Error loading OTP policy for registration verification:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to send a verification code" });
  }

  if (!policy.gatewayReady || !policy.registerOtpEnabled || !policy.config) {
    return res.status(409).json({
      success: false,
      message: "Mobile verification is not currently enabled.",
    });
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  const expiresInSeconds = Math.floor(MOBILE_VERIFICATION_EXPIRY_MS / 1000);

  let challengeId: number;
  try {
    challengeId = await prisma.$transaction(async (transaction) => {
      await transaction.mobileVerification.deleteMany({
        where: { expiresAt: { lt: now } },
      });
      await transaction.mobileVerification.updateMany({
        where: { mobile, purpose: "register", consumedAt: null },
        data: { consumedAt: now },
      });
      const challenge = await transaction.mobileVerification.create({
        data: {
          mobile,
          purpose: "register",
          codeHash: hashVerificationValue("mobile-otp", code),
          expiresAt: new Date(now.getTime() + MOBILE_VERIFICATION_EXPIRY_MS),
        },
        select: { id: true },
      });
      return challenge.id;
    });
  } catch (error) {
    console.error(
      "Error creating shop registration mobile verification:",
      error,
    );
    return res
      .status(500)
      .json({ success: false, message: "Unable to send a verification code" });
  }

  try {
    const result = await sendTestSms(
      {
        endpointUrl: policy.config.endpointUrl,
        apiKey: policy.config.apiKey,
        secretKey: policy.config.secretKey,
        senderId: policy.config.senderId,
        authHeader: policy.config.authHeader,
        requestConfig: policy.config.requestConfig,
      },
      mobile,
      `Your DZKOM registration verification code is ${code}. It expires in ${expiresInSeconds / 60} minutes. Do not share this code.`,
    );

    if (!result.ok) {
      console.error("Registration OTP SMS delivery failed", {
        mobile,
        status: result.status,
        errorCode: result.errorCode,
        httpStatus: result.httpStatus,
      });
      try {
        await prisma.mobileVerification.updateMany({
          where: {
            id: challengeId,
            purpose: "register",
            consumedAt: null,
            verifiedAt: null,
          },
          data: { consumedAt: new Date() },
        });
      } catch (invalidateError) {
        console.error(
          "Error invalidating undelivered registration OTP challenge:",
          invalidateError,
        );
      }
      return res.status(502).json({
        success: false,
        message:
          "Unable to send verification code via SMS. Please try again shortly.",
      });
    }
  } catch (error) {
    console.error("Registration OTP SMS dispatch error", {
      mobile,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    try {
      await prisma.mobileVerification.updateMany({
        where: { id: challengeId, consumedAt: null, verifiedAt: null },
        data: { consumedAt: new Date() },
      });
    } catch (invalidateError) {
      console.error(
        "Error invalidating undelivered registration OTP challenge:",
        invalidateError,
      );
    }
    return res.status(502).json({
      success: false,
      message:
        "Unable to send verification code via SMS. Please try again shortly.",
    });
  }

  return res.status(201).json({
    success: true,
    data: {
      expiresInSeconds,
    },
  });
}

export async function verifyRegistrationMobile(req: Request, res: Response) {
  const parsed = verifyMobileSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error, {
      firstPathSegmentOnly: true,
    });
  }

  const { mobile, code } = parsed.data;
  const now = new Date();

  try {
    const challenge = await prisma.mobileVerification.findFirst({
      where: {
        mobile,
        purpose: "register",
        verifiedAt: null,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!challenge) {
      return res.status(422).json({
        success: false,
        message: "The verification code is invalid or expired",
      });
    }

    if (challenge.attempts >= MOBILE_VERIFICATION_MAX_ATTEMPTS) {
      return res.status(422).json({
        success: false,
        message: "Too many incorrect codes. Request a new verification code.",
      });
    }

    const submittedHash = hashVerificationValue("mobile-otp", code);
    if (!hashesMatch(challenge.codeHash, submittedHash)) {
      await prisma.mobileVerification.updateMany({
        where: {
          id: challenge.id,
          purpose: "register",
          attempts: { lt: MOBILE_VERIFICATION_MAX_ATTEMPTS },
          verifiedAt: null,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { attempts: { increment: 1 } },
      });
      return res.status(422).json({
        success: false,
        message: "The verification code is incorrect",
        errors: { code: "The verification code is incorrect" },
      });
    }

    const verificationToken = randomBytes(32).toString("base64url");
    const result = await prisma.mobileVerification.updateMany({
      where: {
        id: challenge.id,
        attempts: { lt: MOBILE_VERIFICATION_MAX_ATTEMPTS },
        verifiedAt: null,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        verifiedAt: now,
        verificationTokenHash: hashVerificationValue(
          "mobile-registration-token",
          verificationToken,
        ),
      },
    });

    if (result.count !== 1) {
      return res.status(422).json({
        success: false,
        message: "The verification code is invalid or expired",
      });
    }

    return res.status(200).json({
      success: true,
      data: { verificationToken },
    });
  } catch (error) {
    console.error("Error verifying shop registration mobile:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to verify the mobile number" });
  }
}

export async function register(req: Request, res: Response) {
  const parsed = registrationSchema.safeParse(req.body);

  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  const {
    shopName,
    name,
    email,
    mobile,
    address,
    password,
    verificationToken,
  } = parsed.data;

  try {
    let otpPolicy: EffectivePlatformOtpPolicy;
    try {
      otpPolicy = await getEffectivePlatformOtpPolicy();
    } catch (error) {
      console.error("Error loading OTP policy for registration:", error);
      return res
        .status(500)
        .json({ success: false, message: "Registration is currently unavailable" });
    }

    const existingAccount = await prisma.user.findFirst({
      where: { OR: [{ email }, { mobile }] },
      select: { email: true, mobile: true },
    });
    if (existingAccount) {
      const errors: Record<string, string> = {};
      if (existingAccount.email === email) {
        errors.email = "This email is already registered";
      }
      if (existingAccount.mobile === mobile) {
        errors.mobile = "This mobile number is already registered";
      }
      return res.status(409).json({
        success: false,
        message: "An account already uses this email or mobile number",
        errors,
      });
    }

    const role = await prisma.role.findUnique({
      where: { name: "shop_admin" },
    });

    if (!role || role.scope !== "shop") {
      console.error("Shop admin role is missing or has an invalid scope");
      return res.status(500).json({
        success: false,
        message: "Registration is currently unavailable",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const createRegistration = (slug: string) =>
      prisma.$transaction(async (transaction) => {
        let mobileVerifiedAt: Date | null = null;
        if (otpPolicy.registerOtpEnabled) {
          if (!verificationToken) {
            throw new InvalidMobileVerificationError();
          }
          const verificationAt = new Date();
          const verification = await transaction.mobileVerification.updateMany({
            where: {
              mobile,
              purpose: "register",
              verificationTokenHash: hashVerificationValue(
                "mobile-registration-token",
                verificationToken,
              ),
              verifiedAt: { not: null },
              consumedAt: null,
              expiresAt: { gt: verificationAt },
            },
            data: { consumedAt: verificationAt },
          });
          if (verification.count !== 1) {
            throw new InvalidMobileVerificationError();
          }
          mobileVerifiedAt = verificationAt;
        }

        const shop = await transaction.shop.create({
          data: {
            name: shopName,
            slug,
            mobile: mobile || null,
            address: address || null,
            status: "inactive",
          },
        });

        await createDefaultLandingPageInTx(transaction, shop.id, shop.name);
        await seedDefaultShopCatalogInTx(transaction, shop.id);

        return transaction.user.create({
          data: {
            email,
            name,
            mobile: mobile || null,
            passwordHash,
            roleId: role.id,
            shopId: shop.id,
            status: "inactive",
            mobileVerifiedAt,
            lastLoginAt: new Date(),
          },
          include: { role: true, shop: true },
        });
      });

    let slug: string | undefined;
    let user: Awaited<ReturnType<typeof createRegistration>> | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      slug = await generateShopSlug(shopName);
      try {
        user = await createRegistration(slug);
        break;
      } catch (error) {
        if (!isShopSlugUniqueConflict(error) || attempt === 2) throw error;
      }
    }

    if (!user || !slug) {
      throw new Error("Could not create shop with a unique URL");
    }

    // Keep this session cookie: the frontend calls startSession() immediately
    // after a successful registration and relies on /api/auth/me working.
    issueAdminSessionCookie(res, user.id);

    void logAudit({
      req,
      userId: user.id,
      action: "shop.create",
      entityType: "shop",
      entityId: user.shopId ?? undefined,
      metadata: { name: shopName, slug, selfRegistered: true },
      targetShopId: user.shopId,
    });

    return res.status(201).json({
      success: true,
      data: toAuthResponse(user),
    });
  } catch (error) {
    if (error instanceof InvalidMobileVerificationError) {
      return res.status(422).json({
        success: false,
        message: "Verify your mobile number before creating a shop",
        errors: { mobile: "Verify your mobile number before creating a shop" },
      });
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = error.meta?.target;
      const emailConflict =
        (Array.isArray(target) && target.includes("email")) ||
        (typeof target === "string" && target.includes("email"));
      const mobileConflict =
        (Array.isArray(target) && target.includes("mobile")) ||
        (typeof target === "string" && target.includes("mobile"));
      return res.status(409).json({
        success: false,
        message: emailConflict
          ? "This email is already registered"
          : mobileConflict
            ? "This mobile number is already registered"
            : "A shop with this name was just created. Please try again.",
        errors: emailConflict
          ? { email: "This email is already registered" }
          : mobileConflict
            ? { mobile: "This mobile number is already registered" }
            : { shopName: "Please retry shop registration." },
      });
    }
    console.error("Error during shop registration:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

const logoutSchema = z.object({
  refreshToken: z.string().trim().min(20).max(256).optional(),
});

export async function logout(req: Request, res: Response) {
  // Best-effort audit: decode the token manually so we can log the actor
  // even though this route is intentionally unauthenticated (a corrupt
  // or expired cookie should still be able to clear itself).
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const cookieToken = cookies?.["admin_token"];
  let actorId: number | undefined;
  let channel: "cookie" | "bearer" | "refresh" | undefined;

  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    const payload = verifyAdminSessionToken(cookieToken);
    if (payload !== null) {
      actorId = payload.id;
      channel = "cookie";
    }
  } else {
    const bearer = getBearerToken(req);
    if (bearer !== null) {
      const payload = verifyAdminSessionToken(bearer);
      if (payload !== null) {
        actorId = payload.id;
        channel = "bearer";
      }
    }
  }

  // Mobile clients send the opaque refresh token in the body. Malformed
  // bodies are ignored so a corrupt client can still clear its cookie.
  const parsed = logoutSchema.safeParse(req.body ?? {});
  const refreshToken = parsed.success ? parsed.data.refreshToken : undefined;
  if (refreshToken !== undefined) {
    const tokenHash = hashRefreshToken(refreshToken);
    try {
      const row = await prisma.refreshToken.findUnique({
        where: { tokenHash },
        select: { userId: true },
      });
      await prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (actorId === undefined && row) {
        actorId = row.userId;
        channel = "refresh";
      }
    } catch (error) {
      console.error("Error revoking refresh token on logout:", error);
    }
  }

  if (actorId !== undefined) {
    void logAudit({
      req,
      userId: actorId,
      action: "logout",
      ...(channel !== undefined ? { metadata: { channel } } : {}),
    });
  }

  res.clearCookie("admin_token", adminCookieOptions);
  return res.status(200).json({ success: true });
}

export async function me(req: Request, res: Response) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  return res.json({
    success: true,
    data: toAuthResponse(user as UserWithRelations),
  });
}

const updateProfileSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address")),
});

export async function updateProfile(req: Request, res: Response) {
  const current = req.user;
  if (!current) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { email } = parsed.data;

  try {
    if (email !== current.email) {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing && existing.id !== current.id) {
        return res.status(409).json({
          success: false,
          message: "This email is already in use",
          errors: { email: "This email is already in use" },
        });
      }
    }

    const updated = await prisma.user.update({
      where: { id: current.id },
      data: { email },
      include: { role: true, shop: true },
    });

    if (email !== current.email) {
      void logAudit({
        req,
        action: "user.email_update",
        entityType: "user",
        entityId: updated.id,
        metadata: { previousEmail: current.email, newEmail: email },
        targetShopId: updated.shopId,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: toAuthResponse(updated as UserWithRelations),
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "This email is already in use",
        errors: { email: "This email is already in use" },
      });
    }
    console.error("Error updating profile:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
