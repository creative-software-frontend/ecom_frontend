import { prisma } from "./prisma.js";
import { sendShopSms } from "./smsDispatch.js";

/* ================================================================
   Non-blocking order-status SMS dispatcher.

   Every outbound attempt is persisted to `sms_logs`. The function is
   intentionally fail-closed: it never throws, so checkout and order
   status updates cannot be rolled back by a broken SMS gateway.
   ================================================================ */

const ORDER_STATUS_SMS_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
] as const;

export type OrderStatusSmsStatus = (typeof ORDER_STATUS_SMS_STATUSES)[number];

export type DispatchOrderStatusSmsInput = {
  shopId: number;
  orderId: number;
  orderNumber: string;
  status: string;
  customerName: string;
  customerPhone: string;
  total: number;
  productNames: string[];
  trackingCode?: string | null;
};

type BuiltInTemplateName =
  | "Pending Orders"
  | "Confirmed Orders"
  | "Delivery Update"
  | "Delivered Orders"
  | "Cancelled Orders"
  | "Returned Orders";

type StatusSmsEntry = { enabled: boolean; template: string };

type StatusSmsConfig = Partial<Record<OrderStatusSmsStatus, StatusSmsEntry>>;

/** Built-ins mirror the defaults in SmsCampaignCard.tsx. */
const BUILT_IN_TEMPLATES: Record<BuiltInTemplateName, string> = {
  "Pending Orders":
    "প্রিয় {name}, আপনার অর্ডার #{order_id} পেন্ডিং অবস্থায় আছে। দ্রুত নিশ্চিত করতে আমাদের সাথে যোগাযোগ করুন।",
  "Confirmed Orders":
    "প্রিয় {name}, আপনার অর্ডার #{order_id} কনফার্ম হয়েছে।",
  "Delivery Update":
    "প্রিয় {name}, আপনার {product_name} পাঠানো হয়েছে।",
  "Delivered Orders":
    "প্রিয় {name}, আপনার অর্ডার #{order_id} সফলভাবে ডেলিভারি হয়েছে। ধন্যবাদ।",
  "Cancelled Orders":
    "প্রিয় {name}, আপনার অর্ডার #{order_id} বাতিল করা হয়েছে। সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।",
  "Returned Orders":
    "প্রিয় {name}, আপনার অর্ডার #{order_id} রিটার্ন করা হয়েছে। সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।",
};

const DEFAULT_TEMPLATE_NAME: Record<OrderStatusSmsStatus, BuiltInTemplateName> =
  {
    pending: "Pending Orders",
    confirmed: "Confirmed Orders",
    shipped: "Delivery Update",
    delivered: "Delivered Orders",
    cancelled: "Cancelled Orders",
    returned: "Returned Orders",
  };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOrderStatusSmsStatus(
  status: string,
): status is OrderStatusSmsStatus {
  return (ORDER_STATUS_SMS_STATUSES as readonly string[]).includes(status);
}

/** Reads the JSON column defensively — old/malformed rows behave as disabled. */
function readStatusSmsConfig(value: unknown): StatusSmsConfig {
  if (!isRecord(value)) return {};

  const config: StatusSmsConfig = {};
  for (const status of ORDER_STATUS_SMS_STATUSES) {
    const entry = value[status];
    if (!isRecord(entry)) continue;
    if (typeof entry.enabled !== "boolean") continue;
    if (typeof entry.template !== "string") continue;
    config[status] = {
      enabled: entry.enabled,
      template: entry.template,
    };
  }
  return config;
}

export type RenderSmsTemplateInput = {
  customerName: string;
  orderNumber: string;
  productNames: string[];
  trackingCode?: string | null;
  total: number;
};

export function renderSmsTemplate(
  template: string,
  input: RenderSmsTemplateInput,
  shopName: string,
): string {
  const productNames = input.productNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .join(", ");
  const trackingCode = input.trackingCode?.trim() ?? "";

  let rendered = template
    .replaceAll("{name}", input.customerName.trim() || "Customer")
    .replaceAll("{shop_name}", shopName)
    .replaceAll("{order_id}", input.orderNumber)
    .replaceAll("{product_name}", productNames || "your product")
    .replaceAll("{total}", String(input.total));

  if (trackingCode) {
    rendered = rendered.replaceAll("{tracking_code}", trackingCode);
  } else {
    rendered = rendered
      .replace(
        /(?:[।.!?,]?\s*)?(?:অর্ডারের\s*)?ট্র্যাকিং\s*কোড[:：]?\s*\{tracking_code\}\s*[।.!?]?/gi,
        "",
      )
      .replaceAll("{tracking_code}", "");
  }

  return rendered.replace(/\s{2,}/g, " ").replace(/\s+([।.!?,])/g, "$1").trim();
}

/**
 * Sends the configured SMS for an order status change and records the outcome.
 * Fire-and-forget callers must use `void dispatchOrderStatusSms(...)`.
 */
export async function dispatchOrderStatusSms(
  input: DispatchOrderStatusSmsInput,
): Promise<void> {
  try {
    if (!isOrderStatusSmsStatus(input.status)) return;

    const settings = await prisma.orderSettings.findUnique({
      where: { shopId: input.shopId },
      select: { statusSms: true },
    });

    const config = readStatusSmsConfig(settings?.statusSms);
    const entry = config[input.status];
    if (!entry?.enabled) return;

    const templateName =
      entry.template.trim() || DEFAULT_TEMPLATE_NAME[input.status];

    const customTemplate = await prisma.smsTemplate.findFirst({
      where: { shopId: input.shopId, name: templateName },
      select: { message: true },
    });

    const fallbackName = DEFAULT_TEMPLATE_NAME[input.status];
    const builtInByName = (BUILT_IN_TEMPLATES as Record<string, string>)[
      templateName
    ];
    const template =
      customTemplate?.message.trim() ||
      builtInByName ||
      BUILT_IN_TEMPLATES[fallbackName];

    let shopName = "";
    try {
      const shop = await prisma.shop.findUnique({
        where: { id: input.shopId },
        select: { name: true },
      });
      shopName = shop?.name.trim() ?? "";
    } catch (error) {
      console.error("Order SMS shop lookup failed:", error);
    }

    const message = renderSmsTemplate(template, input, shopName);

    await sendShopSms({
      shopId: input.shopId,
      mobile: input.customerPhone,
      message,
      orderId: input.orderId,
      event: input.status,
      title: templateName,
    });
  } catch (error) {
    // Never let SMS failures affect checkout or order status updates.
    console.error("Order status SMS dispatch failed:", error);
  }
}
