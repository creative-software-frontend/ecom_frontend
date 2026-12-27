import {
  DELIVERY_AREAS,
  ORDER_COURIERS,
  ORDER_SOURCES,
  SHIPPING_ZONE_IDS,
} from "../schemas/order.schema.js";
import { prisma } from "./prisma.js";

const SOURCE_LABELS: Record<(typeof ORDER_SOURCES)[number], string> = {
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  phone: "Phone Call",
  website: "Website",
  "walk-in": "Walk-in",
};

const COURIER_LABELS: Record<(typeof ORDER_COURIERS)[number], string> = {
  steadfast: "Steadfast",
  pathao: "Pathao",
  redx: "RedX",
  carrybee: "Carrybee",
};

const SHIPPING_ZONE_LABELS: Record<(typeof SHIPPING_ZONE_IDS)[number], string> =
  {
    "inside-dhaka": "Inside Dhaka",
    "sub-dhaka": "Sub-Dhaka",
    "outside-dhaka": "Outside Dhaka",
    free: "Free Delivery",
  };

const DEFAULT_SHIPPING_FEES = {
  insideDhakaFee: 60,
  subDhakaFee: 100,
  outsideDhakaFee: 130,
};

export type OrderSourceOption = { id: string; name: string };
export type ShippingZoneOption = { id: string; name: string; fee: number };
export type CourierOption = { id: string; name: string };
export type OrderTeamMember = { id: number; name: string; role: string };

export type OrderOptions = {
  sources: OrderSourceOption[];
  shippingZones: ShippingZoneOption[];
  deliveryAreas: string[];
  couriers: CourierOption[];
  teamMembers: OrderTeamMember[];
};

/**
 * Single source of truth for both shop and super-admin order creation forms.
 * Every lookup is shop-scoped; sensitive user/courier columns are never
 * selected so this response is safe to send to any order creator.
 */
export async function loadShopOrderOptions(
  shopId: number,
): Promise<OrderOptions> {
  const [settings, accounts, users] = await Promise.all([
    prisma.courierSettings.findUnique({
      where: { shopId },
      select: {
        insideDhakaFee: true,
        subDhakaFee: true,
        outsideDhakaFee: true,
      },
    }),
    prisma.courierAccount.findMany({
      where: { shopId, enabled: true },
      select: { slug: true },
    }),
    prisma.user.findMany({
      where: { shopId, status: "active" },
      select: {
        id: true,
        name: true,
        role: { select: { displayName: true, name: true } },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const fees = settings ?? DEFAULT_SHIPPING_FEES;
  const feesByZone: Record<
    (typeof SHIPPING_ZONE_IDS)[number],
    number
  > = {
    "inside-dhaka": fees.insideDhakaFee,
    "sub-dhaka": fees.subDhakaFee,
    "outside-dhaka": fees.outsideDhakaFee,
    free: 0,
  };

  const enabledSlugs = new Set(
    accounts
      .map((account) => account.slug)
      .filter(
        (slug): slug is (typeof ORDER_COURIERS)[number] =>
          ORDER_COURIERS.some((courier) => courier === slug),
      ),
  );

  return {
    sources: ORDER_SOURCES.map((source) => ({
      id: source,
      name: SOURCE_LABELS[source],
    })),
    shippingZones: SHIPPING_ZONE_IDS.map((id) => ({
      id,
      name: SHIPPING_ZONE_LABELS[id],
      fee: feesByZone[id],
    })),
    deliveryAreas: Array.from(DELIVERY_AREAS),
    couriers: ORDER_COURIERS.filter((slug) => enabledSlugs.has(slug)).map(
      (slug) => ({ id: slug, name: COURIER_LABELS[slug] }),
    ),
    teamMembers: users.map((user) => ({
      id: user.id,
      name: user.name,
      role: user.role.displayName.trim() || user.role.name,
    })),
  };
}
