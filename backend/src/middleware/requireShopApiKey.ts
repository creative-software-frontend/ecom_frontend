import type { NextFunction, Request, Response } from "express";
import { apiKeyMatchesHash } from "../lib/apiKey.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";

function extractApiKey(req: Request): string | null {
  const headerKey = req.get("api-key")?.trim();
  if (headerKey) return headerKey;

  const authorization = req.get("authorization")?.trim();
  if (!authorization) return null;

  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  const bearerKey = match?.[1]?.trim();
  return bearerKey && bearerKey.length > 0 ? bearerKey : null;
}

/**
 * Authenticates `/s/:shopId/api/*` requests with a shop-scoped API key.
 * The key is hashed before storage, so only the digest is ever compared.
 */
export async function requireShopApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const shopId = parseId(req.params.shopId);
  if (shopId === null) {
    return res.status(404).json({ success: false, message: "Shop not found" });
  }

  const apiKey = extractApiKey(req);
  if (!apiKey) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  try {
    const shop = await prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true, name: true, status: true, apiKeyHash: true },
    });

    if (!shop || !shop.apiKeyHash) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid API key." });
    }

    if (!apiKeyMatchesHash(apiKey, shop.apiKeyHash)) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid API key." });
    }

    if (shop.status !== "active") {
      return res
        .status(403)
        .json({ success: false, message: "This shop is currently inactive." });
    }

    req.externalShop = { id: shop.id, name: shop.name };
    return next();
  } catch (error) {
    console.error("Error verifying shop API key:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
