import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "./prisma.js";
import { calculateSmsParts, computeSmsCost } from "./smsParts.js";
import { sendTestSms, type SmsGatewayTestAccount } from "./smsGatewayTester.js";

export type ShopSmsMode = "own_gateway" | "platform_sms";

export type SendShopSmsParams = {
  shopId: number;
  mobile: string;
  message: string;
  orderId: number | null;
  event: string;
  title: string;
  preloadedShopGateway?: {
    enabled: boolean;
    endpointUrl: string | null;
    apiKey: string | null;
    secretKey: string | null;
    senderId: string | null;
    authHeader: string;
    requestConfig: unknown;
    smsMode: string;
  } | null;
  preloadedPlatformConfig?: {
    enabled: boolean;
    endpointUrl: string | null;
    apiKey: string | null;
    secretKey: string | null;
    senderId: string | null;
    authHeader: string;
    requestConfig: unknown;
    shopSmsEnabled: boolean;
    smsRatePerPart: Prisma.Decimal | number | string;
  } | null;
  skipLog?: boolean;
};

export type SendShopSmsResult = {
  ok: boolean;
  message: string;
  providerMode: ShopSmsMode;
  smsParts: number;
  cost: Prisma.Decimal;
};

const MAX_ERROR_LENGTH = 255;

function normalizeMode(value: string | null | undefined): ShopSmsMode {
  return value === "platform_sms" ? "platform_sms" : "own_gateway";
}

function isPlatformSmsReady(config: {
  enabled: boolean;
  shopSmsEnabled: boolean;
  endpointUrl: string | null;
  apiKey: string | null;
}): boolean {
  return (
    config.enabled === true &&
    config.shopSmsEnabled === true &&
    typeof config.endpointUrl === "string" &&
    config.endpointUrl.trim().length > 0 &&
    typeof config.apiKey === "string" &&
    config.apiKey.length > 0
  );
}

function isOwnGatewayReady(gateway: {
  enabled: boolean;
  endpointUrl: string | null;
  apiKey: string | null;
}): boolean {
  return (
    gateway.enabled === true &&
    typeof gateway.endpointUrl === "string" &&
    gateway.endpointUrl.trim().length > 0 &&
    typeof gateway.apiKey === "string" &&
    gateway.apiKey.length > 0
  );
}

function compactError(message: string | null | undefined): string | null {
  if (!message) return null;
  const trimmed = message.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_ERROR_LENGTH);
}

async function writeSmsLogSafe(args: {
  shopId: number;
  orderId: number | null;
  event: string;
  title: string;
  mobile: string;
  message: string;
  status: "sent" | "failed";
  errorMessage: string | null;
  providerMode: ShopSmsMode;
  smsParts: number;
  cost: Prisma.Decimal;
}): Promise<void> {
  try {
    await prisma.smsLog.create({
      data: {
        shopId: args.shopId,
        orderId: args.orderId,
        event: args.event,
        title: args.title,
        mobile: args.mobile,
        message: args.message,
        status: args.status,
        errorMessage: compactError(args.errorMessage),
        providerMode: args.providerMode,
        smsParts: args.smsParts,
        cost: args.cost.toDecimalPlaces(2),
      },
    });
  } catch (error) {
    // Log persistence must never block sending/refund/result handling.
    console.error("Failed to write SMS log:", error);
  }
}

async function getShopGateway(shopId: number) {
  return prisma.smsGatewayAccount.findUnique({
    where: { shopId },
    select: {
      enabled: true,
      endpointUrl: true,
      apiKey: true,
      secretKey: true,
      senderId: true,
      authHeader: true,
      requestConfig: true,
      smsMode: true,
    },
  });
}

async function getPlatformConfig() {
  return prisma.platformSmsConfig.findUnique({
    where: { id: 1 },
    select: {
      enabled: true,
      endpointUrl: true,
      apiKey: true,
      secretKey: true,
      senderId: true,
      authHeader: true,
      requestConfig: true,
      shopSmsEnabled: true,
      smsRatePerPart: true,
    },
  });
}

function toTesterAccount(account: {
  endpointUrl: string | null;
  apiKey: string | null;
  secretKey: string | null;
  senderId: string | null;
  authHeader: string;
  requestConfig: unknown;
}): SmsGatewayTestAccount {
  return {
    endpointUrl: account.endpointUrl,
    apiKey: account.apiKey,
    secretKey: account.secretKey ?? null,
    senderId: account.senderId,
    authHeader: account.authHeader,
    requestConfig: account.requestConfig ?? null,
  };
}

