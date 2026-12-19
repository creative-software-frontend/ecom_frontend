import type { Request, Response } from "express";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { IS_PRODUCTION, JWT_SECRET } from "../config/env.js";

/**
 * Admin sessions are intentionally short-lived and slide forward on activity.
 * The JWT/cookie both expire after 30 minutes of inactivity; `requireAuth`
 * re-issues the cookie for active users so a working session never expires
 * mid-task.
 */
export const ADMIN_IDLE_TIMEOUT_SECONDS = 30 * 60;
export const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000;

/** Mobile clients keep a short-lived Bearer token plus a rotating refresh token. */
export const MOBILE_SESSION_TTL_SECONDS = 15 * 60;
export const MOBILE_REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;
export const MOBILE_REFRESH_TTL_MS = MOBILE_REFRESH_TTL_SECONDS * 1000;

/** Opaque refresh token — only its SHA-256 hex digest is ever persisted. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Stable family id for one login → refresh chain (reuse detection). */
export function generateRefreshFamilyId(): string {
  return randomUUID();
}

export const adminCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: IS_PRODUCTION,
  path: "/",
};

export type AdminSessionPayload = JwtPayload & { id: number };

export function signAdminSessionToken(userId: number): string {
  return jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: MOBILE_SESSION_TTL_SECONDS,
  });
}

export function verifyAdminSessionToken(
  token: string,
): AdminSessionPayload | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (
      typeof payload === "object" &&
      payload !== null &&
      typeof payload.id === "number" &&
      Number.isSafeInteger(payload.id) &&
      payload.id > 0
    ) {
      return payload as AdminSessionPayload;
    }
  } catch {
    // Invalid, expired, or foreign token — treated as unauthenticated.
  }
  return null;
}

export function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== "string") return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export function issueAdminSessionCookie(res: Response, userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: ADMIN_IDLE_TIMEOUT_SECONDS,
  });

  if (typeof res.cookie === "function") {
    res.cookie("admin_token", token, {
      ...adminCookieOptions,
      maxAge: ADMIN_IDLE_TIMEOUT_MS,
    });
  }

  return token;
}
