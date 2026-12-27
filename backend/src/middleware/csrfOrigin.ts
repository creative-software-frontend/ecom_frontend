import type { NextFunction, Request, Response } from "express";

import { CORS_ORIGINS, IS_PRODUCTION } from "../config/env.js";
import { getBearerToken, verifyAdminSessionToken } from "../lib/adminSession.js";

/** Cookie-less native clients may call only these unauthenticated auth routes. */
const COOKIELESS_AUTH_PATHS = new Set([
  "/auth/login",
  "/auth/admin/login",
  "/auth/refresh",
  "/auth/logout",
]);

const allowedOrigins = new Set<string>(
  CORS_ORIGINS.flatMap((origin) => {
    try {
      return [new URL(origin).origin];
    } catch {
      return [];
    }
  }),
);

function isAllowedOrigin(
  candidate: string,
  reqHost: string | undefined,
): boolean {
  if (candidate === "null") return false;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }

  return (
    allowedOrigins.has(parsed.origin) ||
    (Boolean(reqHost) && parsed.host === reqHost)
  );
}

export function csrfOriginGuard(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (
    req.method === "GET" ||
    req.method === "HEAD" ||
    req.method === "OPTIONS"
  ) {
    return next();
  }

  const forbid = () =>
    res.status(403).json({
      success: false,
      message: "Forbidden: invalid request origin.",
    });

  if (req.headers["sec-fetch-site"] === "cross-site") {
    return forbid();
  }

  const reqHost = req.get("host");
  const origin = req.headers.origin;

  if (origin !== undefined) {
    if (!isAllowedOrigin(origin, reqHost)) return forbid();
    return next();
  }

  const referer = req.headers.referer;
  if (referer !== undefined) {
    if (!isAllowedOrigin(referer, reqHost)) return forbid();
    return next();
  }

  if (IS_PRODUCTION) {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const hasSessionCookie =
      typeof cookies?.["admin_token"] === "string" &&
      cookies["admin_token"].length > 0;
    // Browser cookie sessions must always present an allowed Origin/Referer.
    if (hasSessionCookie) {
      return forbid();
    }

    const bearer = getBearerToken(req);
    if (bearer !== null) {
      if (verifyAdminSessionToken(bearer) !== null) {
        return next();
      }
      // An explicit but invalid Bearer token is an auth failure (401), not a
      // missing-origin CSRF failure (403), so clients can distinguish and refresh.
      return res
        .status(401)
        .json({ success: false, message: "Invalid or expired token" });
    }

    // Native clients have no Origin/Referer; restrict them to exact auth
    // endpoints (this guard is mounted on "/api", so req.path is "/auth/...").
    const path = req.path.replace(/\/+$/, "") || "/";
    if (req.method === "POST" && COOKIELESS_AUTH_PATHS.has(path)) {
      return next();
    }

    return forbid();
  }

  return next();
}
