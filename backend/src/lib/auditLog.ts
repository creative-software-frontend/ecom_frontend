import type { Request } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "./prisma.js";

/* ================================================================
   Fire-and-forget audit log entry.
   Supports explicit `userId` override for cases where req.user
   isn't populated yet — e.g., login handler runs BEFORE auth
   middleware sets req.user.
   Failures are logged to console but never propagate to caller.
   ================================================================ */

export type AuditAction =
  | "login"
  | "logout"
  | "user.create"
  | "user.update"
  | "user.deactivate"
  | "user.activate"
  | "user.delete"
  | "user.reset_password"
  | "role.create"
  | "role.update"
  | "role.delete"
  | "shop.create"
  | "shop.update"
  | "shop.activate"
  | "shop.deactivate"
  | "product.create"
  | "product.update"
  | "product.delete"
  | "product.block"
  | "product.unblock"
  | "product.stock_update"
  | "order.create"
  | "order.status_update"
  | "order.courier_dispatch"
  | "coupon.create"
  | "coupon.update"
  | "coupon.status_update"
  | "coupon.delete"
  | "page.create"
  | "page.update"
  | "page.revision_restore"
  | "page.delete"
  | "brand.create"
  | "brand.update"
  | "brand.delete"
  | "category.create"
  | "category.update"
  | "category.delete"
  | "news.create"
  | "news.update"
  | "news.delete"
  | "support.create"
  | "support.reply"
  | "support.close"
  | "support.status_update"
  | "courier.settings_update"
  | "settings.store_update"
  | "settings.storefront_update"
  | "settings.orders_update"
  | "settings.marketing_update"
  | "marketing.settings_lock"
  | "marketing.settings_unlock"
  | "courier.account_update"
  | "courier.account_toggle"
  | "courier.account_disconnect"
  | "courier.account_sandbox"
  | "courier.account_test"
  | "courier.account_lock"
  | "courier.account_unlock"
  | "sms.gateway_update"
  | "sms.gateway_toggle"
  | "sms.gateway_test"
  | "sms.gateway_disconnect"
  | "sms.gateway_lock"
  | "sms.gateway_unlock"
  | "sms.campaign_broadcast"
  | "recharge.submit"
  | "recharge.amount_update"
  | "recharge.approve"
  | "recharge.reject"
  | "demo_request.update"
  | "demo_request.delete"
  | "platform.company_info.update"
  | "upload.image";

export async function logAudit(params: {
  req: Request;
  action: AuditAction;
  entityType?: string;
  entityId?: number | string;
  metadata?: Record<string, unknown>;
  targetShopId?: number | null;
  /** Explicit actor — required when req.user is not populated (e.g., login). */
  userId?: number;
}): Promise<void> {
  const finalUserId = params.userId ?? params.req.user?.id;
  if (!finalUserId) return;

  const ip =
    (params.req.headers["x-forwarded-for"] as string | undefined)
      ?.split(",")[0]
      ?.trim() ??
    params.req.ip ??
    null;
  const ua = params.req.headers["user-agent"] ?? null;

  try {
    await prisma.auditLog.create({
      data: {
        userId: finalUserId,
        shopId: params.targetShopId ?? params.req.user?.shopId ?? null,
        action: params.action,
        entityType: params.entityType ?? null,
        entityId:
          params.entityId === undefined ? null : String(params.entityId),
        ipAddress: ip,
        userAgent: ua,
        ...(params.metadata !== undefined && {
          metadata: params.metadata as Prisma.InputJsonValue,
        }),
      },
    });
  } catch (err) {
    console.error("[audit-log] failed:", err);
  }
}
