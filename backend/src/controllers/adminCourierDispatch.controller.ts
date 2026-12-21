import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import {
  dispatchSteadfastBulk,
  ensurePathaoAccessToken,
  fetchCourierAreas,
  fetchCourierCities,
  fetchCourierZones,
  dispatchToCourier,
  type DispatchOrder,
  type DispatchResult,
} from "../lib/courierDispatcher.js";
import { sanitizeMessage } from "../lib/courierTester.js";
import { dispatchOrderStatusSms } from "../lib/orderSms.js";
import { prisma } from "../lib/prisma.js";
import { parseId } from "../lib/parseId.js";
import { sendValidationError } from "../lib/validation.js";
import type { CourierSlug } from "../schemas/courierAccount.schema.js";
import {
  bulkDispatchSchema,
  courierAreasQuerySchema,
  courierZonesQuerySchema,
  dispatchOrderSchema,
  type DispatchOrderInput,
} from "../schemas/courierDispatch.schema.js";
import { fetchOrderDetail } from "./adminOrder.controller.js";

/* ================================================================
   Shop-scoped courier dispatch endpoints. Super admins have no
   shopId and are rejected before any data access (403).
   ================================================================ */

type CourierAccountRow = NonNullable<
  Awaited<ReturnType<typeof prisma.courierAccount.findUnique>>
>;

async function loadDispatchableOrder(id: number, shopId: number) {
  return prisma.order.findFirst({
    where: { id, shopId },
    include: {
      items: { include: { product: { select: { name: true } } } },
      shipments: {
        where: { consignmentId: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });
}

type DispatchableOrder = NonNullable<
  Awaited<ReturnType<typeof loadDispatchableOrder>>
>;

const FINAL_STATUSES = new Set(["delivered", "returned", "cancelled"]);

const inFlightOrderKeys = new Set<string>();

function makeDispatchLockKey(shopId: number, orderId: number): string {
  return `${shopId}:${orderId}`;
}

function acquireDispatchLock(key: string): boolean {
  if (inFlightOrderKeys.has(key)) return false;
  inFlightOrderKeys.add(key);
  return true;
}

function releaseDispatchLock(key: string): void {
  inFlightOrderKeys.delete(key);
}

const PENDING_MESSAGE =
  "Order is pending. Confirm the order before dispatching to courier.";
const PENDING_FIELD_ERROR = "Pending order requires confirmation first.";
const ACTIVE_SHIPMENT_MESSAGE = "Order already has an active courier shipment.";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message: "Shop-scoped endpoint. Super admins cannot dispatch courier orders here.",
    });
    return null;
  }
  return shopId;
}

function present(value: string | null): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function hasRequiredCredentials(
  slug: CourierSlug,
  account: CourierAccountRow,
): boolean {
  switch (slug) {
    case "steadfast":
      return present(account.apiKey) && present(account.secretKey);
    case "pathao":
      return (
        present(account.clientId) &&
        present(account.clientSecret) &&
        present(account.username) &&
        present(account.password) &&
        present(account.storeId)
      );
    case "redx":
      return present(account.storeId) && present(account.accessToken);
    case "carrybee":
      return (
        present(account.clientId) &&
        present(account.clientSecret) &&
        present(account.storeId) &&
        present(account.clientContext)
      );
  }
}

function isCourierSlug(value: string): value is CourierSlug {
  return (
    value === "steadfast" ||
    value === "pathao" ||
    value === "redx" ||
    value === "carrybee"
  );
}

function locationSlug(
  res: Response,
  raw: unknown,
  allowed: readonly CourierSlug[],
): CourierSlug | null {
  const value = typeof raw === "string" ? raw : "";
  if (!isCourierSlug(value) || !allowed.includes(value)) {
    res.status(404).json({
      success: false,
      message: "Location lookup is not available for this courier.",
    });
    return null;
  }
  return value;
}

function notConfigured(res: Response, slug: CourierSlug) {
  return res.status(422).json({
    success: false,
    message: `Configure and enable ${slug} credentials before using this endpoint.`,
  });
}

