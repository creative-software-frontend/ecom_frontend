import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  formatDhakaDayLabel,
  isValidSaleStatus,
  reportPeriodQuerySchema,
  resolveReportPeriod,
  toDhakaDateKey,
  topProductsQuerySchema,
} from "../schemas/shopReportsCustomers.schema.js";

/* ================================================================
   Shop Period Reports — all buckets use Asia/Dhaka (+06:00) days.
   Revenue/valid counts exclude cancelled and returned orders.
   ================================================================ */

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins must use /api/admin/super/reports.",
    });
    return null;
  }
  return shopId;
}

interface StatusCounts {
  pending: number;
  confirmed: number;
  shipped: number;
  delivered: number;
  returned: number;
  cancelled: number;
}

function emptyStatusCounts(): StatusCounts {
  return {
    pending: 0,
    confirmed: 0,
    shipped: 0,
    delivered: 0,
    returned: 0,
    cancelled: 0,
  };
}

export async function getReportSummary(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = reportPeriodQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  const { period, startDate, endDate } = resolveReportPeriod(parsed.data.period);

  try {
    const orders = await prisma.order.findMany({
      where: { shopId, createdAt: { gte: startDate } },
      select: {
        total: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
      },
    });

    const statusCounts = emptyStatusCounts();

    let totalOrders = 0;
    let validOrders = 0;
    let validRevenue = 0;
    let deliveredOrders = 0;
    let deliveredRevenue = 0;
    let codOrders = 0;
    let digitalOrders = 0;
    let paidRevenue = 0;
    let unpaidRevenue = 0;

    for (const order of orders) {
      totalOrders += 1;

      switch (order.status) {
        case "pending":
          statusCounts.pending += 1;
          break;
        case "confirmed":
          statusCounts.confirmed += 1;
          break;
        case "shipped":
          statusCounts.shipped += 1;
          break;
        case "delivered":
          statusCounts.delivered += 1;
          deliveredOrders += 1;
          break;
        case "returned":
          statusCounts.returned += 1;
          break;
        case "cancelled":
          statusCounts.cancelled += 1;
          break;
        default:
          break;
      }

      if (order.paymentMethod.toLowerCase() === "cod") {
        codOrders += 1;
      } else {
        digitalOrders += 1;
      }

      if (!isValidSaleStatus(order.status)) continue;

      validOrders += 1;
      validRevenue += order.total;

      if (order.status === "delivered") {
        deliveredRevenue += order.total;
      }

      if (order.paymentStatus === "paid") {
        paidRevenue += order.total;
      } else {
        unpaidRevenue += order.total;
      }
    }

    const avgOrderValue =
      validOrders > 0 ? Math.round(validRevenue / validOrders) : 0;

    return res.status(200).json({
      success: true,
      data: {
        period,
        startDate,
        endDate,
        totalOrders,
        validOrders,
        validRevenue,
        avgOrderValue,
        deliveredOrders,
        deliveredRevenue,
        statusCounts,
        paymentBreakdown: {
          codOrders,
          digitalOrders,
          paidRevenue,
          unpaidRevenue,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching shop report summary:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

interface TrendBucket {
  date: string;
  label: string;
  totalOrders: number;
  validOrders: number;
  revenue: number;
}

export async function getSalesTrend(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = reportPeriodQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  const { period, startDate, dayKeys } = resolveReportPeriod(
    parsed.data.period,
  );

  try {
    const orders = await prisma.order.findMany({
      where: { shopId, createdAt: { gte: startDate } },
      select: { total: true, status: true, createdAt: true },
    });

    // Continuous, zero-filled series — every Dhaka day in the period exists.
    const buckets = new Map<string, TrendBucket>();
    for (const date of dayKeys) {
      buckets.set(date, {
        date,
        label: formatDhakaDayLabel(date),
        totalOrders: 0,
        validOrders: 0,
        revenue: 0,
      });
    }

    for (const order of orders) {
      const bucket = buckets.get(toDhakaDateKey(order.createdAt));
      if (!bucket) continue;

      bucket.totalOrders += 1;
      if (isValidSaleStatus(order.status)) {
        bucket.validOrders += 1;
        bucket.revenue += order.total;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        period,
        items: dayKeys.map(
          (date) =>
            buckets.get(date) ?? {
              date,
              label: formatDhakaDayLabel(date),
              totalOrders: 0,
              validOrders: 0,
              revenue: 0,
            },
        ),
      },
    });
  } catch (error) {
    console.error("Error fetching shop sales trend:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

interface TopProductAggregate {
  productId: number;
  name: string;
  slug: string;
  images: Prisma.JsonValue;
  stockQuantity: number;
  quantitySold: number;
  revenue: number;
}

export async function getTopProducts(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = topProductsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  const { period, limit } = parsed.data;
  const { startDate } = resolveReportPeriod(period);

  try {
    const orderItems = await prisma.orderItem.findMany({
      where: {
        order: {
          shopId,
          createdAt: { gte: startDate },
          status: { notIn: ["cancelled", "returned"] },
        },
      },
      select: {
        productId: true,
        quantity: true,
        lineTotal: true,
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            images: true,
            stockQuantity: true,
          },
        },
      },
    });

    const grouped = new Map<number, TopProductAggregate>();

    for (const item of orderItems) {
      let entry = grouped.get(item.productId);
      if (!entry) {
        entry = {
          productId: item.productId,
          name: item.product.name,
          slug: item.product.slug,
          images: item.product.images,
          stockQuantity: item.product.stockQuantity,
          quantitySold: 0,
          revenue: 0,
        };
        grouped.set(item.productId, entry);
      }

      entry.quantitySold += item.quantity;
      entry.revenue += item.lineTotal;
    }

    const items = Array.from(grouped.values())
      .sort(
        (a, b) =>
          b.revenue - a.revenue || b.quantitySold - a.quantitySold,
      )
      .slice(0, limit);

    return res.status(200).json({
      success: true,
      data: { period, items },
    });
  } catch (error) {
    console.error("Error fetching shop top products:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
