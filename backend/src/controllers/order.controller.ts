import type { Request, Response } from "express";
import { dispatchPurchaseTelemetry } from "../lib/marketingTelemetry.js";
import { dispatchOrderStatusSms } from "../lib/orderSms.js";
import { prisma } from "../lib/prisma.js";
import {
  calculateDeliveryCharge,
  CheckoutError,
  evaluateCoupon,
  resolveCheckoutCart,
  type CheckoutCoupon,
} from "../lib/publicCheckout.js";
import { generateShopOrderNumber } from "../lib/orderNumber.js";
import {
  autoSuspendShopForInsufficientBalance,
  chargeShopOrderFeeInTx,
  InsufficientShopBalanceError,
} from "../lib/shopOrderFee.js";
import {
  formatOrderValidationErrors,
  publicOrderSchema,
  validatePublicCouponSchema,
} from "../schemas/order.schema.js";

function sendCheckoutFailure(
  error: unknown,
  res: Response,
  fallbackMessage: string,
) {
  if (error instanceof CheckoutError) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
      ...(error.errors !== undefined && { errors: error.errors }),
    });
  }

  console.error(fallbackMessage, error);
  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
}

/** Public storefront checkout — every price/charge is recomputed here. */
export async function createOrder(req: Request, res: Response) {
  const parsed = publicOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatOrderValidationErrors(parsed.error),
    });
  }

  const data = parsed.data;

  try {
    const cart = await resolveCheckoutCart(data.items);

    const [courierSettings, orderSettings] = await Promise.all([
      prisma.courierSettings.findUnique({ where: { shopId: cart.shopId } }),
      prisma.orderSettings.findUnique({ where: { shopId: cart.shopId } }),
    ]);

    const deliveryCharge = calculateDeliveryCharge({
      deliveryArea: data.deliveryArea,
      subtotal: cart.subtotal,
      allItemsFreeShipping: cart.items.every(
        (item) => item.isFreeShipping,
      ),
      courierSettings,
      orderSettings,
    });

    if (orderSettings?.duplicateBlockEnabled ?? true) {
      const minutes = orderSettings?.duplicateBlockMinutes ?? 15;
      const cutoff = new Date(Date.now() - minutes * 60_000);
      const recentOrder = await prisma.order.findFirst({
        where: {
          shopId: cart.shopId,
          customerPhone: data.customerPhone,
          status: { not: "cancelled" },
          createdAt: { gte: cutoff },
        },
        select: { id: true },
      });

      if (recentOrder) {
        return res.status(429).json({
          success: false,
          message:
            "A recent order was already placed with this phone number. Please wait before placing another order.",
        });
      }
    }

    let appliedCoupon: CheckoutCoupon | null = null;
    let discount = 0;
    if (data.couponCode) {
      const coupon = await prisma.coupon.findUnique({
        where: {
          shopId_code: { shopId: cart.shopId, code: data.couponCode },
        },
      });
      const evaluation = evaluateCoupon(coupon, cart.subtotal);
      if (!evaluation.ok) throw evaluation.error;
      appliedCoupon = evaluation.coupon;
      discount = evaluation.discount;
    }

    const total = cart.subtotal + deliveryCharge - discount;

    let landingPageId: number | null = null;
    if (data.landingPageId !== undefined && data.landingPageId !== null) {
      const landingPage = await prisma.landingPage.findFirst({
        where: {
          id: data.landingPageId,
          shopId: cart.shopId,
          status: "published",
        },
        select: { id: true },
      });
      if (!landingPage) {
        return res.status(422).json({
          success: false,
          message: "Validation failed",
          errors: { landingPageId: "Invalid landing page." },
        });
      }
      landingPageId = landingPage.id;
    }

    // All stock/coupon writes happen in one transaction: every CheckoutError
    // rejects the callback and rolls back every earlier reservation.
    const order = await prisma.$transaction(async (tx) => {
      for (const item of cart.items) {
        const reserved = await tx.product.updateMany({
          where: {
            id: item.productId,
            shopId: cart.shopId,
            isActive: true,
            isBlocked: false,
            stockQuantity: { gte: item.quantity },
          },
          data: { stockQuantity: { decrement: item.quantity } },
        });

        if (reserved.count === 0) {
          const message = `Insufficient stock for ${item.name}.`;
          throw new CheckoutError(422, message, { items: message });
        }
      }

      await tx.product.updateMany({
        where: {
          id: { in: cart.items.map((item) => item.productId) },
          shopId: cart.shopId,
          stockQuantity: 0,
          inStock: true,
        },
        data: { inStock: false },
      });

      if (appliedCoupon) {
        const claimed = await tx.coupon.updateMany({
          where: {
            id: appliedCoupon.id,
            shopId: cart.shopId,
            status: "active",
            used: appliedCoupon.used,
          },
          data: { used: { increment: 1 } },
        });
        if (claimed.count !== 1) {
          const message = "This coupon is no longer available.";
          throw new CheckoutError(422, message, { couponCode: message });
        }
      }

      const orderFee = await chargeShopOrderFeeInTx(tx, cart.shopId);
      const orderNumber = await generateShopOrderNumber(tx, cart.shopId);

      return tx.order.create({
        data: {
          shopId: cart.shopId,
          orderNumber,
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          customerAddress: data.customerAddress,
          notes: data.notes ?? null,
          deliveryArea: data.deliveryArea,
          deliveryCharge,
          subtotal: cart.subtotal,
          discount,
          advance: 0,
          total,
          orderFee,
          paymentMethod: "cod",
          paymentStatus: "unpaid",
          status: "pending",
          source: "website",
          landingPageId,
          items: {
            create: cart.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              lineTotal: item.lineTotal,
            })),
          },
        },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          customerPhone: true,
          deliveryArea: true,
          subtotal: true,
          deliveryCharge: true,
          discount: true,
          total: true,
          status: true,
          paymentStatus: true,
          paymentMethod: true,
          source: true,
          shopId: true,
        },
      });
    });

    void dispatchOrderStatusSms({
      shopId: cart.shopId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: "pending",
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      total: order.total,
      productNames: cart.items.map((item) => item.name),
    });

    void dispatchPurchaseTelemetry({
      shopId: cart.shopId,
      orderNumber: order.orderNumber,
      total: order.total,
      items: cart.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      clientIp: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null,
      sourceUrl: req.get("referer") ?? null,
    });

    return res.status(201).json({
      success: true,
      message: "Order placed successfully",
      data: order,
    });
  } catch (error) {
    if (error instanceof InsufficientShopBalanceError) {
      await autoSuspendShopForInsufficientBalance(error.shopId, req);
      // Generic message by design: do not leak shop balance state on public checkout.
      return res.status(422).json({
        success: false,
        message: "This shop is currently not accepting orders.",
      });
    }
    return sendCheckoutFailure(error, res, "Error placing order:");
  }
}

/** Public coupon preview — never mutates usage; checkout does that atomically. */
export async function validatePublicCoupon(req: Request, res: Response) {
  const parsed = validatePublicCouponSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: formatOrderValidationErrors(parsed.error),
    });
  }

  const data = parsed.data;

  try {
    const cart = await resolveCheckoutCart(data.items);
    const coupon = await prisma.coupon.findUnique({
      where: {
        shopId_code: { shopId: cart.shopId, code: data.couponCode },
      },
    });
    const evaluation = evaluateCoupon(coupon, cart.subtotal);
    if (!evaluation.ok) throw evaluation.error;

    return res.status(200).json({
      success: true,
      data: {
        code: evaluation.coupon.code,
        discountType: evaluation.coupon.discountType,
        discountValue: evaluation.coupon.discountValue,
        discountAmount: evaluation.discount,
        subtotal: cart.subtotal,
      },
    });
  } catch (error) {
    return sendCheckoutFailure(error, res, "Error validating coupon:");
  }
}
