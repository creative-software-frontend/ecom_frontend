import type { Response } from "express";
import jwt from "jsonwebtoken";
import { IS_PRODUCTION, JWT_SECRET } from "../config/env.js";

/**
 * Admin sessions are intentionally short-lived and slide forward on activity.
 * The JWT/cookie both expire after 30 minutes of inactivity; `requireAuth`
 * re-issues the cookie for active users so a working session never expires
 * mid-task.
 */
export const ADMIN_IDLE_TIMEOUT_SECONDS = 30 * 60;
export const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000;

export const adminCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: IS_PRODUCTION,
  path: "/",
};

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
