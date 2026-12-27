import { z } from "zod";

/* ================================================================
   Shop customers + period reports query schemas, plus the shared
   Asia/Dhaka calendar helpers used to build report day boundaries.

   Dhaka is a fixed UTC+6 offset (no DST), so day keys are derived
   by shifting the UTC timestamp and slicing the ISO date string.
   ================================================================ */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Sales/revenue must exclude these terminal, non-revenue statuses. */
const EXCLUDED_SALES_STATUSES = new Set<string>(["cancelled", "returned"]);

export function isValidSaleStatus(status: string): boolean {
  return !EXCLUDED_SALES_STATUSES.has(status);
}

export const shopCustomerListQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100, "Search query must be 100 characters or fewer")
    .optional(),
  page: z.coerce
    .number({ error: "Page must be an integer" })
    .int("Page must be an integer")
    .min(1, "Page must be at least 1")
    .default(1),
  limit: z.coerce
    .number({ error: "Limit must be an integer" })
    .int("Limit must be an integer")
    .min(1, "Limit must be at least 1")
    .max(100, "Limit cannot exceed 100")
    .default(20),
});

export type ShopCustomerListQuery = z.infer<typeof shopCustomerListQuerySchema>;

export const shopCustomerDetailsQuerySchema = z.object({
  phone: z
    .string()
    .trim()
    .min(1, "Phone number is required")
    .max(32, "Phone number is too long"),
});

export type ShopCustomerDetailsQuery = z.infer<
  typeof shopCustomerDetailsQuerySchema
>;

export const REPORT_PERIODS = ["today", "7d", "30d", "month"] as const;

export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export const reportPeriodQuerySchema = z.object({
  period: z.enum(REPORT_PERIODS).default("30d"),
});

export type ReportPeriodQuery = z.infer<typeof reportPeriodQuerySchema>;

export const topProductsQuerySchema = reportPeriodQuerySchema.extend({
  limit: z.coerce
    .number({ error: "Limit must be an integer" })
    .int("Limit must be an integer")
    .min(1, "Limit must be at least 1")
    .max(20, "Limit cannot exceed 20")
    .default(10),
});

export type TopProductsQuery = z.infer<typeof topProductsQuerySchema>;

export interface ReportPeriodRange {
  period: ReportPeriod;
  /** Dhaka midnight for the first day of the period, as a UTC Date. */
  startDate: Date;
  /** Last millisecond of today in Dhaka, as a UTC Date. */
  endDate: Date;
  /** Continuous Dhaka `YYYY-MM-DD` keys, oldest first. */
  dayKeys: string[];
}

interface DateKeyParts {
  year: number;
  month: number;
  day: number;
}

function parseDateKey(key: string): DateKeyParts {
  return {
    year: Number(key.slice(0, 4)),
    month: Number(key.slice(5, 7)),
    day: Number(key.slice(8, 10)),
  };
}

function dateKeyFromParts(year: number, monthIndex: number, day: number): string {
  return new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
}

function shiftDateKey(key: string, days: number): string {
  const { year, month, day } = parseDateKey(key);
  return dateKeyFromParts(year, month - 1, day + days);
}

/** Dhaka midnight (00:00 +06:00) for a `YYYY-MM-DD` key. */
function dhakaDayStart(key: string): Date {
  const { year, month, day } = parseDateKey(key);
  return new Date(Date.UTC(year, month - 1, day) - DHAKA_OFFSET_MS);
}

/** `YYYY-MM-DD` calendar date for an instant, in Asia/Dhaka. */
export function toDhakaDateKey(date: Date): string {
  return new Date(date.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Short display label, e.g. `2 Dec`, for a Dhaka date key. */
export function formatDhakaDayLabel(key: string): string {
  const { year, month, day } = parseDateKey(key);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function resolveReportPeriod(
  period: ReportPeriod,
  now: Date = new Date(),
): ReportPeriodRange {
  const todayKey = toDhakaDateKey(now);

  let startKey: string;
  switch (period) {
    case "today":
      startKey = todayKey;
      break;
    case "7d":
      startKey = shiftDateKey(todayKey, -6);
      break;
    case "month": {
      const { year, month } = parseDateKey(todayKey);
      startKey = dateKeyFromParts(year, month - 1, 1);
      break;
    }
    case "30d":
    default:
      startKey = shiftDateKey(todayKey, -29);
      break;
  }

  const dayKeys: string[] = [];
  let cursor = startKey;
  while (cursor <= todayKey) {
    dayKeys.push(cursor);
    cursor = shiftDateKey(cursor, 1);
  }

  return {
    period,
    startDate: dhakaDayStart(startKey),
    endDate: new Date(dhakaDayStart(todayKey).getTime() + DAY_MS - 1),
    dayKeys,
  };
}
