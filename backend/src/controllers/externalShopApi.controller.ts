import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { generateShopOrderNumber } from "../lib/orderNumber.js";
import { dispatchOrderStatusSms } from "../lib/orderSms.js";
import { prisma } from "../lib/prisma.js";
import {
  calculateDeliveryCharge,
  CheckoutError,
  mergeCheckoutItems,
} from "../lib/publicCheckout.js";
import {
  autoSuspendShopForInsufficientBalance,
  chargeShopOrderFeeInTx,
  InsufficientShopBalanceError,
} from "../lib/shopOrderFee.js";
import { sendValidationError } from "../lib/validation.js";
import {
  externalCreateOrderSchema,
  externalProductsQuerySchema,
} from "../schemas/externalShopApi.schema.js";

/**
 * Explicit projection for the external shop API.
 *
 * These routes are authenticated with the shop's own API key, so the caller is
 * the shop owner (WordPress/WooCommerce plugin or ERP sync). `buyingPrice` and
 * the stock-alert settings (`enableStockAlert`, `stockAlertQty`) are therefore
 * included for the owner's own import; the owner must never render them in
 * client-side browser JS.
 *
 * Internal flags remain excluded: `isBlocked`, `isActive`, `shopId` and
 * `orderFormConfig`.
 */
const externalProductSelect = {
  id: true,
  name: true,
  slug: true,
  sku: true,
  badge: true,
  category: true,
  subcategory: true,
  brandName: true,
  section: true,
  shortDescription: true,
  description: true,
  currentPrice: true,
  regularPrice: true,
  buyingPrice: true,
  discountPercent: true,
  inStock: true,
  stockQuantity: true,
  enableStockAlert: true,
  stockAlertQty: true,
  productType: true,
  sizeOptions: true,
  colorOptions: true,
  isFeatured: true,
  isFreeShipping: true,
  maxOrderQty: true,
  rank: true,
  images: true,
  specifications: true,
  seo: true,
  variants: {
    select: {
      id: true,
      size: true,
      color: true,
      sku: true,
      price: true,
      stock: true,
    },
  },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProductSelect;

const externalOrderProductSelect = {
  id: true,
  name: true,
  currentPrice: true,
  stockQuantity: true,
  maxOrderQty: true,
  isFreeShipping: true,
} satisfies Prisma.ProductSelect;

function noExternalShop(res: Response) {
  return res.status(401).json({ success: false, message: "Unauthorized" });
}

/** GET /s/:shopSlug/api/products (and /product) */
export async function listExternalProducts(req: Request, res: Response) {
  const shop = req.externalShop;
  if (!shop) return noExternalShop(res);

  const parsed = externalProductsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error, { emptyPathKey: "form" });
  }

  const { page, limit, q } = parsed.data;
  const where: Prisma.ProductWhereInput = {
    shopId: shop.id,
    isActive: true,
    isBlocked: false,
  };
  if (q) {
    where.OR = [
      { name: { contains: q } },
      { sku: { contains: q } },
      { slug: { contains: q } },
    ];
  }

  try {
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: externalProductSelect,
      }),
      prisma.product.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      data: { items, page, limit, total },
    });
  } catch (error) {
    console.error("Error fetching external products:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/** POST /s/:shopSlug/api/orders (and /order) */
export async function createExternalOrder(req: Request, res: Response) {
  const shop = req.externalShop;
  if (!shop) return noExternalShop(res);

  const parsed = externalCreateOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error, { emptyPathKey: "form" });
  }
  const data = parsed.data;

  try {
    const mergedItems = mergeCheckoutItems(data.items);
    const productIds = mergedItems.map((item) => item.productId);

    const products = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        shopId: shop.id,
        isActive: true,
        isBlocked: false,
      },
      select: externalOrderProductSelect,
    });

    if (products.length !== productIds.length) {
      const message = "One or more products are unavailable for this shop.";
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { items: message },
      });
    }

    const productById = new Map(products.map((product) => [product.id, product]));
    const pricedItems: Array<{
      productId: number;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
      name: string;
    }> = [];

    for (const item of mergedItems) {
      const product = productById.get(item.productId);
      if (!product) {
        const message = "One or more products are unavailable for this shop.";
        return res.status(422).json({
          success: false,
          message: "Validation failed",
          errors: { items: message },
        });
      }
      if (product.maxOrderQty !== null && item.quantity > product.maxOrderQty) {
        const message = `Only ${product.maxOrderQty} units of ${product.name} can be ordered at once.`;
        return res.status(422).json({
          success: false,
          message: "Validation failed",
          errors: { items: message },
        });
      }
      pricedItems.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: product.currentPrice,
        lineTotal: product.currentPrice * item.quantity,
        name: product.name,
      });
    }

    const subtotal = pricedItems.reduce(
      (sum, item) => sum + item.lineTotal,
      0,
    );

    let deliveryCharge: number;
    if (data.deliveryCharge !== undefined) {
      deliveryCharge = data.deliveryCharge;
    } else {
      const [courierSettings, orderSettings] = await Promise.all([
        prisma.courierSettings.findUnique({ where: { shopId: shop.id } }),
        prisma.orderSettings.findUnique({ where: { shopId: shop.id } }),
      ]);
      deliveryCharge = calculateDeliveryCharge({
        deliveryArea: data.deliveryArea,
        subtotal,
        allItemsFreeShipping: products.every(
          (product) => product.isFreeShipping,
        ),
        courierSettings,
        orderSettings,
      });
    }

    const payable = subtotal + deliveryCharge;
    if (data.discount > payable) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: {
          discount: "Discount cannot exceed subtotal plus delivery charge.",
        },
      });
    }
    if (data.advance > payable - data.discount) {
      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors: { advance: "Advance cannot exceed the order total." },
      });
    }

    const total = payable - data.discount;
    const paymentStatus =
      total === 0 || data.advance >= total ? "paid" : "unpaid";

    const order = await prisma.$transaction(async (tx) => {
      for (const item of pricedItems) {
        const reserved = await tx.product.updateMany({
          where: {
            id: item.productId,
            shopId: shop.id,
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
          id: { in: productIds },
          shopId: shop.id,
          stockQuantity: 0,
          inStock: true,
        },
        data: { inStock: false },
      });

      const orderFee = await chargeShopOrderFeeInTx(tx, shop.id);
      const orderNumber = await generateShopOrderNumber(tx, shop.id);

      return tx.order.create({
        data: {
          orderNumber,
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          customerAddress: data.customerAddress,
          notes: data.notes ?? null,
          deliveryArea: data.deliveryArea,
          deliveryCharge,
          subtotal,
          discount: data.discount,
          advance: data.advance,
          total,
          orderFee,
          paymentMethod: "cod",
          paymentStatus,
          status: "pending",
          source: data.source,
          externalOrderId: data.externalOrderId ?? null,
          externalRemark: data.remark ?? null,
          shopId: shop.id,
          items: {
            create: pricedItems.map((item) => ({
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
          status: true,
          paymentStatus: true,
          subtotal: true,
          deliveryCharge: true,
          discount: true,
          advance: true,
          total: true,
          deliveryArea: true,
          source: true,
          externalOrderId: true,
          externalRemark: true,
          createdAt: true,
          items: {
            select: {
              productId: true,
              quantity: true,
              unitPrice: true,
              lineTotal: true,
            },
          },
        },
      });
    });

    void dispatchOrderStatusSms({
      shopId: shop.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: "pending",
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      total: order.total,
      productNames: pricedItems.map((item) => item.name),
    });

    const { externalRemark, ...rest } = order;
    return res.status(201).json({
      success: true,
      data: { ...rest, remark: externalRemark },
    });
  } catch (error) {
    if (error instanceof InsufficientShopBalanceError) {
      await autoSuspendShopForInsufficientBalance(error.shopId, req);
      return res.status(422).json({
        success: false,
        message: "Insufficient shop balance.",
      });
    }
    if (error instanceof CheckoutError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        ...(error.errors !== undefined && { errors: error.errors }),
      });
    }
    console.error("Error creating external order:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
