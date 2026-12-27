export function normalizeBdPhoneDigits(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return null;

  // 01XXXXXXXXX -> 8801XXXXXXXXX for wa.me
  if (digits.startsWith("01") && digits.length === 11) {
    return `880${digits.slice(1)}`;
  }

  // 8801XXXXXXXXX
  if (digits.startsWith("8801") && digits.length === 13) {
    return digits;
  }

  // +880 / 880 already stripped to digits; allow other international-ish numbers
  if (digits.startsWith("880") && digits.length >= 12) {
    return digits;
  }

  // Fallback: if it looks like a local number with leading 0, keep for tel but wa.me needs country code.
  return digits;
}

export function buildTelHref(phone: string): string | null {
  const raw = phone.trim();
  if (!raw) return null;
  const digits = raw.replace(/[^\d+]/g, "");
  const digitCount = digits.replace(/\D/g, "").length;
  if (digitCount < 6) return null;
  return `tel:${digits}`;
}

export function buildWhatsAppHref(phone: string, message: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return null;

  let waDigits: string;
  if (digits.startsWith("01") && digits.length === 11) {
    waDigits = `880${digits.slice(1)}`;
  } else if (digits.startsWith("880")) {
    waDigits = digits;
  } else if (digits.startsWith("1") && digits.length === 10) {
    // unlikely, but avoid wrong prefix
    waDigits = `880${digits}`;
  } else if (digits.startsWith("0")) {
    // Unknown local format; best effort for BD-style numbers.
    waDigits = `880${digits.slice(1)}`;
  } else {
    waDigits = digits;
  }

  if (waDigits.length < 8) return null;
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`;
}

export function buildOrderWhatsAppMessage(args: {
  customerName: string;
  shopName: string;
  shopId: number;
  orderNumber: string;
  totalTaka: string;
}): string {
  return `Assalamu Alaikum ${args.customerName}, this is ${args.shopName} (Shop #${args.shopId}) regarding your order #${args.orderNumber} (Total: ${args.totalTaka}).`;
}
