import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import {
  canTransitionOrderStatus,
  canUpdatePaymentStatus,
  type OrderStatus,
} from "../constants/order.js";
import { logAudit } from "../lib/auditLog.js";
import { createAdminOrder } from "../lib/createAdminOrder.js";
import { loadShopOrderOptions } from "../lib/orderOptions.js";
import { dispatchOrderStatusSms } from "../lib/orderSms.js";
import { prisma } from "../lib/prisma.js";
import { parseId } from "../lib/parseId.js";
import {
  formatOrderValidationErrors,
  getRequestedOrderStatus,
  orderListQuerySchema,
  updateOrderStatusSchema,
} from "../schemas/order.schema.js";

function getDhakaDayStart(date: string, dayOffset = 0): Date {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  return new Date(
    Date.UTC(year, month - 1, day + dayOffset) - 6 * 60 * 60 * 1000,
  );
}

function getShopIdOrForbid(req: Request, res: Response): number | null {
  const shopId = req.user?.shopId;
  if (!shopId) {
    res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins must use /api/admin/super/orders.",
    });
    return null;
  }
  return shopId;
}

export async function fetchOrderDetail(id: number, shopId?: number) {
  const order = await prisma.order.findFirst({
    where: { id, ...(shopId !== undefined ? { shopId } : {}) },
    include: {
      shop: { select: { id: true, name: true, slug: true } },
      assignedTo: { select: { id: true, name: true } },
      items: {
        include: {
          product: {
            select: {
              name: true,
              slug: true,
              images: true,
            },
          },
        },
      },
      shipments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          courierSlug: true,
          isSandbox: true,
          consignmentId: true,
          trackingCode: true,
          courierStatus: true,
          deliveryFee: true,
          areaName: true,
          errorMessage: true,
          dispatchedAt: true,
          createdAt: true,
        },
      },
    },
  });

  if (!order) {
    return null;
  }

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerAddress: order.customerAddress,
    notes: order.notes,
    deliveryArea: order.deliveryArea,
    deliveryCharge: order.deliveryCharge,
    subtotal: order.subtotal,
    discount: order.discount,
    advance: order.advance,
    dueAmount: Math.max(0, order.total - order.advance),
    total: order.total,
    source: order.source,
    externalOrderId: order.externalOrderId,
    externalRemark: order.externalRemark,
    courier: order.courier,
    courierNote: order.courierNote,
    assignedToId: order.assignedToId,
    assignedTo: order.assignedTo,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    status: order.status,
    orderStatus: order.status,
    shopId: order.shopId,
    shop: order.shop,
    createdAt: order.createdAt,
    shipments: order.shipments,
    items: order.items.map((item) => {
      let image: string | null = null;
      if (
        Array.isArray(item.product?.images) &&
        typeof item.product.images[0] === "string"
      ) {
        image = item.product.images[0];
      }
      return {
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        product: {
          name: item.product.name,
          slug: item.product.slug,
          image,
        },
      };
    }),
  };
}

export async function createShopOrder(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const result = await createAdminOrder(req, shopId, { deductFee: true });
  if (!result.ok) {
    return res.status(result.status).json(result.body);
  }

  const created = result.order;
  void logAudit({
    req,
    action: "order.create",
    entityType: "order",
    entityId: created.id,
    metadata: {
      orderNumber: created.orderNumber,
      total: created.total,
      source: created.source,
    },
    targetShopId: created.shopId,
  });

  const detail = await fetchOrderDetail(created.id, shopId);
  if (!detail) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  void dispatchOrderStatusSms({
    shopId,
    orderId: detail.id,
    orderNumber: detail.orderNumber,
    status: detail.status,
    customerName: detail.customerName,
    customerPhone: detail.customerPhone,
    total: detail.total,
    productNames: detail.items.map((item) => item.product.name),
    trackingCode: detail.shipments[0]?.trackingCode ?? null,
  });

  return res.status(201).json({ success: true, data: detail });
}