async function findUsableAccount(shopId: number, slug: CourierSlug) {
  const account = await prisma.courierAccount.findUnique({
    where: { shopId_slug: { shopId, slug } },
  });
  if (!account || !account.enabled || !hasRequiredCredentials(slug, account)) {
    return null;
  }
  return account;
}

async function persistRefreshedToken(
  account: CourierAccountRow,
  encryptedAccessToken: string | null | undefined,
) {
  if (!encryptedAccessToken) return;
  await prisma.courierAccount.update({
    where: { id: account.id },
    data: { accessToken: encryptedAccessToken },
  });
}

async function confirmPendingOrder(
  req: Request,
  order: DispatchableOrder,
  shopId: number,
): Promise<boolean> {
  const updated = await prisma.order.updateMany({
    where: { id: order.id, shopId, status: "pending" },
    data: { status: "confirmed" },
  });
  if (updated.count !== 1) return false;

  void logAudit({
    req,
    action: "order.status_update",
    entityType: "order",
    entityId: order.id,
    metadata: {
      previousStatus: "pending",
      status: "confirmed",
      source: "courier_dispatch",
    },
    targetShopId: shopId,
  });

  void dispatchOrderStatusSms({
    shopId,
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: "confirmed",
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    total: order.total,
    productNames: order.items
      .map((item) => item.product.name)
      .filter((name): name is string => typeof name === "string"),
    trackingCode: order.shipments[0]?.trackingCode ?? null,
  });

  return true;
}

type DispatchPayload = {
  courierSlug: CourierSlug;
  cityId?: number;
  zoneId?: number;
  areaId?: number;
  areaName?: string;
};

type BulkResultItem = {
  orderId: number;
  orderNumber: string;
  ok: boolean;
  consignmentId?: string | null;
  trackingCode?: string | null;
  error?: string;
};

type DispatchOutcome = {
  ok: boolean;
  message: string;
  shipment: Awaited<ReturnType<typeof prisma.courierShipment.create>>;
  consignmentId: string | null;
  trackingCode: string | null;
};

function toDispatchOrder(order: DispatchableOrder): DispatchOrder {
  return {
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerAddress: order.customerAddress,
    notes: order.notes,
    courierNote: order.courierNote,
    total: order.total,
    advance: order.advance,
    paymentStatus: order.paymentStatus,
    items: order.items,
  };
}

/** Bounded worker pool — no more than `limit` upstream calls at once. */
async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      const item = items[index];
      if (item === undefined) continue;
      results[index] = await worker(item);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run()),
  );
  return results;
}

/** Persists one attempt (single or bulk) and audits the outcome. */
async function persistDispatchResult({
  req,
  shopId,
  order,
  account,
  payload,
  result,
}: {
  req: Request;
  shopId: number;
  order: DispatchableOrder;
  account: CourierAccountRow;
  payload: DispatchPayload;
  result: DispatchResult;
}): Promise<DispatchOutcome> {
  const shipment = await prisma.courierShipment.create({
    data: {
      orderId: order.id,
      shopId,
      courierSlug: payload.courierSlug,
      isSandbox: account.isSandbox,
      consignmentId: result.consignmentId,
      trackingCode: result.trackingCode,
      courierStatus: result.courierStatus,
      deliveryFee: result.deliveryFee,
      // Auto-resolved Carrybee locations are returned by the dispatcher.
      cityId: result.cityId ?? payload.cityId ?? null,
      zoneId: result.zoneId ?? payload.zoneId ?? null,
      areaId: result.areaId ?? payload.areaId ?? null,
      areaName: payload.areaName ?? null,
      errorMessage: result.ok
        ? null
        : sanitizeMessage(result.message).slice(0, 255) || "Dispatch failed.",
      rawResponse: result.rawResponse ?? Prisma.DbNull,
      dispatchedAt: result.ok ? new Date() : null,
    },
  });

  if (result.ok) {
    // Per Decision 4: keep the current order status; only assign the courier.
    await prisma.order.update({
      where: { id: order.id, shopId },
      data: { courier: payload.courierSlug },
    });
  }

  void logAudit({
    req,
    action: "order.courier_dispatch",
    entityType: "courier_shipment",
    entityId: shipment.id,
    metadata: {
      orderId: order.id,
      orderNumber: order.orderNumber,
      courierSlug: payload.courierSlug,
      isSandbox: account.isSandbox,
      ok: result.ok,
    },
    targetShopId: shopId,
  });

  return {
    ok: result.ok,
    message: result.message,
    shipment,
    consignmentId: result.consignmentId,
    trackingCode: result.trackingCode,
  };
}

