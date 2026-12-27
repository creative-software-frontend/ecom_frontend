import { createHash } from "node:crypto";
import { decryptSecret } from "./crypto.js";
import { sanitizeMessage } from "./courierTester.js";
import { prisma } from "./prisma.js";

type PurchaseTelemetryItem = {
  productId: number;
  quantity: number;
  unitPrice: number;
};

export type PurchaseTelemetryInput = {
  shopId: number;
  orderNumber: string;
  total: number;
  items: readonly PurchaseTelemetryItem[];
  customerName: string;
  customerPhone: string;
  clientIp?: string | null;
  userAgent?: string | null;
  sourceUrl?: string | null;
};

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function normalizeBdPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (/^01\d{9}$/.test(digits)) return `880${digits.slice(1)}`;
  if (/^8801\d{9}$/.test(digits)) return digits;
  return digits;
}

function logTelemetryFailure(platform: string, detail: string, secrets: readonly string[]): void {
  const withoutQueryTokens = detail.replace(
    /([?&]access_token=)[^&\s]+/gi,
    "$1[redacted]",
  );
  const safe = sanitizeMessage(withoutQueryTokens, secrets);
  console.error(`[marketing-telemetry] ${platform} Purchase failed: ${safe}`);
}

async function postMetaPurchase(
  input: PurchaseTelemetryInput,
  settings: {
    fbPixelId: string;
    fbAccessToken: string;
    fbTestEventCode: string | null;
  },
): Promise<void> {
  const secrets = [
    settings.fbAccessToken,
    encodeURIComponent(settings.fbAccessToken),
  ];
  const eventTime = Math.floor(Date.now() / 1000);
  const hashedPhone = sha256Hex(normalizeBdPhone(input.customerPhone));
  const hashedName = sha256Hex(input.customerName.trim().toLowerCase());
  const hashedCountry = sha256Hex("bd");
  const contentIds = input.items.map((item) => String(item.productId));
  const numItems = input.items.reduce((sum, item) => sum + item.quantity, 0);
  const sourceUrl = input.sourceUrl?.trim();

  const body: Record<string, unknown> = {
    data: [
      {
        event_name: "Purchase",
        event_time: eventTime,
        event_id: input.orderNumber,
        action_source: "website",
        ...(sourceUrl ? { event_source_url: sourceUrl } : {}),
        user_data: {
          ph: [hashedPhone],
          fn: [hashedName],
          country: [hashedCountry],
          ...(input.clientIp ? { client_ip_address: input.clientIp } : {}),
          ...(input.userAgent ? { client_user_agent: input.userAgent } : {}),
        },
        custom_data: {
          currency: "BDT",
          value: input.total,
          order_id: input.orderNumber,
          content_ids: contentIds,
          content_type: "product",
          num_items: numItems,
        },
      },
    ],
    ...(settings.fbTestEventCode?.trim()
      ? { test_event_code: settings.fbTestEventCode.trim() }
      : {}),
  };

  const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(settings.fbPixelId)}/events?access_token=${encodeURIComponent(settings.fbAccessToken)}`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      logTelemetryFailure("Meta CAPI", `HTTP ${res.status}`, secrets);
    }
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    const message = error instanceof Error ? error.message : "request failed";
    logTelemetryFailure("Meta CAPI", `${name}: ${message}`, secrets);
  }
}

async function postTikTokPurchase(
  input: PurchaseTelemetryInput,
  settings: {
    ttPixelId: string;
    ttAccessToken: string;
  },
): Promise<void> {
  const secrets = [settings.ttAccessToken];
  const eventTime = Math.floor(Date.now() / 1000);
  const hashedPhone = sha256Hex(normalizeBdPhone(input.customerPhone));

  const body = {
    event_source: "web",
    event_source_id: settings.ttPixelId,
    data: [
      {
        event: "CompletePayment",
        event_time: eventTime,
        event_id: input.orderNumber,
        user: {
          phone_number: hashedPhone,
          ...(input.clientIp ? { ip: input.clientIp } : {}),
          ...(input.userAgent ? { user_agent: input.userAgent } : {}),
        },
        properties: {
          currency: "BDT",
          value: input.total,
          order_id: input.orderNumber,
          contents: input.items.map((item) => ({
            content_id: String(item.productId),
            quantity: item.quantity,
            price: item.unitPrice,
          })),
        },
      },
    ],
  };

  try {
    const res = await fetch("https://business-api.tiktok.com/open_api/v1.3/event/track/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Access-Token": settings.ttAccessToken,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      logTelemetryFailure("TikTok Events API", `HTTP ${res.status}`, secrets);
    }
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    const message = error instanceof Error ? error.message : "request failed";
    logTelemetryFailure("TikTok Events API", `${name}: ${message}`, secrets);
  }
}

export async function dispatchPurchaseTelemetry(
  input: PurchaseTelemetryInput,
): Promise<void> {
  try {
    const settings = await prisma.marketingSettings.findUnique({
      where: { shopId: input.shopId },
    });
    if (!settings) return;

    const jobs: Promise<void>[] = [];

    const fbPixelId = settings.facebookPixelId?.trim() ?? "";
    if (settings.facebookEnabled && fbPixelId && settings.facebookTokenEncrypted) {
      try {
        const fbAccessToken = decryptSecret(settings.facebookTokenEncrypted);
        jobs.push(
          postMetaPurchase(input, {
            fbPixelId,
            fbAccessToken,
            fbTestEventCode: settings.facebookTestEventCode,
          }),
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "decrypt failed";
        logTelemetryFailure("Meta CAPI", message, []);
      }
    }

    const ttPixelId = settings.tiktokPixelId?.trim() ?? "";
    if (settings.tiktokEnabled && ttPixelId && settings.tiktokTokenEncrypted) {
      try {
        const ttAccessToken = decryptSecret(settings.tiktokTokenEncrypted);
        jobs.push(
          postTikTokPurchase(input, {
            ttPixelId,
            ttAccessToken,
          }),
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "decrypt failed";
        logTelemetryFailure("TikTok Events API", message, []);
      }
    }

    if (jobs.length > 0) {
      await Promise.allSettled(jobs);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unexpected error";
    console.error(`[marketing-telemetry] dispatch failed: ${sanitizeMessage(message)}`);
  }
}
