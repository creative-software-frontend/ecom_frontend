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

/* ================================================================
   Audit activity categories.

   `AUDIT_ACTION_CATEGORY` is a Record keyed by `AuditAction`, so adding a
   new action without categorising it fails the build — zero orphaned
   actions by construction.

   - "user": platform / account activity (auth, users, roles, news,
     demo requests, platform settings).
   - "shop": shop-scoped business activity (catalog, orders, support,
     courier, SMS, recharge, settings, uploads).
   ================================================================ */

const AUDIT_ACTION_CATEGORY: Record<AuditAction, "shop" | "user"> = {
  login: "user",
  logout: "user",
  "user.create": "user",
  "user.update": "user",
  "user.email_update": "user",
  "user.deactivate": "user",
  "user.activate": "user",
  "user.delete": "user",
  "user.reset_password": "user",
  "role.create": "user",
  "role.update": "user",
  "role.delete": "user",
  "shop.create": "shop",
  "shop.update": "shop",
  "shop.activate": "shop",
  "shop.deactivate": "shop",
  "shop.auto_suspend": "shop",
  "product.create": "shop",
  "product.update": "shop",
  "product.delete": "shop",
  "product.block": "shop",
  "product.unblock": "shop",
  "product.stock_update": "shop",
  "order.create": "shop",
  "order.status_update": "shop",
  "order.courier_dispatch": "shop",
  "coupon.create": "shop",
  "coupon.update": "shop",
  "coupon.status_update": "shop",
  "coupon.delete": "shop",
  "page.create": "shop",
  "page.update": "shop",
  "page.revision_restore": "shop",
  "page.delete": "shop",
  "landing_page.create": "shop",
  "landing_page.update": "shop",
  "landing_page.status_update": "shop",
  "landing_page.primary_set": "shop",
  "landing_page.delete": "shop",
  "brand.create": "shop",
  "brand.update": "shop",
  "brand.delete": "shop",
  "category.create": "shop",
  "category.update": "shop",
  "category.delete": "shop",
  "section.create": "shop",
  "section.update": "shop",
  "section.delete": "shop",
  "variant_option.create": "shop",
  "variant_option.update": "shop",
  "variant_option.delete": "shop",
  "expense_head.create": "shop",
  "expense_head.update": "shop",
  "expense_head.delete": "shop",
  "expense_voucher.create": "shop",
  "expense_voucher.update": "shop",
  "expense_voucher.delete": "shop",
  "news.create": "user",
  "news.update": "user",
  "news.delete": "user",
  "support.create": "shop",
  "support.reply": "shop",
  "support.close": "shop",
  "support.status_update": "shop",
  "courier.settings_update": "shop",
  "settings.api_key_generate": "shop",
  "settings.api_key_revoke": "shop",
  "settings.store_update": "shop",
  "settings.storefront_update": "shop",
  "settings.orders_update": "shop",
  "settings.marketing_update": "shop",
  "marketing.settings_lock": "shop",
  "marketing.settings_unlock": "shop",
  "courier.account_update": "shop",
  "courier.account_toggle": "shop",
  "courier.account_disconnect": "shop",
  "courier.account_sandbox": "shop",
  "courier.account_test": "shop",
  "courier.account_lock": "shop",
  "courier.account_unlock": "shop",
  "sms.gateway_update": "shop",
  "sms.gateway_toggle": "shop",
  "sms.gateway_test": "shop",
  "sms.gateway_disconnect": "shop",
  "sms.gateway_lock": "shop",
  "sms.gateway_unlock": "shop",
  "sms.mode_update": "shop",
  "sms.campaign_broadcast": "shop",
  "recharge.submit": "shop",
  "recharge.amount_update": "shop",
  "recharge.approve": "shop",
  "recharge.reject": "shop",
  "demo_request.update": "user",
  "demo_request.delete": "user",
  "platform.company_info.update": "user",
  "platform.oauth_config.update": "user",
  "meta_ads.oauth_connect": "shop",
  "inbox.oauth_connect": "shop",
  "upload.image": "shop",
  "ownership.document_upload": "shop",
  "ownership.submit": "shop",
  "ownership.approve": "shop",
  "ownership.reject": "shop",
};

const ALL_AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_CATEGORY) as AuditAction[];

export const USER_AUDIT_ACTIONS: readonly string[] = Object.freeze(
  ALL_AUDIT_ACTIONS.filter(
    (action) => AUDIT_ACTION_CATEGORY[action] === "user",
  ),
);

export const SHOP_AUDIT_ACTIONS: readonly string[] = Object.freeze(
  ALL_AUDIT_ACTIONS.filter(
    (action) => AUDIT_ACTION_CATEGORY[action] === "shop",
  ),
);

export type AuditAction =
  | "login"
  | "logout"
  | "user.create"
  | "user.update"
  | "user.email_update"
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
  | "shop.auto_suspend"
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
  | "landing_page.create"
  | "landing_page.update"
  | "landing_page.status_update"
  | "landing_page.primary_set"
  | "landing_page.delete"
  | "brand.create"
  | "brand.update"
  | "brand.delete"
  | "category.create"
  | "category.update"
  | "category.delete"
  | "section.create"
  | "section.update"
  | "section.delete"
  | "variant_option.create"
  | "variant_option.update"
  | "variant_option.delete"
  | "expense_head.create"
  | "expense_head.update"
  | "expense_head.delete"
  | "expense_voucher.create"
  | "expense_voucher.update"
  | "expense_voucher.delete"
  | "news.create"
  | "news.update"
  | "news.delete"
  | "support.create"
  | "support.reply"
  | "support.close"
  | "support.status_update"
  | "courier.settings_update"
  | "settings.api_key_generate"
  | "settings.api_key_revoke"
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
  | "sms.mode_update"
  | "sms.campaign_broadcast"
  | "recharge.submit"
  | "recharge.amount_update"
  | "recharge.approve"
  | "recharge.reject"
  | "demo_request.update"
  | "demo_request.delete"
  | "platform.company_info.update"
  | "platform.oauth_config.update"
  | "meta_ads.oauth_connect"
  | "inbox.oauth_connect"
  | "upload.image"
  | "ownership.document_upload"
  | "ownership.submit"
  | "ownership.approve"
  | "ownership.reject";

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