function bulkItemFromOutcome(
  order: DispatchableOrder,
  outcome: DispatchOutcome,
): BulkResultItem {
  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    ok: outcome.ok,
    ...(outcome.ok
      ? {
          ...(outcome.consignmentId
            ? { consignmentId: outcome.consignmentId }
            : {}),
          ...(outcome.trackingCode ? { trackingCode: outcome.trackingCode } : {}),
        }
      : { error: outcome.message }),
  };
}

/** Runs the external call, persists the attempt and audits the outcome. */
async function dispatchPreparedOrder({
  req,
  shopId,
  order,
  account,
  payload,
}: {
  req: Request;
  shopId: number;
  order: DispatchableOrder;
  account: CourierAccountRow;
  payload: DispatchOrderInput;
}) {
  if (order.status === "pending" && payload.confirmFirst) {
    const confirmed = await confirmPendingOrder(req, order, shopId);
    if (!confirmed) {
      return {
        ok: false,
        message: "Order status changed. Please retry the dispatch.",
        shipment: null,
      };
    }
    order.status = "confirmed";
  }

  const result = await dispatchToCourier(
    account,
    toDispatchOrder(order),
    payload,
  );
  await persistRefreshedToken(account, result.encryptedAccessToken);
  return persistDispatchResult({ req, shopId, order, account, payload, result });
}

/* ---------------------------------------------------------------- */
/* Location lookups                                                 */
/* ---------------------------------------------------------------- */

