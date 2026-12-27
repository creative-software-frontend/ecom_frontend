import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { parseId } from "../lib/parseId.js";
import {
  SHOP_AUDIT_ACTIONS,
  USER_AUDIT_ACTIONS,
} from "../lib/auditLog.js";

type AuditCategoryFilter = "all" | "shop" | "user";

/* Dhaka is UTC+6 year-round. Date-only filters follow the same convention as
   orders/reports: "YYYY-MM-DD" means the Dhaka calendar day. */
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function isAuditCategoryFilter(value: string): value is AuditCategoryFilter {
  return value === "all" || value === "shop" || value === "user";
}

/**
 * Parses an audit date filter. Date-only values are expanded to the Dhaka
 * day boundaries (start 00:00:00.000, end 23:59:59.999); full ISO timestamps
 * are parsed as-is. Returns null for invalid or impossible dates.
 */
function parseAuditDate(
  value: string,
  boundary: "start" | "end",
): Date | null {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const utcStart = Date.UTC(year, month - 1, day);
    const check = new Date(utcStart);
    // Reject calendar rollovers such as 2026-02-31.
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    const dhakaStart = utcStart - DHAKA_OFFSET_MS;
    return new Date(
      boundary === "end" ? dhakaStart + DAY_MS - 1 : dhakaStart,
    );
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Applies the activity category without clobbering an explicit action filter.
 * When both are supplied, the action is intersected with the category, so
 * `category=user&action=order.create` yields no rows instead of widening to
 * every user action.
 */
function applyCategoryAction(
  where: Prisma.AuditLogWhereInput,
  category: AuditCategoryFilter,
  action: string | undefined,
): Prisma.AuditLogWhereInput {
  if (category === "all") {
    return action ? { ...where, action } : where;
  }

  const scope =
    category === "user" ? USER_AUDIT_ACTIONS : SHOP_AUDIT_ACTIONS;
  const actions = action
    ? scope.filter((item) => item === action)
    : [...scope];
  return { ...where, action: { in: actions } };
}

export async function listAuditLogs(req: Request, res: Response) {
  const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
  const limit = Math.min(
    200,
    Math.max(1, parseInt(String(req.query.limit ?? "50"), 10) || 50),
  );

  const categoryRaw =
    typeof req.query.category === "string"
      ? req.query.category.trim()
      : "all";
  if (!isAuditCategoryFilter(categoryRaw)) {
    return res.status(422).json({
      success: false,
      message: "Invalid activity category",
    });
  }
  const category = categoryRaw;

  const actionFilter =
    typeof req.query.action === "string" ? req.query.action.trim() : "";

  const dateFromRaw =
    typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
  const dateToRaw =
    typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : "";

  let dateFrom: Date | undefined;
  let dateTo: Date | undefined;

  if (dateFromRaw) {
    const parsed = parseAuditDate(dateFromRaw, "start");
    if (!parsed) {
      return res.status(422).json({
        success: false,
        message: "Invalid date filter",
      });
    }
    dateFrom = parsed;
  }
  if (dateToRaw) {
    const parsed = parseAuditDate(dateToRaw, "end");
    if (!parsed) {
      return res.status(422).json({
        success: false,
        message: "Invalid date filter",
      });
    }
    dateTo = parsed;
  }
  if (dateFrom && dateTo && dateFrom.getTime() > dateTo.getTime()) {
    return res.status(422).json({
      success: false,
      message: "Invalid date range",
    });
  }

  const baseWhere: Prisma.AuditLogWhereInput = {};
  const search =
    typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (search) {
    baseWhere.OR = [
      { action: { contains: search } },
      { entityType: { contains: search } },
      { entityId: { contains: search } },
      { ipAddress: { contains: search } },
      { user: { is: { name: { contains: search } } } },
      { user: { is: { email: { contains: search } } } },
      { shop: { is: { name: { contains: search } } } },
      { shop: { is: { slug: { contains: search } } } },
    ];
  }
  if (typeof req.query.userId === "string") {
    const userId = parseId(req.query.userId);
    if (userId === null) {
      return res.status(422).json({
        success: false,
        message: "Invalid user ID",
      });
    }
    baseWhere.userId = userId;
  }
  if (typeof req.query.shopId === "string") {
    const shopId = parseId(req.query.shopId);
    if (shopId === null) {
      return res.status(422).json({
        success: false,
        message: "Invalid shop ID",
      });
    }
    baseWhere.shopId = shopId;
  }
  if (dateFrom || dateTo) {
    baseWhere.createdAt = {
      ...(dateFrom ? { gte: dateFrom } : {}),
      ...(dateTo ? { lte: dateTo } : {}),
    };
  }

  const where = applyCategoryAction(
    baseWhere,
    category,
    actionFilter || undefined,
  );

  try {
    const [items, allCount, shopCount, userCount] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, name: true, email: true } },
          shop: { select: { id: true, name: true, slug: true } },
        },
      }),
      prisma.auditLog.count({
        where: applyCategoryAction(baseWhere, "all", actionFilter || undefined),
      }),
      prisma.auditLog.count({
        where: applyCategoryAction(baseWhere, "shop", actionFilter || undefined),
      }),
      prisma.auditLog.count({
        where: applyCategoryAction(baseWhere, "user", actionFilter || undefined),
      }),
    ]);

    const total =
      category === "all"
        ? allCount
        : category === "shop"
          ? shopCount
          : userCount;

    return res.json({
      success: true,
      data: {
        items: items.map((l) => ({
          id: l.id,
          action: l.action,
          entityType: l.entityType,
          entityId: l.entityId,
          metadata: l.metadata,
          ipAddress: l.ipAddress,
          userAgent: l.userAgent,
          createdAt: l.createdAt,
          user: l.user,
          shop: l.shop,
        })),
        page,
        limit,
        total,
        tabCounts: {
          all: allCount,
          shop: shopCount,
          user: userCount,
        },
      },
    });
  } catch (error) {
    console.error("listAuditLogs failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/**
 * Filter options for the audit toolbar. Returns every platform and shop user
 * (independent of the paginated /users table) plus all shops and the known
 * audit actions. Only safe display fields are selected.
 */
export async function listAuditFilterOptions(_req: Request, res: Response) {
  try {
    const [users, shops] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          shopId: true,
          role: { select: { name: true } },
          shop: { select: { name: true } },
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      prisma.shop.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return res.json({
      success: true,
      data: {
        users: users.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          roleName: user.role.name,
          shopId: user.shopId,
          shopName: user.shop?.name ?? null,
        })),
        shops,
        actions: [...USER_AUDIT_ACTIONS, ...SHOP_AUDIT_ACTIONS].sort(),
      },
    });
  } catch (error) {
    console.error("listAuditFilterOptions failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
