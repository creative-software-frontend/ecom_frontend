import { z } from "zod";

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.")
  .refine(isValidIsoDate, "Enter a valid calendar date.");

const optionalTrimmed = (max: number) =>
  z.preprocess((value) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

const nullableDescriptionSchema = z.preprocess((value) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}, z.string().max(500, "Description must be 500 characters or fewer.").nullable().optional());

const attachmentUrlSchema = z.preprocess((value) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}, z
  .string()
  .max(500, "Attachment URL is too long.")
  .refine((value) => {
    if (value.includes("..")) return false;
    if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("javascript:")) {
      return false;
    }
    return /^\/uploads\/(?:[a-z0-9_-]+\/)?[A-Za-z0-9._-]+\.webp$/i.test(value);
  }, "Attachment must be a local /uploads/...webp path.")
  .nullable()
  .optional());

export const expenseHeadInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(120, "Title must be 120 characters or fewer."),
  description: nullableDescriptionSchema,
});

export const expenseHeadUpdateSchema = expenseHeadInputSchema;

export const expenseHeadListQuerySchema = z.object({
  q: optionalTrimmed(100),
});

export const expenseVoucherInputSchema = z.object({
  headId: z.coerce.number().int().positive("Select an expense head."),
  date: isoDateSchema,
  amount: z.coerce
    .number({ message: "Amount is required." })
    .finite("Amount must be a valid number.")
    .positive("Amount must be greater than 0.")
    .max(99_999_999.99, "Amount is too large.")
    .transform((value) => Math.round(value * 100) / 100),
  details: z.string().trim().min(1, "Details are required.").max(500, "Details must be 500 characters or fewer."),
  attachmentUrl: attachmentUrlSchema,
});

export const expenseVoucherListQuerySchema = z
  .object({
    q: optionalTrimmed(100),
    headId: z.coerce.number().int().positive().optional(),
    dateFrom: isoDateSchema.optional(),
    dateTo: isoDateSchema.optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .superRefine((value, ctx) => {
    if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo) {
      ctx.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "dateTo must be on or after dateFrom.",
      });
    }
  });

export type ExpenseHeadInput = z.infer<typeof expenseHeadInputSchema>;
export type ExpenseVoucherInput = z.infer<typeof expenseVoucherInputSchema>;
export type ExpenseVoucherListQuery = z.infer<typeof expenseVoucherListQuerySchema>;

export function formatExpenseValidationErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}