export async function getCourierCities(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const slug = locationSlug(res, req.params.slug, ["pathao", "carrybee"]);
  if (slug === null) return;

  try {
    const account = await findUsableAccount(shopId, slug);
    if (!account) return notConfigured(res, slug);

    const result = await fetchCourierCities(account);
    await persistRefreshedToken(account, result.encryptedAccessToken);
    if (!result.ok) {
      return res.status(422).json({ success: false, message: result.message });
    }
    return res.json({ success: true, data: result.options });
  } catch (error) {
    console.error("Error loading courier cities:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
}

export async function getCourierZones(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const slug = locationSlug(res, req.params.slug, ["pathao", "carrybee"]);
  if (slug === null) return;

  const parsed = courierZonesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const account = await findUsableAccount(shopId, slug);
    if (!account) return notConfigured(res, slug);

    const result = await fetchCourierZones(account, parsed.data.cityId);
    await persistRefreshedToken(account, result.encryptedAccessToken);
    if (!result.ok) {
      return res.status(422).json({ success: false, message: result.message });
    }
    return res.json({ success: true, data: result.options });
  } catch (error) {
    console.error("Error loading courier zones:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
}

export async function getCourierAreas(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const slug = locationSlug(res, req.params.slug, ["pathao", "carrybee", "redx"]);
  if (slug === null) return;

  const parsed = courierAreasQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { cityId, zoneId } = parsed.data;
  if (slug === "pathao" && !zoneId) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: { zoneId: "Zone is required for Pathao." },
    });
  }
  if (slug === "carrybee" && (!cityId || !zoneId)) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: {
        ...(!cityId ? { cityId: "City is required for Carrybee." } : {}),
        ...(!zoneId ? { zoneId: "Zone is required for Carrybee." } : {}),
      },
    });
  }

  try {
    const account = await findUsableAccount(shopId, slug);
    if (!account) return notConfigured(res, slug);

    const result = await fetchCourierAreas(account, { cityId, zoneId });
    await persistRefreshedToken(account, result.encryptedAccessToken);
    if (!result.ok) {
      return res.status(422).json({ success: false, message: result.message });
    }
    return res.json({ success: true, data: result.options });
  } catch (error) {
    console.error("Error loading courier areas:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
}

/* ---------------------------------------------------------------- */
/* Dispatch endpoints                                               */
/* ---------------------------------------------------------------- */

export async function dispatchSingleOrder(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  try {
    const order = await loadDispatchableOrder(id, shopId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    if (FINAL_STATUSES.has(order.status)) {
      return res.status(422).json({
        success: false,
        message: "Order is in a final status and cannot be dispatched.",
      });
    }
    if (order.shipments.length > 0) {
      return res
        .status(409)
        .json({ success: false, message: ACTIVE_SHIPMENT_MESSAGE });
    }

    const parsed = dispatchOrderSchema.safeParse(req.body);
    if (!parsed.success) return sendValidationError(res, parsed.error);

    if (order.status === "pending" && !parsed.data.confirmFirst) {
      return res.status(422).json({
        success: false,
        message: PENDING_MESSAGE,
        errors: { confirmFirst: PENDING_FIELD_ERROR },
      });
    }

    const account = await findUsableAccount(shopId, parsed.data.courierSlug);
    if (!account) return notConfigured(res, parsed.data.courierSlug);

    const lockKey = makeDispatchLockKey(shopId, id);
    if (!acquireDispatchLock(lockKey)) {
      return res.status(409).json({
        success: false,
        message: "Dispatch already in progress for this order.",
      });
    }

    try {
      const outcome = await dispatchPreparedOrder({
        req,
        shopId,
        order,
        account,
        payload: parsed.data,
      });
      if (!outcome.shipment) {
        return res.status(409).json({
          success: false,
          message: outcome.message,
        });
      }
      if (!outcome.ok) {
        return res.status(422).json({
          success: false,
          message: outcome.message,
          data: { shipment: outcome.shipment },
        });
      }

      const updated = await fetchOrderDetail(id, shopId);
      return res.status(201).json({
        success: true,
        data: { shipment: outcome.shipment, order: updated },
      });
    } finally {
      releaseDispatchLock(lockKey);
    }
  } catch (error) {
    console.error("Error dispatching order to courier:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
}

export async function bulkDispatchOrders(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = bulkDispatchSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const orderIds = [...new Set(parsed.data.orderIds)];
  const slug: CourierSlug = parsed.data.courierSlug;

  try {
    const orders = await prisma.order.findMany({
      where: { id: { in: orderIds }, shopId },
      include: {
        items: { include: { product: { select: { name: true } } } },
        shipments: {
          where: { consignmentId: { not: null } },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    const byId = new Map(orders.map((order) => [order.id, order]));
    const results: BulkResultItem[] = [];
    const eligible: DispatchableOrder[] = [];

    // Separate ineligible orders first, so confirmation checks only apply
    // to orders that can actually be dispatched.
    for (const orderId of orderIds) {
      const order = byId.get(orderId);
      if (!order) {
        results.push({
          orderId,
          orderNumber: "#" + orderId,
          ok: false,
          error: "Order not found",
        });
        continue;
      }
      if (FINAL_STATUSES.has(order.status)) {
        results.push({
          orderId,
          orderNumber: order.orderNumber,
          ok: false,
          error: "Order is in a final status and cannot be dispatched.",
        });
        continue;
      }
      if (order.shipments.length > 0) {
        results.push({
          orderId,
          orderNumber: order.orderNumber,
          ok: false,
          error: ACTIVE_SHIPMENT_MESSAGE,
        });
        continue;
      }
      eligible.push(order);
    }

    if (
      !parsed.data.confirmFirst &&
      eligible.some((order) => order.status === "pending")
    ) {
      return res.status(422).json({
        success: false,
        message: PENDING_MESSAGE,
        errors: { confirmFirst: PENDING_FIELD_ERROR },
      });
    }

    const account = await findUsableAccount(shopId, slug);
    if (!account) return notConfigured(res, slug);

    const lockedKeys: string[] = [];
    try {
      let dispatchable: DispatchableOrder[] = [];
      for (const order of eligible) {
        const lockKey = makeDispatchLockKey(shopId, order.id);
        if (!acquireDispatchLock(lockKey)) {
          results.push({
            orderId: order.id,
            orderNumber: order.orderNumber,
            ok: false,
            error: "Dispatch already in progress for this order.",
          });
          continue;
        }
        lockedKeys.push(lockKey);
        dispatchable.push(order);
      }

      // Confirm pending orders before any external courier API call.
      for (const order of dispatchable) {
        if (order.status !== "pending") continue;
        const confirmed = await confirmPendingOrder(req, order, shopId);
        if (!confirmed) {
          results.push({
            orderId: order.id,
            orderNumber: order.orderNumber,
            ok: false,
            error: "Order status changed. Please retry the dispatch.",
          });
          // mark as no-longer dispatchable by leaving status pending
          order.status = "pending";
          continue;
        }
        order.status = "confirmed";
      }

      dispatchable = dispatchable.filter((order) => order.status !== "pending");

      if (slug === "steadfast") {
        // Native bulk: one request for the whole eligible batch.
        const bulkResults = await dispatchSteadfastBulk(
          account,
          dispatchable.map((order) => ({
            order: toDispatchOrder(order),
            params: parsed.data,
          })),
        );
        for (const [index, order] of dispatchable.entries()) {
          const result = bulkResults[index];
          if (!result) continue;
          const outcome = await persistDispatchResult({
            req,
            shopId,
            order,
            account,
            payload: parsed.data,
            result,
          });
          results.push(bulkItemFromOutcome(order, outcome));
        }
      } else {
        if (slug === "pathao" && !account.accessToken) {
          // One token request up front; the workers below reuse the stored token.
          const prewarmed = await ensurePathaoAccessToken(account);
          await persistRefreshedToken(account, prewarmed.encryptedAccessToken);
          if (prewarmed.encryptedAccessToken) {
            account.accessToken = prewarmed.encryptedAccessToken;
          }
          if (!prewarmed.token) {
            const tokenFailure: DispatchResult = {
              ok: false,
              message: "Pathao access token is unavailable.",
              consignmentId: null,
              trackingCode: null,
              courierStatus: null,
              deliveryFee: null,
              rawResponse: null,
            };
            for (const order of dispatchable) {
              const outcome = await persistDispatchResult({
                req,
                shopId,
                order,
                account,
                payload: parsed.data,
                result: tokenFailure,
              });
              results.push(bulkItemFromOutcome(order, outcome));
            }
            dispatchable = [];
          }
        }

        if (dispatchable.length > 0) {
          const runOne = async (
            order: DispatchableOrder,
          ): Promise<BulkResultItem> => {
            const result = await dispatchToCourier(
              account,
              toDispatchOrder(order),
              parsed.data,
            );
            await persistRefreshedToken(account, result.encryptedAccessToken);
            if (result.encryptedAccessToken) {
              account.accessToken = result.encryptedAccessToken;
            }
            const outcome = await persistDispatchResult({
              req,
              shopId,
              order,
              account,
              payload: parsed.data,
              result,
            });
            return bulkItemFromOutcome(order, outcome);
          };

          if (slug === "pathao" && dispatchable.length > 1) {
            const [first, ...rest] = dispatchable;
            if (first) {
              results.push(await runOne(first));
              if (rest.length > 0) {
                results.push(...(await mapWithConcurrency(rest, 5, runOne)));
              }
            }
          } else {
            results.push(...(await mapWithConcurrency(dispatchable, 5, runOne)));
          }
        }
      }
    } finally {
      for (const key of lockedKeys) releaseDispatchLock(key);
    }

    const succeededCount = results.filter((result) => result.ok).length;
    return res.json({
      success: true,
      data: {
        results,
        succeededCount,
        failedCount: results.length - succeededCount,
      },
    });
  } catch (error) {
    console.error("Error bulk dispatching orders:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
}
