import { Prisma } from "../../generated/prisma/client.js";

/* ================================================================
   Exact decimal math for Meta Ads USD -> BDT conversions and KPIs.
   Zero JS floating-point multiplication or division for money.
   ================================================================ */

export type DecimalLike = Prisma.Decimal | string | number;

export function toDecimal(value: DecimalLike): Prisma.Decimal {
  if (value instanceof Prisma.Decimal) return value;
  return new Prisma.Decimal(value);
}

export function usdToBdtRounded(
  amountUsd: DecimalLike,
  usdRate: DecimalLike,
): number {
  return toDecimal(amountUsd)
    .mul(toDecimal(usdRate))
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .toNumber();
}

export function usdToBdtFixed2(
  amountUsd: DecimalLike,
  usdRate: DecimalLike,
): Prisma.Decimal {
  return toDecimal(amountUsd)
    .mul(toDecimal(usdRate))
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function calcRealCpaBdt(
  spendUsd: DecimalLike,
  delivered: number,
  usdRate: DecimalLike,
): number | null {
  if (delivered <= 0) return null;
  return toDecimal(spendUsd)
    .mul(toDecimal(usdRate))
    .div(delivered)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .toNumber();
}

export function calcRoas(
  revenueBdt: number,
  spendUsd: DecimalLike,
  usdRate: DecimalLike,
): string | null {
  const spendBdt = toDecimal(spendUsd).mul(toDecimal(usdRate));
  if (spendBdt.lte(0)) return null;
  return toDecimal(revenueBdt)
    .div(spendBdt)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
    .toFixed(2);
}

export function calcPercent(part: DecimalLike, total: DecimalLike): string {
  const totalDecimal = toDecimal(total);
  if (totalDecimal.lte(0)) return "0.0";
  return toDecimal(part)
    .mul(100)
    .div(totalDecimal)
    .toDecimalPlaces(1, Prisma.Decimal.ROUND_HALF_UP)
    .toFixed(1);
}

export function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}
