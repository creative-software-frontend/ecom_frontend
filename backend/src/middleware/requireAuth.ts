import type { NextFunction, Request, Response } from "express";
import {
  getBearerToken,
  issueAdminSessionCookie,
  verifyAdminSessionToken,
} from "../lib/adminSession.js";
import { prisma } from "../lib/prisma.js";

function unauthorized(res: Response, message = "Unauthorized") {
  return res.status(401).json({ success: false, message });
}

function forbidden(res: Response, message = "Forbidden") {
  return res.status(403).json({ success: false, message });
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  // Bearer tokens are for explicit mobile/API clients. A bearer token wins
  // over a stale browser cookie and never triggers a sliding cookie refresh.
  const bearerToken = getBearerToken(req);
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const cookieToken = cookies?.["admin_token"];
  const token =
    bearerToken ??
    (typeof cookieToken === "string" && cookieToken.length > 0
      ? cookieToken
      : null);

  if (token === null) {
    return unauthorized(res);
  }

  try {
    const payload = verifyAdminSessionToken(token);
    if (payload === null) {
      return unauthorized(res);
    }

    // Load user with role + shop so middleware can enforce account and
    // shop-level status checks and downstream handlers get req.permissions.
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      include: { role: true, shop: true },
    });
    if (!user) {
      return unauthorized(res);
    }

    if (user.status !== "active") {
      return forbidden(
        res,
        "Your account is inactive. Contact the administrator.",
      );
    }

    // Shop scope: super admin has no shop; shop users inherit shop status.
    if (user.shopId && user.shop?.status !== "active") {
      return forbidden(
        res,
        "This shop is inactive. Please contact platform support.",
      );
    }

    const permissions =
      (user.role.permissions as Record<string, string[]> | null) ?? {};

    // Sliding 30-minute window: re-issue the cookie at most once a minute so
    // active users are not logged out mid-task. Fresh tokens are left as-is to
    // avoid a Set-Cookie on every request.
    if (bearerToken === null && typeof payload.iat === "number") {
      const tokenAgeSeconds = Math.floor(Date.now() / 1000) - payload.iat;
      if (tokenAgeSeconds >= 60) {
        issueAdminSessionCookie(res, user.id);
      }
    }

    req.user = user;
    req.permissions = permissions;
    return next();
  } catch (error) {
    console.error("requireAuth failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
