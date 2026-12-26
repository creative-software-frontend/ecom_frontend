import { z } from "zod";
import { DELIVERY_AREAS } from "./order.schema.js";

function blankToNull(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? null : value;
}

const BD_MOBILE_PATTERN = /^01[3-9]\d{8}$/;

/** Accepts 01XXXXXXXXX, 8801XXXXXXXXX and +8801XXXXXXXXX. */
export function normalizeBdMobile(value: unknown): unknown {
  if (typeof value !== "string") return value;
  let normalized = value.trim();
  if (normalized.startsWith("+")) normalized = normalized.slice(1);
  if (normalized.startsWith("88")) normalized = normalized.slice(2);
  return normalized;
}

export const externalProductsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  q: z.string().trim().max(100).optional(),
});

export type ExternalProductsQuery = z.infer<typeof externalProductsQuerySchema>;

export const externalOrderSources = [
  "wordpress",
  "woocommerce",
  "website",
  "api",
] as const;

export const externalCreateOrderSchema = z.object({
  customerName: z.string().trim().min(1).max(120),
  customerPhone: z.preprocess(
    normalizeBdMobile,
    z
      .string()
      .trim()
      .regex(BD_MOBILE_PATTERN, "Enter a valid BD mobile number (01XXXXXXXXX)"),
  ),
  customerAddress: z.string().trim().min(3).max(500),
  deliveryArea: z.enum(DELIVERY_AREAS).default("Inside Dhaka"),
  deliveryCharge: z.coerce.number().int().min(0).max(100_000).optional(),
  discount: z.coerce.number().int().min(0).max(10_000_000).default(0),
  advance: z.coerce.number().int().min(0).max(10_000_000).default(0),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(1000),
        variantId: z.preprocess(
          (value) => (value === null || value === "" ? undefined : value),
          z.coerce.number().int().positive().optional(),
        ),
      }),
    )
    .min(1, "Add at least one product")
    .max(50),
  externalOrderId: z.preprocess(
    blankToNull,
    z.string().trim().max(100).nullable().optional(),
  ),
  remark: z.preprocess(
    blankToNull,
    z.string().trim().max(255).nullable().optional(),
  ),
  notes: z.preprocess(
    blankToNull,
    z.string().trim().max(500).nullable().optional(),
  ),
  landingPageId: z.preprocess(
    (value) =>
      value === "" || value === undefined || value === null ? null : value,
    z.coerce.number().int().positive().nullable(),
  ),
  source: z.enum(externalOrderSources).default("wordpress"),
});

export type ExternalCreateOrderInput = z.infer<typeof externalCreateOrderSchema>;
