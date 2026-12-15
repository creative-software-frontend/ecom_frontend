import { prisma } from "./prisma.js";
import { sendTestSms } from "./smsGatewayTester.js";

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
  | "Delivery Update";

type StatusSmsEntry = { enabled: boolean; template: string };

type StatusSmsConfig = Partial<Record<OrderStatusSmsStatus, StatusSmsEntry>>;

/** Built-ins mirror the defaults in SmsCampaignCard.tsx. */
const BUILT_IN_TEMPLATES: Record<BuiltInTemplateName, string> = {
  "Confirmed Orders":
    "প্রিয় {name}, আপনার অর্ডারটি কনফার্ম হয়েছে। অর্ডারের ট্র্যাকিং কোড {tracking_code}। শীঘ্রই আপনার কাছে পৌঁছাবে।",
  "Pending Orders":
    "প্রিয় {name}, আপনার অর্ডার #{order_id} পেন্ডিং অবস্থায় আছে। দ্রুত নিশ্চিত করতে আমাদের সাথে যোগাযোগ করুন।",
  "Delivery Update":
    "প্রিয় {name}, আপনার {product_name} পাঠানো হয়েছে। ট্র্যাকিং কোড: {tracking_code}।",
};

const DEFAULT_TEMPLATE_NAME: Record<OrderStatusSmsStatus, BuiltInTemplateName> =
  {
    pending: "Pending Orders",
    confirmed: "Confirmed Orders",
    shipped: "Delivery Update",
    delivered: "Delivery Update",
    cancelled: "Pending Orders",
  };

const MAX_ERROR_LENGTH = 255;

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

  return template
    .replaceAll("{name}", input.customerName.trim() || "Customer")
    .replaceAll("{shop_name}", shopName)
    .replaceAll("{order_id}", input.orderNumber)
    .replaceAll("{product_name}", productNames || "your product")
    .replaceAll("{tracking_code}", input.trackingCode?.trim() ?? "")
    .replaceAll("{total}", String(input.total));
}

async function writeSmsLog(args: {
  input: DispatchOrderStatusSmsInput;
  title: string;
  status: "sent" | "failed";
  message: string;
  errorMessage: string | null;
}): Promise<void> {
  await prisma.smsLog.create({
    data: {
      shopId: args.input.shopId,
      orderId: args.input.orderId,
      event: args.input.status,
      title: args.title,
      mobile: args.input.customerPhone,
      message: args.message,
      status: args.status,
      errorMessage: args.errorMessage
        ? args.errorMessage.slice(0, MAX_ERROR_LENGTH)
        : null,
    },
  });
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
    const template =
      customTemplate?.message.trim() || BUILT_IN_TEMPLATES[fallbackName];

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

    const gateway = await prisma.smsGatewayAccount.findUnique({
      where: { shopId: input.shopId },
      select: {
        enabled: true,
        endpointUrl: true,
        apiKey: true,
        secretKey: true,
        senderId: true,
        authHeader: true,
        requestConfig: true,
      },
    });

    if (
      !gateway?.enabled ||
      !gateway.endpointUrl?.trim() ||
      !gateway.apiKey
    ) {
      await writeSmsLog({
        input,
        title: templateName,
        status: "failed",
        message,
        errorMessage: "SMS gateway is not enabled or configured.",
      });
      return;
    }

    const result = await sendTestSms(
      {
        endpointUrl: gateway.endpointUrl,
        apiKey: gateway.apiKey,
        secretKey: gateway.secretKey ?? null,
        senderId: gateway.senderId,
        authHeader: gateway.authHeader,
        requestConfig: gateway.requestConfig ?? null,
      },
      input.customerPhone,
      message,
    );

    await writeSmsLog({
      input,
      title: templateName,
      status: result.ok ? "sent" : "failed",
      message,
      errorMessage: result.ok ? null : result.message,
    });
  } catch (error) {
    // Never let SMS failures affect checkout or order status updates.
    console.error("Order status SMS dispatch failed:", error);
  }
}
