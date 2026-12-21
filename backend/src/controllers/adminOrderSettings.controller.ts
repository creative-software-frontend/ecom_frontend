import type { Request, Response } from "express";
import { logAudit } from "../lib/auditLog.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import { orderSettingsSchema } from "../schemas/orderSettings.schema.js";

const ORDERS_UPDATE_ACTION = "settings.orders_update";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop order settings here.",
    });
    return null;
  }
  return shopId;
}

type OrderSettingsRow = NonNullable<
  Awaited<ReturnType<typeof prisma.orderSettings.findUnique>>
>;

type OrderStatusSmsKey =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned";

type StatusSmsEntry = { enabled: boolean; template: string };

type StatusSmsConfig = Record<OrderStatusSmsKey, StatusSmsEntry>;

const STATUS_SMS_DEFAULTS: StatusSmsConfig = {
  pending: { enabled: false, template: "Pending Orders" },
  confirmed: { enabled: false, template: "Confirmed Orders" },
  shipped: { enabled: false, template: "Delivery Update" },
  delivered: { enabled: false, template: "Delivered Orders" },
  cancelled: { enabled: false, template: "Cancelled Orders" },
  returned: { enabled: false, template: "Returned Orders" },
};

const ORDER_STATUS_SMS_KEYS: readonly OrderStatusSmsKey[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Normalizes stored JSON (or null) into a complete, all-defaults config. */
function serializeStatusSms(value: unknown): StatusSmsConfig {
  const result = ORDER_STATUS_SMS_KEYS.reduce<StatusSmsConfig>(
    (config, key) => {
      config[key] = { ...STATUS_SMS_DEFAULTS[key] };
      return config;
    },
    {} as StatusSmsConfig,
  );

  if (!isRecord(value)) return result;

  for (const key of ORDER_STATUS_SMS_KEYS) {
    const entry = value[key];
    if (!isRecord(entry)) continue;

    if (typeof entry.enabled === "boolean") {
      result[key].enabled = entry.enabled;
    }
    if (typeof entry.template === "string" && entry.template.trim() !== "") {
      result[key].template = entry.template.trim();
    }
  }

  return result;
}

function toApiShape(row: OrderSettingsRow) {
  return {
    duplicate_block: {
      enabled: row.duplicateBlockEnabled,
      minutes: row.duplicateBlockMinutes,
    },
    location_fields: {
      enabled: row.locationFieldsEnabled,
    },
    delivery_charges: {
      inside_dhaka: row.deliveryInsideDhaka,
      outside_dhaka: row.deliveryOutsideDhaka,
      free_delivery_above: row.freeDeliveryAbove,
    },
    status_sms: serializeStatusSms(row.statusSms),
    mobile_verification: { enabled: row.mobileVerificationEnabled },
    sms_confirmation: { enabled: row.smsConfirmationEnabled },
    vpn_protection: { enabled: row.vpnProtectionEnabled },
    courier_protection: {
      enabled: row.courierProtectionEnabled,
      min_success_ratio: row.courierMinSuccessRatio,
    },
  };
}

export async function getOrderSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    let row = await prisma.orderSettings.findUnique({ where: { shopId } });
    if (!row) {
      // First read for this shop: create defaults owned by the shop.
      row = await prisma.orderSettings.upsert({
        where: { shopId },
        update: {},
        create: { shopId },
      });
    }
    return res.json({ success: true, data: toApiShape(row) });
  } catch (error) {
    console.error("Error fetching order settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateOrderSettings(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = orderSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  const d = parsed.data;
  // Beta features only override DB defaults when explicitly sent.
  // This keeps API backward-compatible if UI later drops them from payload.
  const betaUpdate = {
    ...(d.mobile_verification !== undefined && {
      mobileVerificationEnabled: d.mobile_verification.enabled,
    }),
    ...(d.sms_confirmation !== undefined && {
      smsConfirmationEnabled: d.sms_confirmation.enabled,
    }),
    ...(d.vpn_protection !== undefined && {
      vpnProtectionEnabled: d.vpn_protection.enabled,
    }),
    ...(d.courier_protection !== undefined && {
      courierProtectionEnabled: d.courier_protection.enabled,
      courierMinSuccessRatio: d.courier_protection.min_success_ratio,
    }),
  };

  const values = {
    duplicateBlockEnabled: d.duplicate_block.enabled,
    duplicateBlockMinutes: d.duplicate_block.minutes,
    locationFieldsEnabled: d.location_fields.enabled,
    deliveryInsideDhaka: d.delivery_charges.inside_dhaka,
    deliveryOutsideDhaka: d.delivery_charges.outside_dhaka,
    freeDeliveryAbove: d.delivery_charges.free_delivery_above,
    ...(d.status_sms !== undefined && { statusSms: d.status_sms }),
    ...betaUpdate,
  };

  try {
    const row = await prisma.orderSettings.upsert({
      where: { shopId },
      update: values,
      create: { shopId, ...values },
    });

    void logAudit({
      req,
      action: ORDERS_UPDATE_ACTION,
      entityType: "order_settings",
      entityId: row.id,
      targetShopId: shopId,
    });

    return res.json({ success: true, data: toApiShape(row) });
  } catch (error) {
    console.error("Error updating order settings:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