export async function getOrderOptions(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  try {
    const data = await loadShopOrderOptions(shopId);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Error fetching order options:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

export async function listOrders(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const parsed = orderListQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatOrderValidationErrors(parsed.error),
    });
  }

  const { page, limit, status, paymentStatus, area, dateFrom, dateTo, q } =
    parsed.data;

  const baseWhere: Prisma.OrderWhereInput = { shopId };

  if (paymentStatus) {
    baseWhere.paymentStatus = paymentStatus;
  }
  if (area) {
    baseWhere.deliveryArea = area;
  }
  if (dateFrom || dateTo) {
    const dateFilter: Prisma.DateTimeFilter = {};
    if (dateFrom) dateFilter.gte = getDhakaDayStart(dateFrom);
    if (dateTo) dateFilter.lt = getDhakaDayStart(dateTo, 1);
    baseWhere.createdAt = dateFilter;
  }

  const trimmedQ = q?.trim();
  if (trimmedQ) {
    baseWhere.OR = [
      { orderNumber: { contains: trimmedQ } },
      { customerName: { contains: trimmedQ } },
      { customerPhone: { contains: trimmedQ } },
      { externalOrderId: { contains: trimmedQ } },
      { externalRemark: { contains: trimmedQ } },
    ];
  }

  const where: Prisma.OrderWhereInput = status
    ? { ...baseWhere, status }
    : baseWhere;

  const skip = (page - 1) * limit;
  const take = limit;

  try {
    const [orders, total, statusGroups, areaGroups] = await prisma.$transaction(
      [
        prisma.order.findMany({
          where,
          skip,
          take,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            orderNumber: true,
            customerName: true,
            customerPhone: true,
            deliveryArea: true,
            customerAddress: true,
            total: true,
            advance: true,
            status: true,
            paymentStatus: true,
            paymentMethod: true,
            source: true,
            externalOrderId: true,
            externalRemark: true,
            shopId: true,
            createdAt: true,
            _count: {
              select: {
                items: true,
              },
            },
            shipments: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: {
                id: true,
                courierSlug: true,
                isSandbox: true,
                consignmentId: true,
                trackingCode: true,
                courierStatus: true,
                deliveryFee: true,
                areaName: true,
                errorMessage: true,
                dispatchedAt: true,
                createdAt: true,
              },
            },
          },
        }),
        prisma.order.count({ where }),
        prisma.order.groupBy({
          by: ["status"],
          where: baseWhere,
          _count: {
            _all: true,
          },
          _sum: {
            total: true,
          },
        }),
        prisma.order.findMany({
          where: { shopId },
          distinct: ["deliveryArea"],
          select: { deliveryArea: true },
          orderBy: { deliveryArea: "asc" },
        }),
      ],
    );
    const counts: Record<
      OrderStatus | "all",
      { count: number; totalPrice: number }
    > = {
      all: { count: 0, totalPrice: 0 },
      pending: { count: 0, totalPrice: 0 },
      confirmed: { count: 0, totalPrice: 0 },
      shipped: { count: 0, totalPrice: 0 },
      delivered: { count: 0, totalPrice: 0 },
      returned: { count: 0, totalPrice: 0 },
      cancelled: { count: 0, totalPrice: 0 },
    };
    for (const group of statusGroups) {
      const count = group._count._all;
      const statusKey = group.status as OrderStatus;
      if (statusKey in counts) {
        counts[statusKey] = { count, totalPrice: group._sum.total || 0 };
      }
      counts.all.count += count;
      counts.all.totalPrice += group._sum.total || 0;
    }

    const items = orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      deliveryArea: o.deliveryArea,
      customerAddress: o.customerAddress,
      total: o.total,
      advance: o.advance,
      orderStatus: o.status,
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      source: o.source,
      externalOrderId: o.externalOrderId,
      externalRemark: o.externalRemark,
      shopId: o.shopId,
      createdAt: o.createdAt,
      itemCount: o._count.items,
      latestShipment: o.shipments[0] ?? null,
    }));
    return res.status(200).json({
      success: true,
      data: {
        items,
        page,
        limit,
        total,
        areas: areaGroups.map(({ deliveryArea }) => deliveryArea),
        counts,
      },
    });
  } catch (error) {
    console.error("Error fetching admin orders list:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function getOrderById(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  try {
    const order = await fetchOrderDetail(id, shopId);
    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    return res.status(200).json({ success: true, data: order });
  } catch (error) {
    console.error("Error fetching admin order detail:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateOrderStatus(req: Request, res: Response) {
  const shopId = getShopIdOrForbid(req, res);
  if (shopId === null) return;

  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  const parsed = updateOrderStatusSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatOrderValidationErrors(parsed.error),
    });
  }

  const { paymentStatus } = parsed.data;
  const orderStatus = getRequestedOrderStatus(parsed.data);

  try {
    const currentOrder = await prisma.order.findFirst({
      where: { id, shopId },
      select: { id: true, status: true, paymentStatus: true, shopId: true },
    });

    if (!currentOrder) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    if (
      orderStatus !== undefined &&
      !canTransitionOrderStatus(currentOrder.status, orderStatus)
    ) {
      const message = `Cannot change order status from ${currentOrder.status} to ${orderStatus}`;
      return res.status(422).json({
        success: false,
        message,
        errors: { orderStatus: message },
      });
    }

    if (
      paymentStatus !== undefined &&
      !canUpdatePaymentStatus(currentOrder.status, orderStatus)
    ) {
      return res.status(422).json({
        success: false,
        message: "Cannot change payment status of a cancelled order",
        errors: {
          paymentStatus: "Cannot change payment status of a cancelled order",
        },
      });
    }

    const updateData: Prisma.OrderUpdateInput = {};
    if (orderStatus !== undefined) {
      updateData.status = orderStatus;
    }
    if (paymentStatus !== undefined) {
      updateData.paymentStatus = paymentStatus;
    }

    const restoresStock =
      orderStatus === "cancelled" && currentOrder.status !== "cancelled";

    const updateResult = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: {
          id,
          shopId,
          status: currentOrder.status,
        },
        data: updateData,
      });

      if (updated.count === 1 && restoresStock) {
        const lines = await tx.orderItem.findMany({
          where: { orderId: id },
          select: { productId: true, quantity: true, variantId: true },
        });
        for (const line of lines) {
          if (typeof line.variantId === "number") {
            await tx.productVariant.updateMany({
              where: { id: line.variantId, productId: line.productId },
              data: { stock: { increment: line.quantity } },
            });
            continue;
          }
          await tx.product.updateMany({
            where: { id: line.productId, shopId },
            data: {
              stockQuantity: { increment: line.quantity },
              inStock: true,
            },
          });
        }
      }

      return updated;
    });

    if (updateResult.count === 0) {
      const recheck = await prisma.order.findFirst({
        where: { id, shopId },
        select: { id: true, status: true },
      });

      if (!recheck) {
        return res
          .status(404)
          .json({ success: false, message: "Order not found" });
      }

      if (
        orderStatus !== undefined &&
        !canTransitionOrderStatus(recheck.status, orderStatus)
      ) {
        const message = `Cannot change order status from ${recheck.status} to ${orderStatus}`;
        return res.status(422).json({
          success: false,
          message,
          errors: { orderStatus: message },
        });
      }

      if (
        paymentStatus !== undefined &&
        !canUpdatePaymentStatus(recheck.status)
      ) {
        return res.status(422).json({
          success: false,
          message: "Cannot change payment status of a cancelled order",
          errors: {
            paymentStatus: "Cannot change payment status of a cancelled order",
          },
        });
      }

      return res.status(409).json({
        success: false,
        message: "Conflict updating order status",
      });
    }

    const updated = await fetchOrderDetail(id, shopId);

    if (!updated) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    if (orderStatus !== undefined && orderStatus !== currentOrder.status) {
      void dispatchOrderStatusSms({
        shopId,
        orderId: currentOrder.id,
        orderNumber: updated.orderNumber,
        status: orderStatus,
        customerName: updated.customerName,
        customerPhone: updated.customerPhone,
        total: updated.total,
        productNames: updated.items.map((item) => item.product.name),
        trackingCode: updated.shipments[0]?.trackingCode ?? null,
      });
    }

    void logAudit({
      req,
      action: "order.status_update",
      entityType: "order",
      entityId: currentOrder.id,
      metadata: {
        previousStatus: currentOrder.status,
        previousPaymentStatus: currentOrder.paymentStatus,
        ...(orderStatus !== undefined && { status: orderStatus }),
        ...(paymentStatus !== undefined && { paymentStatus }),
      },
      targetShopId: currentOrder.shopId,
    });

    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updating order status:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
