import type { Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendPrismaError } from "../lib/prismaError.js";
import {
  expenseHeadInputSchema,
  expenseHeadListQuerySchema,
  expenseHeadUpdateSchema,
  expenseVoucherInputSchema,
  expenseVoucherListQuerySchema,
  formatExpenseValidationErrors,
} from "../schemas/expense.schema.js";

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot manage shop expenses here.",
    });
    return null;
  }
  return shopId;
}

function notFound(res: Response, entity: "Expense head" | "Expense voucher") {
  return res.status(404).json({ success: false, message: `${entity} not found.` });
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toAmount(value: Prisma.Decimal | number): number {
  return typeof value === "number" ? value : Number(value);
}

function normalizeTitle(title: string): string {
  return title.trim();
}

function handleHeadPrismaError(error: unknown, res: Response): Response | null {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return res.status(409).json({
      success: false,
      message: "An expense head with this title already exists.",
      errors: { title: "An expense head with this title already exists." },
    });
  }
  return sendPrismaError(error, res);
}

async function findHeadConflict(shopId: number, title: string, excludeId?: number) {
  return prisma.expenseHead.findFirst({
    where: {
      shopId,
      title: { equals: title },
      ...(excludeId !== undefined ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true },
  });
}

export async function listExpenseHeads(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = expenseHeadListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatExpenseValidationErrors(parsed.error),
    });
  }

  const q = parsed.data.q;
  const where: Prisma.ExpenseHeadWhereInput = {
    shopId,
    ...(q
      ? {
          OR: [
            { title: { contains: q } },
            { description: { contains: q } },
          ],
        }
      : {}),
  };

  try {
    const [rows, total] = await Promise.all([
      prisma.expenseHead.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { vouchers: true } } },
      }),
      prisma.expenseHead.count({ where }),
    ]);

    const items = rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      voucherCount: row._count.vouchers,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));

    return res.status(200).json({ success: true, data: { items, total } });
  } catch (error) {
    console.error("Error fetching expense heads:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function createExpenseHead(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = expenseHeadInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatExpenseValidationErrors(parsed.error),
    });
  }

  const title = normalizeTitle(parsed.data.title);
  const description = parsed.data.description ?? null;

  try {
    const conflict = await findHeadConflict(shopId, title);
    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "An expense head with this title already exists.",
        errors: { title: "An expense head with this title already exists." },
      });
    }

    const head = await prisma.expenseHead.create({
      data: { shopId, title, description },
    });

    void logAudit({
      req,
      action: "expense_head.create",
      entityType: "expense_head",
      entityId: head.id,
      targetShopId: shopId,
      metadata: { title: head.title },
    });

    return res.status(201).json({ success: true, data: head });
  } catch (error) {
    const handled = handleHeadPrismaError(error, res);
    if (handled) return handled;
    console.error("Error creating expense head:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateExpenseHead(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Expense head");

  const parsed = expenseHeadUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatExpenseValidationErrors(parsed.error),
    });
  }

  const title = normalizeTitle(parsed.data.title);
  const description = parsed.data.description ?? null;

  try {
    const existing = await prisma.expenseHead.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Expense head");

    const conflict = await findHeadConflict(shopId, title, id);
    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "An expense head with this title already exists.",
        errors: { title: "An expense head with this title already exists." },
      });
    }

    const head = await prisma.expenseHead.update({
      where: { id },
      data: { title, description },
    });

    void logAudit({
      req,
      action: "expense_head.update",
      entityType: "expense_head",
      entityId: head.id,
      targetShopId: shopId,
      metadata: { title: head.title },
    });

    return res.status(200).json({ success: true, data: head });
  } catch (error) {
    const handled = handleHeadPrismaError(error, res);
    if (handled) return handled;
    console.error("Error updating expense head:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteExpenseHead(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Expense head");

  try {
    const existing = await prisma.expenseHead.findFirst({
      where: { id, shopId },
      select: { id: true, title: true, _count: { select: { vouchers: true } } },
    });
    if (!existing) return notFound(res, "Expense head");

    if (existing._count.vouchers > 0) {
      return res.status(409).json({
        success: false,
        message:
          "This expense head has linked vouchers. Delete or reassign those vouchers first.",
      });
    }

    await prisma.expenseHead.delete({ where: { id } });

    void logAudit({
      req,
      action: "expense_head.delete",
      entityType: "expense_head",
      entityId: id,
      targetShopId: shopId,
      metadata: { title: existing.title },
    });

    return res.status(200).json({
      success: true,
      message: "Expense head deleted successfully.",
    });
  } catch (error) {
    const handled = handleHeadPrismaError(error, res);
    if (handled) return handled;
    console.error("Error deleting expense head:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

function buildVoucherWhere(
  shopId: number,
  query: {
    q?: string;
    headId?: number;
    dateFrom?: string;
    dateTo?: string;
  },
): Prisma.ExpenseVoucherWhereInput {
  return {
    shopId,
    ...(query.headId !== undefined ? { headId: query.headId } : {}),
    ...(query.dateFrom || query.dateTo
      ? {
          expenseDate: {
            ...(query.dateFrom
              ? { gte: new Date(`${query.dateFrom}T00:00:00.000Z`) }
              : {}),
            ...(query.dateTo
              ? { lte: new Date(`${query.dateTo}T00:00:00.000Z`) }
              : {}),
          },
        }
      : {}),
    ...(query.q
      ? {
          OR: [
            { details: { contains: query.q } },
            { head: { title: { contains: query.q } } },
          ],
        }
      : {}),
  };
}

export async function listExpenseVouchers(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = expenseVoucherListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatExpenseValidationErrors(parsed.error),
    });
  }

  const { page, limit, ...filters } = parsed.data;
  const where = buildVoucherWhere(shopId, filters);

  try {
    const [rows, total, aggregate, headCount] = await Promise.all([
      prisma.expenseVoucher.findMany({
        where,
        orderBy: [{ expenseDate: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          head: { select: { id: true, title: true } },
          createdBy: { select: { id: true, name: true } },
        },
      }),
      prisma.expenseVoucher.count({ where }),
      prisma.expenseVoucher.aggregate({
        where,
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.expenseHead.count({ where: { shopId } }),
    ]);

    const items = rows.map((row) => ({
      id: row.id,
      headId: row.headId,
      headTitle: row.head.title,
      date: toIsoDate(row.expenseDate),
      amount: toAmount(row.amount),
      details: row.details,
      attachmentUrl: row.attachmentUrl,
      createdBy: row.createdBy ? { id: row.createdBy.id, name: row.createdBy.name } : null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));

    return res.status(200).json({
      success: true,
      data: {
        items,
        total,
        page,
        limit,
        summary: {
          totalAmount: toAmount(aggregate._sum.amount ?? 0),
          totalVouchers: aggregate._count._all,
          headCount,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching expense vouchers:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

async function ensureHeadBelongsToShop(shopId: number, headId: number): Promise<boolean> {
  const head = await prisma.expenseHead.findFirst({
    where: { id: headId, shopId },
    select: { id: true },
  });
  return !!head;
}

export async function createExpenseVoucher(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const parsed = expenseVoucherInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatExpenseValidationErrors(parsed.error),
    });
  }

  try {
    const headOk = await ensureHeadBelongsToShop(shopId, parsed.data.headId);
    if (!headOk) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { headId: "Select a valid expense head." },
      });
    }

    const voucher = await prisma.expenseVoucher.create({
      data: {
        shopId,
        headId: parsed.data.headId,
        createdById: userId,
        expenseDate: new Date(`${parsed.data.date}T00:00:00.000Z`),
        amount: new Prisma.Decimal(parsed.data.amount),
        details: parsed.data.details,
        attachmentUrl: parsed.data.attachmentUrl ?? null,
      },
      include: {
        head: { select: { id: true, title: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    void logAudit({
      req,
      action: "expense_voucher.create",
      entityType: "expense_voucher",
      entityId: voucher.id,
      targetShopId: shopId,
      metadata: { headId: voucher.headId, amount: parsed.data.amount, date: parsed.data.date },
    });

    return res.status(201).json({
      success: true,
      data: {
        id: voucher.id,
        headId: voucher.headId,
        headTitle: voucher.head.title,
        date: toIsoDate(voucher.expenseDate),
        amount: toAmount(voucher.amount),
        details: voucher.details,
        attachmentUrl: voucher.attachmentUrl,
        createdBy: voucher.createdBy ? { id: voucher.createdBy.id, name: voucher.createdBy.name } : null,
        createdAt: voucher.createdAt,
        updatedAt: voucher.updatedAt,
      },
    });
  } catch (error) {
    const handled = sendPrismaError(error, res);
    if (handled) return handled;
    console.error("Error creating expense voucher:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateExpenseVoucher(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Expense voucher");

  const parsed = expenseVoucherInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatExpenseValidationErrors(parsed.error),
    });
  }

  try {
    const existing = await prisma.expenseVoucher.findFirst({
      where: { id, shopId },
      select: { id: true },
    });
    if (!existing) return notFound(res, "Expense voucher");

    const headOk = await ensureHeadBelongsToShop(shopId, parsed.data.headId);
    if (!headOk) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { headId: "Select a valid expense head." },
      });
    }

    const voucher = await prisma.expenseVoucher.update({
      where: { id },
      data: {
        headId: parsed.data.headId,
        expenseDate: new Date(`${parsed.data.date}T00:00:00.000Z`),
        amount: new Prisma.Decimal(parsed.data.amount),
        details: parsed.data.details,
        attachmentUrl: parsed.data.attachmentUrl ?? null,
      },
      include: {
        head: { select: { id: true, title: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    void logAudit({
      req,
      action: "expense_voucher.update",
      entityType: "expense_voucher",
      entityId: voucher.id,
      targetShopId: shopId,
      metadata: { headId: voucher.headId, amount: parsed.data.amount, date: parsed.data.date },
    });

    return res.status(200).json({
      success: true,
      data: {
        id: voucher.id,
        headId: voucher.headId,
        headTitle: voucher.head.title,
        date: toIsoDate(voucher.expenseDate),
        amount: toAmount(voucher.amount),
        details: voucher.details,
        attachmentUrl: voucher.attachmentUrl,
        createdBy: voucher.createdBy ? { id: voucher.createdBy.id, name: voucher.createdBy.name } : null,
        createdAt: voucher.createdAt,
        updatedAt: voucher.updatedAt,
      },
    });
  } catch (error) {
    const handled = sendPrismaError(error, res);
    if (handled) return handled;
    console.error("Error updating expense voucher:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteExpenseVoucher(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) return notFound(res, "Expense voucher");

  try {
    const existing = await prisma.expenseVoucher.findFirst({
      where: { id, shopId },
      select: { id: true, headId: true },
    });
    if (!existing) return notFound(res, "Expense voucher");

    await prisma.expenseVoucher.delete({ where: { id } });

    void logAudit({
      req,
      action: "expense_voucher.delete",
      entityType: "expense_voucher",
      entityId: id,
      targetShopId: shopId,
      metadata: { headId: existing.headId },
    });

    return res.status(200).json({
      success: true,
      message: "Expense voucher deleted successfully.",
    });
  } catch (error) {
    const handled = sendPrismaError(error, res);
    if (handled) return handled;
    console.error("Error deleting expense voucher:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