export async function sendShopSms(
  params: SendShopSmsParams,
): Promise<SendShopSmsResult> {
  const smsParts = calculateSmsParts(params.message).parts;
  const zero = new Prisma.Decimal(0);

  try {
    const gateway = params.preloadedShopGateway ?? (await getShopGateway(params.shopId));
    const providerMode = normalizeMode(gateway?.smsMode);

    if (providerMode === "own_gateway") {
      if (!gateway || !isOwnGatewayReady(gateway)) {
        const message = "SMS gateway is not enabled or configured.";
        if (!params.skipLog) {
          await writeSmsLogSafe({
            shopId: params.shopId,
            orderId: params.orderId,
            event: params.event,
            title: params.title,
            mobile: params.mobile,
            message: params.message,
            status: "failed",
            errorMessage: message,
            providerMode,
            smsParts,
            cost: zero,
          });
        }
        return { ok: false, message, providerMode, smsParts, cost: zero };
      }

      const result = await sendTestSms(toTesterAccount(gateway), params.mobile, params.message);
      if (!params.skipLog) {
        await writeSmsLogSafe({
          shopId: params.shopId,
          orderId: params.orderId,
          event: params.event,
          title: params.title,
          mobile: params.mobile,
          message: params.message,
          status: result.ok ? "sent" : "failed",
          errorMessage: result.ok ? null : result.message,
          providerMode,
          smsParts,
          cost: zero,
        });
      }
      return {
        ok: result.ok,
        message: result.message,
        providerMode,
        smsParts,
        cost: zero,
      };
    }

    // platform_sms mode (strict: never fall back to shop BYO gateway)
    const platform = params.preloadedPlatformConfig ?? (await getPlatformConfig());
    if (!platform || !isPlatformSmsReady(platform)) {
      const message = "Platform SMS service is currently unavailable.";
      if (!params.skipLog) {
        await writeSmsLogSafe({
          shopId: params.shopId,
          orderId: params.orderId,
          event: params.event,
          title: params.title,
          mobile: params.mobile,
          message: params.message,
          status: "failed",
          errorMessage: message,
          providerMode,
          smsParts,
          cost: zero,
        });
      }
      return { ok: false, message, providerMode, smsParts, cost: zero };
    }

    const cost = computeSmsCost(smsParts, platform.smsRatePerPart);

    const reserved = await prisma.shop.updateMany({
      where: { id: params.shopId, smsBalance: { gte: cost } },
      data: { smsBalance: { decrement: cost } },
    });

    if (reserved.count !== 1) {
      const message = "Insufficient SMS balance.";
      if (!params.skipLog) {
        await writeSmsLogSafe({
          shopId: params.shopId,
          orderId: params.orderId,
          event: params.event,
          title: params.title,
          mobile: params.mobile,
          message: params.message,
          status: "failed",
          errorMessage: message,
          providerMode,
          smsParts,
          cost: zero,
        });
      }
      return { ok: false, message, providerMode, smsParts, cost: zero };
    }

    let result: { ok: boolean; message: string };
    try {
      result = await sendTestSms(toTesterAccount(platform), params.mobile, params.message);
    } catch (sendError) {
      // Unexpected throw from tester; refund and report failure.
      try {
        await prisma.shop.update({
          where: { id: params.shopId },
          data: { smsBalance: { increment: cost } },
        });
      } catch (refundErr) {
        console.error("CRITICAL SMS refund failed:", {
          shopId: params.shopId,
          cost: cost.toString(),
          refundErr,
        });
      }
      const message =
        sendError instanceof Error ? sendError.message : "SMS send failed unexpectedly.";
      if (!params.skipLog) {
        await writeSmsLogSafe({
          shopId: params.shopId,
          orderId: params.orderId,
          event: params.event,
          title: params.title,
          mobile: params.mobile,
          message: params.message,
          status: "failed",
          errorMessage: message,
          providerMode,
          smsParts,
          cost: zero,
        });
      }
      return { ok: false, message, providerMode, smsParts, cost: zero };
    }

    if (!result.ok) {
      try {
        await prisma.shop.update({
          where: { id: params.shopId },
          data: { smsBalance: { increment: cost } },
        });
      } catch (refundErr) {
        console.error("CRITICAL SMS refund failed:", {
          shopId: params.shopId,
          cost: cost.toString(),
          refundErr,
        });
      }
      if (!params.skipLog) {
        await writeSmsLogSafe({
          shopId: params.shopId,
          orderId: params.orderId,
          event: params.event,
          title: params.title,
          mobile: params.mobile,
          message: params.message,
          status: "failed",
          errorMessage: result.message,
          providerMode,
          smsParts,
          cost: zero,
        });
      }
      return {
        ok: false,
        message: result.message,
        providerMode,
        smsParts,
        cost: zero,
      };
    }

    if (!params.skipLog) {
      await writeSmsLogSafe({
        shopId: params.shopId,
        orderId: params.orderId,
        event: params.event,
        title: params.title,
        mobile: params.mobile,
        message: params.message,
        status: "sent",
        errorMessage: null,
        providerMode,
        smsParts,
        cost,
      });
    }

    return {
      ok: true,
      message: result.message,
      providerMode,
      smsParts,
      cost,
    };
  } catch (error) {
    console.error("sendShopSms failed:", error);
    // If we got here unexpectedly before a known reserve path, no refund.
    // (Reserve+send/refund paths are handled above.)
    const message =
      error instanceof Error ? error.message : "SMS dispatch failed unexpectedly.";
    if (!params.skipLog) {
      await writeSmsLogSafe({
        shopId: params.shopId,
        orderId: params.orderId,
        event: params.event,
        title: params.title,
        mobile: params.mobile,
        message: params.message,
        status: "failed",
        errorMessage: message,
        providerMode: "own_gateway",
        smsParts,
        cost: new Prisma.Decimal(0),
      }).catch(() => undefined);
    }
    return {
      ok: false,
      message,
      providerMode: "own_gateway",
      smsParts,
      cost: new Prisma.Decimal(0),
    };
  }
}
