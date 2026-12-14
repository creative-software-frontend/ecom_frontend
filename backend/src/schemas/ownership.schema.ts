import { z } from "zod";

import { extractOwnershipKey } from "../lib/ownershipStorage.js";

function isPastIsoDate(value: string): boolean {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false;
  }

  const now = new Date();
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return date.getTime() < todayUtc;
}

const requiredKeySchema = z
  .string({ error: "Upload is required." })
  .trim()
  .min(1, "Upload is required.")
  .refine((value) => extractOwnershipKey(value) !== null, "Invalid document key.")
  .transform((value) => extractOwnershipKey(value) ?? value);

const optionalKeySchema = z
  .string()
  .trim()
  .refine(
    (value) => value.length === 0 || extractOwnershipKey(value) !== null,
    "Invalid document key.",
  )
  .transform((value) => extractOwnershipKey(value))
  .nullable()
  .optional();

const optionalNameSchema = z
  .string()
  .trim()
  .max(120)
  .nullable()
  .optional()
  .transform((value) => (typeof value === "string" && value.length === 0 ? null : value));

export const submitOwnershipSchema = z.object({
  profilePhotoKey: requiredKeySchema,
  nidFrontKey: requiredKeySchema,
  nidBackKey: requiredKeySchema,
  fullName: z.string().trim().min(3).max(120),
  nidNumber: z
    .string()
    .trim()
    .regex(/^(?:\d{10}|\d{13}|\d{17})$/, "Enter a valid NID number"),
  dateOfBirth: z
    .string()
    .trim()
    .refine(isPastIsoDate, "Enter a valid date of birth"),
  fatherOrHusbandName: optionalNameSchema,
  motherName: optionalNameSchema,
  address: z.string().trim().min(5).max(300),
  confirmed: z.literal(true, {
    error: "Confirm the declaration before submitting.",
  }),
});

export type SubmitOwnershipInput = z.infer<typeof submitOwnershipSchema>;

export const extractNidSchema = z
  .object({
    nidFrontKey: optionalKeySchema,
    nidBackKey: optionalKeySchema,
  })
  .refine(
    (value) =>
      (value.nidFrontKey !== null && value.nidFrontKey !== undefined) ||
      (value.nidBackKey !== null && value.nidBackKey !== undefined),
    { message: "Upload at least one NID image.", path: ["nidFrontKey"] },
  );

export type ExtractNidInput = z.infer<typeof extractNidSchema>;

export const approveOwnershipSchema = z.object({
  adminNote: z.string().trim().max(500).nullable().optional(),
});

export type ApproveOwnershipInput = z.infer<typeof approveOwnershipSchema>;

export const rejectOwnershipSchema = z.object({
  adminNote: z
    .string()
    .trim()
    .min(1, "Rejection reason is required.")
    .max(500),
});

export type RejectOwnershipInput = z.infer<typeof rejectOwnershipSchema>;

export const superOwnershipListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z
    .enum(["all", "pending", "verified", "rejected"])
    .default("all"),
});

export type SuperOwnershipListQuery = z.infer<
  typeof superOwnershipListQuerySchema
>;
