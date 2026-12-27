import type { NextFunction, Request, Response } from "express";

/**
 * Ownership KYC is shop-owner-only: neither super admins nor shop staff may
 * submit or read a shop's private documents through the shop-scoped API.
 */
export function requireShopAdminOnly(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const user = req.user;
  if (
    user === undefined ||
    user.shopId === null ||
    user.role.name !== "shop_admin"
  ) {
    return res.status(403).json({
      success: false,
      message: "Shop admin access required",
    });
  }
  return next();
}
