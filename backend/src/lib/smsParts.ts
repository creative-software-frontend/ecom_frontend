import { Prisma } from "../../generated/prisma/client.js";

export type SmsEncoding = "gsm7" | "unicode";

const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM7_EXTENDED = new Set(["^", "{", "}", "\\", "[", "~", "]", "|", "€"]);

const GSM7_BASIC_SET = new Set(Array.from(GSM7_BASIC));

function isGsm7Char(char: string): boolean {
  return GSM7_BASIC_SET.has(char) || GSM7_EXTENDED.has(char);
}

function gsm7SeptetCount(message: string): number {
  let count = 0;
  for (const char of Array.from(message)) {
    if (GSM7_EXTENDED.has(char)) {
      count += 2;
    } else if (GSM7_BASIC_SET.has(char)) {
      count += 1;
    } else {
      // Should not happen when caller confirmed GSM-7, but count conservatively.
      count += 1;
    }
  }
  return count;
}

export function calculateSmsParts(message: string): {
  encoding: SmsEncoding;
  length: number;
  parts: number;
} {
  const chars = Array.from(message);
  const isGsm7 = chars.every((char) => isGsm7Char(char));

  if (isGsm7) {
    const septets = gsm7SeptetCount(message);
    if (septets === 0) return { encoding: "gsm7", length: 0, parts: 1 };
    if (septets <= 160) return { encoding: "gsm7", length: septets, parts: 1 };
    return {
      encoding: "gsm7",
      length: septets,
      parts: Math.ceil(septets / 153),
    };
  }

  const length = chars.length;
  if (length === 0) return { encoding: "unicode", length: 0, parts: 1 };
  if (length <= 70) return { encoding: "unicode", length, parts: 1 };
  return {
    encoding: "unicode",
    length,
    parts: Math.ceil(length / 67),
  };
}

export function computeSmsCost(
  parts: number,
  ratePerPart: Prisma.Decimal | number | string,
): Prisma.Decimal {
  const safeParts = Number.isFinite(parts) && parts > 0 ? Math.floor(parts) : 0;
  return new Prisma.Decimal(ratePerPart).mul(safeParts).toDecimalPlaces(2);
}
