import type { Prisma } from "../../generated/prisma/client.js";
import { DELIVERY_AREAS } from "../schemas/order.schema.js";
import { prisma } from "./prisma.js";

type DeliveryArea = (typeof DELIVERY_AREAS)[number];

/** Expected (non-crash) checkout failure. Controllers map this to HTTP. */
export class CheckoutError extends Error {
  readonly status: number;
  readonly errors?: Record<string, string>;

  constructor(status: number, message: string, errors?: Record<string, string>) {
    super(message);
    this.name = "CheckoutError";
    this.status = status;
    this.errors = errors;
  }
}

export type CheckoutItemInput = { productId: number; quantity: number };

export type CheckoutProduct = {
  id: number;
  name: string;
  shopId: number;
  currentPrice: number;
  stockQuantity: number;
  isFreeShipping: boolean;
  maxOrderQty: number | null;
  shop: { id: number; status: string };
};

export type CheckoutCoupon = {
  id: number;
  shopId: number;
  code: string;
  discountType: string;
  discountValue: number;
  used: number;
  usageLimit: number | null;
  maxDiscountValue: number | null;
  minPurchaseValue: number | null;
  expiresAt: Date | null;
  status: string;
};

export type CourierSettingsForPricing = {
  enabled: boolean;
  flatFeeEnabled: boolean;
  insideDhakaFee: number;
  subDhakaFee: number;
  outsideDhakaFee: number;
  freeDeliveryAbove: number;
};

export type OrderSettingsForCheckout = {
  duplicateBlockEnabled: boolean;
  duplicateBlockMinutes: number;
  deliveryInsideDhaka: number;
  deliveryOutsideDhaka: number;
  freeDeliveryAbove: number;
};

export type PricedCartItem = CheckoutItemInput & {
  name: string;
  unitPrice: number;
  lineTotal: number;
  isFreeShipping: boolean;
};

export type ResolvedCart = {
  shopId: number;
  subtotal: number;
  items: PricedCartItem[];
};

export type CouponEvaluation =
  | { ok: true; coupon: CheckoutCoupon; discount: number }
  | { ok: false; error: CheckoutError };

