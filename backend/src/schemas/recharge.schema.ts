import { z } from "zod";

const rechargeAmount = z.coerce
  .number()
  .finite()
  .positive("Amount must be greater than 0")
  .max(500_000)
  .transform((value) => Math.round(value * 100) / 100);

export const submitRechargeSchema = z.object({
  purpose: z.enum(["sms", "general"]),
  method: z.enum(["qr", "bkash", "nagad"]),
  accountNumber: z
    .string()
    .trim()
    .min(3, "Account or mobile number is required")
    .max(120),
  userTrxId: z
    .string()
    .trim()
    .min(3, "TrxID is required")
    .max(80)
    .transform((value) => value.toUpperCase()),
  amount: rechargeAmount,
  proofImageUrl: z
    .string()
    .trim()
    .regex(/^\/uploads\/[a-z0-9/_-]+\.webp$/i, "Upload proof image locally")
    .nullable()
    .optional(),
});

export type SubmitRechargeInput = z.infer<typeof submitRechargeSchema>;

export const shopRechargeListQuerySchema = z.object({
  purpose: z.enum(["sms", "general"]).optional(),
  status: z.enum(["all", "pending", "approved", "rejected"]).default("all"),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ShopRechargeListQuery = z.infer<
  typeof shopRechargeListQuerySchema
>;

export const superRechargeListQuerySchema = shopRechargeListQuerySchema.extend({
  purpose: z.enum(["all", "sms", "general"]).default("all"),
  shopId: z.coerce.number().int().positive().optional(),
});

export type SuperRechargeListQuery = z.infer<
  typeof superRechargeListQuerySchema
>;

export const updateRechargeAmountSchema = z.object({
  amount: rechargeAmount,
  adminNote: z.string().trim().max(500).nullable().optional(),
});

export type UpdateRechargeAmountInput = z.infer<
  typeof updateRechargeAmountSchema
>;

export const approveRechargeSchema = z.object({
  amount: rechargeAmount.optional(),
  adminNote: z.string().trim().max(500).nullable().optional(),
});

export type ApproveRechargeInput = z.infer<typeof approveRechargeSchema>;

export const rejectRechargeSchema = z.object({
  adminNote: z.string().trim().min(1, "Rejection reason is required").max(500),
});

export type RejectRechargeInput = z.infer<typeof rejectRechargeSchema>;
