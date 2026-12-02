import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  isValidSaleStatus,
  shopCustomerDetailsQuerySchema,
  shopCustomerListQuerySchema,
} from "../schemas/shopReportsCustomers.schema.js";

/* ================================================================
   Shop Customers aggregate — derived from orders, since there is no
   dedicated customer table. Every query is scoped by req.user.shopId.
   ================================================================ */

interface CustomerOrderRow {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryArea: string;
  total: number;
  status: string;
  createdAt: Date;
}

interface CustomerAggregate {
  phone: string;
  name: string;
  address: string;
  deliveryArea: string;
  lastOrderAt: Date;
  totalOrders: number;
  validOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  totalSpent: number;
}

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins must use /api/admin/super/customers.",
    });
    return null;
  }
  return shopId;
}

/**
 * Group orders by trimmed phone number, keeping the latest order's
 * profile fields and accumulating lifetime counts. `totalSpent` only
 * sums orders whose status is a valid sale (not cancelled/returned).
 */
function aggregateCustomers(
  orders: readonly CustomerOrderRow[],
): CustomerAggregate[] {
  const grouped = new Map<string, CustomerAggregate>();

  for (const order of orders) {
    const phone = order.customerPhone.trim();
    if (!phone) continue;

    let entry = grouped.get(phone);
    if (!entry) {
      entry = {
        phone,
        name: order.customerName.trim(),
        address: order.customerAddress.trim(),
        deliveryArea: order.deliveryArea,
        lastOrderAt: order.createdAt,
        totalOrders: 0,
        validOrders: 0,
        deliveredOrders: 0,
        cancelledOrders: 0,
        returnedOrders: 0,
        totalSpent: 0,
      };
      grouped.set(phone, entry);
    } else if (order.createdAt > entry.lastOrderAt) {
      entry.lastOrderAt = order.createdAt;
      entry.name = order.customerName.trim();
      entry.address = order.customerAddress.trim();
      entry.deliveryArea = order.deliveryArea;
    }

    entry.totalOrders += 1;

    switch (order.status) {
      case "delivered":
        entry.deliveredOrders += 1;
        break;
      case "cancelled":
        entry.cancelledOrders += 1;
        break;
      case "returned":
        entry.returnedOrders += 1;
        break;
      default:
        break;
    }

    if (isValidSaleStatus(order.status)) {
      entry.validOrders += 1;
      entry.totalSpent += order.total;
    }
  }

  return Array.from(grouped.values());
}

export async function listShopCustomers(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = shopCustomerListQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  const { q, page, limit } = parsed.data;

  try {
    const orders = await prisma.order.findMany({
      where: { shopId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        customerName: true,
        customerPhone: true,
        customerAddress: true,
        deliveryArea: true,
        total: true,
        status: true,
        createdAt: true,
      },
    });

    const customers = aggregateCustomers(orders);

    // Summary is computed across every shop customer, before filtering/paging.
    const summary = {
      totalCustomers: customers.length,
      repeatCustomers: customers.filter((customer) => customer.totalOrders > 1)
        .length,
      totalValidRevenue: customers.reduce(
        (sum, customer) => sum + customer.totalSpent,
        0,
      ),
    };

    const needle = q?.toLowerCase() ?? "";
    const filtered = needle
      ? customers.filter(
          (customer) =>
            customer.phone.toLowerCase().includes(needle) ||
            customer.name.toLowerCase().includes(needle) ||
            customer.address.toLowerCase().includes(needle),
        )
      : customers;

    const sorted = filtered.sort(
      (a, b) =>
        b.lastOrderAt.getTime() - a.lastOrderAt.getTime() ||
        a.phone.localeCompare(b.phone),
    );

    const start = (page - 1) * limit;
    const items = sorted.slice(start, start + limit);

    return res.status(200).json({
      success: true,
      data: {
        items,
        total: sorted.length,
        page,
        limit,
        summary,
      },
    });
  } catch (error) {
    console.error("Error fetching shop customers:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function getShopCustomerDetails(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = shopCustomerDetailsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }

  const { phone } = parsed.data;

  try {
    const orders = await prisma.order.findMany({
      where: { shopId, customerPhone: phone },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        items: {
          select: {
            id: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
        },
      },
    });

    if (orders.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Customer not found" });
    }

    const [customer] = aggregateCustomers(orders);
    if (!customer) {
      return res
        .status(404)
        .json({ success: false, message: "Customer not found" });
    }

    return res.status(200).json({
      success: true,
      data: { customer, orders },
    });
  } catch (error) {
    console.error("Error fetching shop customer details:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
