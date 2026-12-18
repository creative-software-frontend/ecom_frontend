import type { NextFunction, Request, Response } from "express";

import { CORS_ORIGINS, IS_PRODUCTION } from "../config/env.js";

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
    if (hasSessionCookie) {
      return forbid();
    }
  }

  return next();
}