/** Merge repeated product IDs so stock is reserved exactly once per product. */
export function mergeCheckoutItems(
  items: readonly CheckoutItemInput[],
): CheckoutItemInput[] {
  const quantities = new Map<number, number>();
  for (const item of items) {
    quantities.set(
      item.productId,
      (quantities.get(item.productId) ?? 0) + item.quantity,
    );
  }
  return Array.from(quantities, ([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

/**
 * Resolve every cart line from the database: shop consistency, shop status,
 * per-product order caps and pricing all come from server-side data only.
 */
export async function resolveCheckoutCart(
  itemsInput: readonly CheckoutItemInput[],
): Promise<ResolvedCart> {
  const items = mergeCheckoutItems(itemsInput);
  const productIds = items.map((item) => item.productId);

  const products = await prisma.product.findMany({
    where: {
      id: { in: productIds },
      isActive: true,
      isBlocked: false,
    },
    select: {
      id: true,
      name: true,
      shopId: true,
      currentPrice: true,
      stockQuantity: true,
      isFreeShipping: true,
      maxOrderQty: true,
      shop: { select: { id: true, status: true } },
    },
  });

  if (products.length !== productIds.length) {
    const message = "One or more products are unavailable.";
    throw new CheckoutError(422, message, { items: message });
  }

  const firstProduct: CheckoutProduct | undefined = products[0];
  if (!firstProduct) {
    const message = "One or more products are unavailable.";
    throw new CheckoutError(422, message, { items: message });
  }

  const uniqueShopIds = new Set(products.map((product) => product.shopId));
  if (uniqueShopIds.size > 1) {
    throw new CheckoutError(400, "All items must be from the same shop.");
  }

  if (firstProduct.shop.status !== "active") {
    throw new CheckoutError(422, "This shop is currently not accepting orders.");
  }

  const productById = new Map(products.map((product) => [product.id, product]));
  const pricedItems: PricedCartItem[] = [];

  for (const item of items) {
    const product = productById.get(item.productId);
    if (!product) {
      const message = "One or more products are unavailable.";
      throw new CheckoutError(422, message, { items: message });
    }
    if (
      product.maxOrderQty !== null &&
      item.quantity > product.maxOrderQty
    ) {
      const message = `Only ${product.maxOrderQty} units of ${product.name} can be ordered at once.`;
      throw new CheckoutError(422, message, { items: message });
    }
    pricedItems.push({
      productId: item.productId,
      quantity: item.quantity,
      name: product.name,
      unitPrice: product.currentPrice,
      lineTotal: product.currentPrice * item.quantity,
      isFreeShipping: product.isFreeShipping,
    });
  }

  const subtotal = pricedItems.reduce(
    (sum, item) => sum + item.lineTotal,
    0,
  );

  return { shopId: firstProduct.shopId, subtotal, items: pricedItems };
}

type DeliveryChargeInput = {
  deliveryArea: DeliveryArea;
  subtotal: number;
  allItemsFreeShipping: boolean;
  courierSettings: CourierSettingsForPricing | null;
  orderSettings: OrderSettingsForCheckout | null;
};

/** CourierSettings is primary; OrderSettings supplies legacy zone defaults. */
export function calculateDeliveryCharge({
  deliveryArea,
  subtotal,
  allItemsFreeShipping,
  courierSettings,
  orderSettings,
}: DeliveryChargeInput): number {
  let deliveryCharge: number;
  let freeDeliveryAbove: number;

  if (courierSettings && courierSettings.enabled) {
    const zoneFee =
      deliveryArea === "Inside Dhaka"
        ? courierSettings.insideDhakaFee
        : deliveryArea === "Sub-Dhaka"
          ? courierSettings.subDhakaFee
          : courierSettings.outsideDhakaFee;
    deliveryCharge = courierSettings.flatFeeEnabled ? zoneFee : 0;
    freeDeliveryAbove = courierSettings.freeDeliveryAbove;
  } else {
    deliveryCharge =
      deliveryArea === "Inside Dhaka"
        ? (orderSettings?.deliveryInsideDhaka ?? 70)
        : (orderSettings?.deliveryOutsideDhaka ?? 120);
    freeDeliveryAbove = orderSettings?.freeDeliveryAbove ?? 2000;
  }

  if (
    allItemsFreeShipping ||
    (freeDeliveryAbove > 0 && subtotal >= freeDeliveryAbove)
  ) {
    return 0;
  }

  return Math.max(0, deliveryCharge);
}

function couponFailure(message: string): CheckoutError {
  return new CheckoutError(422, message, { couponCode: message });
}

/** Validate a coupon against the current cart and cap its discount safely. */
export function evaluateCoupon(
  coupon: CheckoutCoupon | null,
  subtotal: number,
  now: Date = new Date(),
): CouponEvaluation {
  if (!coupon) {
    return { ok: false, error: couponFailure("This coupon code is invalid.") };
  }
  if (coupon.status !== "active") {
    return { ok: false, error: couponFailure("This coupon is not active.") };
  }
  if (coupon.expiresAt !== null && coupon.expiresAt <= now) {
    return { ok: false, error: couponFailure("This coupon has expired.") };
  }
  if (coupon.usageLimit !== null && coupon.used >= coupon.usageLimit) {
    return {
      ok: false,
      error: couponFailure("This coupon has reached its usage limit."),
    };
  }
  if (
    coupon.minPurchaseValue !== null &&
    subtotal < coupon.minPurchaseValue
  ) {
    return {
      ok: false,
      error: couponFailure(
        `This coupon requires a minimum purchase of ${coupon.minPurchaseValue}.`,
      ),
    };
  }

  const rawDiscount =
    coupon.discountType === "percentage"
      ? Math.round((subtotal * coupon.discountValue) / 100)
      : coupon.discountValue;
  const cappedDiscount =
    coupon.maxDiscountValue !== null
      ? Math.min(rawDiscount, coupon.maxDiscountValue)
      : rawDiscount;
  const discount = Math.max(0, Math.min(cappedDiscount, subtotal));

  return { ok: true, coupon, discount };
}

/** Generate an unused order number while holding the transaction open. */
export async function generatePublicOrderNumber(
  tx: Prisma.TransactionClient,
): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = `PZ-${Math.floor(100000 + Math.random() * 900000)}`;
    const existing = await tx.order.findUnique({
      where: { orderNumber: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error("Unable to generate a unique order number");
}
