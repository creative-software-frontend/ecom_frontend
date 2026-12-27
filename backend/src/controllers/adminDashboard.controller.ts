import type { Request, Response } from "express";
import { hasPermission } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";

const LOW_STOCK_THRESHOLD = 5;
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function toDhakaDateKey(date: Date): string {
  return new Date(date.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

function startOfDhakaDay(date: Date): Date {
  const key = toDhakaDateKey(date);
  return new Date(`${key}T00:00:00.000+06:00`);
}

function startOfDhakaMonth(date: Date): Date {
  const key = toDhakaDateKey(date);
  const monthKey = `${key.slice(0, 7)}-01`;
  return new Date(`${monthKey}T00:00:00.000+06:00`);
}

function dhakaWeekdayName(dateKey: string): string {
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
  return dayNames[new Date(`${dateKey}T00:00:00Z`).getUTCDay()] ?? "Sun";
}

function shiftDhakaDateKey(key: string, days: number): string {
  const shifted = new Date(new Date(`${key}T00:00:00.000Z`).getTime() + days * DAY_MS);
  return shifted.toISOString().slice(0, 10);
}

function formatRelativeTime(date: Date, now: Date): string {
  const ms = now.getTime() - date.getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function formatDateRange(start: Date, end: Date): string {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Dhaka",
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export async function getDashboard(req: Request, res: Response) {
  const shopId = req.user?.shopId;
  if (!shopId) {
    return res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins must use /api/admin/super/dashboard.",
    });
  }
  try {
    const now = new Date();

    // আজকের শুরু (Asia/Dhaka)
    const startOfToday = startOfDhakaDay(now);

    // গতকালের শুরু
    const startOfYesterday = new Date(startOfToday.getTime() - DAY_MS);

    // এই মাসের শুরু (Dhaka month)
    const startOfMonth = startOfDhakaMonth(now);

    // ৭ দিন আগে (including today = 6 days before startOfToday)
    const sevenDaysAgo = new Date(startOfToday.getTime() - 6 * DAY_MS);
    const todayKey = toDhakaDateKey(now);

    // Badge-style permission gating: do not lock staff out of the dashboard,
    // but omit data they cannot read (same pattern as adminSidebarStats).
    const canReadOrders = hasPermission(req.permissions, "orders", "read");
    const canReadProducts = hasPermission(req.permissions, "products", "read");

    const [
      todayOrders,
      yesterdayCount,
      pendingCount,
      oldestPending,
      deliveredAgg,
      lowStockCount,
      lowStockTop,
      pendingList,
      recentOrders,
      shippedOrders,
    ] = await Promise.all([
      canReadOrders
        ? prisma.order.findMany({
            where: { shopId, createdAt: { gte: startOfToday } },
            select: { paymentMethod: true },
          })
        : Promise.resolve([]),
      canReadOrders
        ? prisma.order.count({
            where: {
              shopId,
              createdAt: { gte: startOfYesterday, lt: startOfToday },
            },
          })
        : Promise.resolve(0),
      canReadOrders
        ? prisma.order.count({ where: { shopId, status: "pending" } })
        : Promise.resolve(0),
      canReadOrders
        ? prisma.order.findFirst({
            where: { shopId, status: "pending" },
            orderBy: { createdAt: "asc" },
            select: { createdAt: true },
          })
        : Promise.resolve(null),
      canReadOrders
        ? prisma.order.aggregate({
            where: {
              shopId,
              status: "delivered",
              createdAt: { gte: startOfMonth },
            },
            _sum: { total: true },
            _count: { _all: true },
          })
        : Promise.resolve({ _sum: { total: 0 }, _count: { _all: 0 } }),
      canReadProducts
        ? prisma.product.count({
            where: {
              shopId,
              isActive: true,
              stockQuantity: { lt: LOW_STOCK_THRESHOLD },
            },
          })
        : Promise.resolve(0),
      canReadProducts
        ? prisma.product.findFirst({
            where: {
              shopId,
              isActive: true,
              stockQuantity: { lt: LOW_STOCK_THRESHOLD },
            },
            select: { name: true, stockQuantity: true },
            orderBy: { stockQuantity: "asc" },
          })
        : Promise.resolve(null),
      canReadOrders
        ? prisma.order.findMany({
            where: { shopId, status: "pending" },
            orderBy: { createdAt: "asc" },
            take: 5,
            include: {
              items: {
                include: { product: { select: { name: true } } },
              },
            },
          })
        : Promise.resolve([]),
      canReadOrders
        ? prisma.order.findMany({
            where: { shopId, createdAt: { gte: sevenDaysAgo } },
            select: { createdAt: true, total: true },
          })
        : Promise.resolve([]),
      canReadOrders
        ? prisma.order.findMany({
            where: { shopId, status: "shipped" },
            select: {
              deliveryArea: true,
              total: true,
              advance: true,
              paymentStatus: true,
            },
          })
        : Promise.resolve([]),
    ]);

    // আজকের payment method breakdown
    let cod = 0;
    let bkash = 0;
    for (const o of todayOrders) {
      const method = o.paymentMethod.toLowerCase();
      if (method === "cod") cod += 1;
      else if (method.includes("bkash")) bkash += 1;
      // other online methods intentionally not lumped into bkash (frontend contract keeps bkash/cod)
    }
    const todayCount = todayOrders.length;
    const changeValue = todayCount - yesterdayCount;
    const change = !canReadOrders
      ? "No access"
      : changeValue === 0
        ? "No change vs yesterday"
        : changeValue > 0
          ? `+${changeValue} vs yesterday`
          : `${changeValue} vs yesterday`;

    // সবচেয়ে পুরনো pending
    let oldestTime = canReadOrders ? "No pending orders" : "No access";
    if (oldestPending) {
      oldestTime = formatRelativeTime(oldestPending.createdAt, now);
    }

    // সাপ্তাহিক চার্ট (Dhaka calendar days)
    const dayMap = new Map<string, number>();
    for (let i = 0; i < 7; i++) {
      dayMap.set(shiftDhakaDateKey(toDhakaDateKey(sevenDaysAgo), i), 0);
    }
    let totalValue = 0;
    for (const o of recentOrders) {
      const key = toDhakaDateKey(new Date(o.createdAt));
      if (dayMap.has(key)) {
        dayMap.set(key, (dayMap.get(key) ?? 0) + 1);
      }
      totalValue += o.total;
    }
    const days = Array.from(dayMap.entries()).map(([key, count]) => ({
      day: dhakaWeekdayName(key),
      count,
      active: key === todayKey,
    }));
    const totalOrders = recentOrders.length;
    const dailyAverage =
      totalOrders > 0 ? Number((totalOrders / 7).toFixed(1)) : 0;

    // কুরিয়ার সারাংশ (shipped অর্ডার থেকে derive করা)
    let insideDhaka = 0;
    let outsideDhaka = 0;
    let totalCod = 0;
    for (const o of shippedOrders) {
      const area = o.deliveryArea.toLowerCase();
      if (area.includes("inside")) insideDhaka += 1;
      else outsideDhaka += 1;
      const paymentStatus = o.paymentStatus.toLowerCase();
      if (paymentStatus !== "paid") {
        totalCod += Math.max(0, o.total - (o.advance ?? 0));
      }
    }

    const deliveredAmount = deliveredAgg._sum.total ?? 0;
    const deliveredCount = deliveredAgg._count._all;
    const avgPerOrder =
      deliveredCount > 0 ? Math.round(deliveredAmount / deliveredCount) : 0;

    return res.status(200).json({
      success: true,
      data: {
        metrics: {
          newOrdersToday: { count: todayCount, change, cod, bkash },
          waitingConfirmation: { count: pendingCount, oldestTime },
          deliveredRevenueMonth: {
            amount: deliveredAmount,
            parcelCount: deliveredCount,
            avgPerOrder,
          },
          lowStockProducts: {
            count: lowStockCount,
            alertText: !canReadProducts
              ? "No access"
              : lowStockTop
                ? `${lowStockTop.name} (${lowStockTop.stockQuantity} left)`
                : "All products well-stocked",
          },
        },
        pendingVerificationOrders: pendingList.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          placedTime: formatRelativeTime(new Date(o.createdAt), now),
          customerName: o.customerName,
          customerPhone: o.customerPhone,
          deliveryArea: o.deliveryArea,
          itemSummary: o.items
            .map((i) => `${i.product.name} × ${i.quantity}`)
            .join(", "),
        })),
        weeklyChart: {
          days,
          totalOrders,
          totalValue,
          dailyAverage,
          dateRange: formatDateRange(sevenDaysAgo, now),
        },
        courierSummary: {
          readyForPickup: shippedOrders.length,
          insideDhaka,
          outsideDhaka,
          totalCod,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching dashboard:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
