import { Prisma } from "../../generated/prisma/client.js";
import { z } from "zod";

/* ================================================================
   Meta Ads input validation (Zod v4).
   All shop scope comes from req.user.shopId — never from the client.
   Money values are normalised to exact decimal strings so no JS float
   arithmetic ever touches USD/BDT figures.
   ================================================================ */

export function decimalStringOrNumber(
  min: number | string,
  max: number | string,
  maxDecimals: number,
) {
  const minDecimal = new Prisma.Decimal(min);
  const maxDecimal = new Prisma.Decimal(max);

  return z
    .union(
      [
        z.string({ error: "Enter a valid number." }).trim(),
        z.number({ error: "Enter a valid number." }),
      ],
      { error: "Enter a valid number." },
    )
    .superRefine((value, ctx) => {
      const raw =
        typeof value === "number"
          ? Number.isFinite(value)
            ? value.toString()
            : ""
          : value;

      if (!/^-?\d+(\.\d+)?$/.test(raw)) {
        ctx.addIssue({ code: "custom", message: "Enter a valid number." });
        return;
      }

      const fraction = raw.split(".")[1] ?? "";
      if (fraction.length > maxDecimals) {
        ctx.addIssue({
          code: "custom",
          message: `Use at most ${maxDecimals} decimal places.`,
        });
        return;
      }

      const decimal = new Prisma.Decimal(raw);
      if (decimal.lt(minDecimal) || decimal.gt(maxDecimal)) {
        ctx.addIssue({
          code: "custom",
          message: `Enter a value between ${minDecimal.toString()} and ${maxDecimal.toString()}.`,
        });
      }
    })
    .transform((value) => {
      const raw = typeof value === "number" ? value.toString() : value;
      return new Prisma.Decimal(raw).toFixed(maxDecimals);
    });
}

export const usdAmountSchema = decimalStringOrNumber(0, 10_000_000, 2);
export const positiveUsdAmountSchema = decimalStringOrNumber("0.01", 10_000_000, 2);
export const usdRateSchema = decimalStringOrNumber("0.01", 10000, 4);
export const ctrSchema = decimalStringOrNumber(0, 100, 2);

const nonNegativeIntSchema = z
  .number({ error: "Enter a whole number." })
  .int({ error: "Enter a whole number." })
  .min(0, { error: "Value cannot be negative." });

const optionalPositiveIdSchema = z
  .number({ error: "Enter a valid ID." })
  .int({ error: "ID must be a whole number." })
  .positive({ error: "ID must be positive." })
  .nullable()
  .optional();

export const adAccountIdSchema = z
  .string({ error: "Enter a Meta ad account ID." })
  .trim()
  .regex(/^act_[A-Za-z0-9]+$/, {
    error: "Use the format act_ followed by account digits.",
  });

export const metaCampaignStatusSchema = z.enum(["active", "paused"], {
  error: "Select a valid campaign status.",
});

export const metaVerdictSchema = z.enum(["scale", "watch", "pause"], {
  error: "Select a valid verdict.",
});

export const metaCreativeFormatSchema = z.enum(
  ["Image 1:1", "Reel 9:16", "Carousel"],
  { error: "Select a valid creative format." },
);

export const metaCreativeStatusSchema = z.enum(["winner", "fresh", "fatigue"], {
  error: "Select a valid creative status.",
});

export const metaExpenseCategorySchema = z.enum(
  ["ads_spend", "boost", "creative"],
  { error: "Select a valid expense category." },
);

export const metaExpenseStatusSchema = z.enum(["pending", "synced"], {
  error: "Select a valid expense status.",
});

export const metaSyncFrequencySchema = z.enum(
  ["hourly", "every_6_hours", "manual"],
  { error: "Select a valid sync frequency." },
);

export const metaAttributionWindowSchema = z.enum(
  ["7d_click_1d_view", "1d_click"],
  { error: "Select a valid attribution window." },
);

export const metaAccountHealthSchema = z.enum(
  ["healthy", "warning", "restricted"],
  { error: "Select a valid account health status." },
);

export const isoDateSchema = z
  .string({ error: "Enter a valid date." })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Use YYYY-MM-DD date format." });

export const metaIdParamSchema = z.coerce
  .number({ error: "Enter a valid ID." })
  .int({ error: "ID must be a whole number." })
  .positive({ error: "ID must be positive." });

export const metaConnectSchema = z.strictObject({
  accountName: z
    .string({ error: "Enter an account name." })
    .trim()
    .min(1, { error: "Account name is required." })
    .max(150, { error: "Account name must be 150 characters or fewer." }),
  adAccountId: adAccountIdSchema,
  usdRate: usdRateSchema.optional(),
});

export const metaUpdateSettingsSchema = z.strictObject({
  accountName: z
    .string({ error: "Enter an account name." })
    .trim()
    .min(1, { error: "Account name is required." })
    .max(150, { error: "Account name must be 150 characters or fewer." })
    .optional(),
  adAccountId: adAccountIdSchema.optional(),
  usdRate: usdRateSchema.optional(),
  targetRealCpaBdt: z
    .number({ error: "Enter a whole number." })
    .int({ error: "Enter a whole number." })
    .min(0, { error: "Value cannot be negative." })
    .max(1_000_000, { error: "Value must be 1,000,000 or fewer." })
    .optional(),
  syncFrequency: metaSyncFrequencySchema.optional(),
  attributionWindow: metaAttributionWindowSchema.optional(),
});

export const metaUpdateLimitsSchema = z.strictObject({
  accountHealth: metaAccountHealthSchema.optional(),
  paymentCardLast4: z
    .string({ error: "Enter the last 4 card digits." })
    .regex(/^\d{4}$|^$/, { error: "Enter exactly 4 digits or leave blank." })
    .optional(),
  dailySpendLimitUsd: usdAmountSchema.optional(),
  monthlySpendLimitUsd: usdAmountSchema.optional(),
  currentDailySpendUsd: usdAmountSchema.optional(),
  currentMonthlySpendUsd: usdAmountSchema.optional(),
  maxActiveCampaigns: z
    .number({ error: "Enter a whole number." })
    .int({ error: "Enter a whole number." })
    .min(0, { error: "Value cannot be negative." })
    .max(10000, { error: "Value must be 10,000 or fewer." })
    .optional(),
  alertsEnabled: z.boolean({ error: "Enter a valid alert setting." }).optional(),
  spendCapWarningEnabled: z
    .boolean({ error: "Enter a valid warning setting." })
    .optional(),
  spendCapWarningPercent: z
    .number({ error: "Enter a whole number." })
    .int({ error: "Enter a whole number." })
    .min(0, { error: "Value cannot be negative." })
    .max(100, { error: "Value must be 100 or fewer." })
    .optional(),
  highReturnEnabled: z
    .boolean({ error: "Enter a valid high-return alert setting." })
    .optional(),
  highReturnRateAlertPercent: z
    .number({ error: "Enter a whole number." })
    .int({ error: "Enter a whole number." })
    .min(0, { error: "Value cannot be negative." })
    .max(100, { error: "Value must be 100 or fewer." })
    .optional(),
  highCpaEnabled: z
    .boolean({ error: "Enter a valid high-CPA alert setting." })
    .optional(),
  highRealCpaAlertBdt: z
    .number({ error: "Enter a whole number." })
    .int({ error: "Enter a whole number." })
    .min(0, { error: "Value cannot be negative." })
    .max(1_000_000, { error: "Value must be 1,000,000 or fewer." })
    .optional(),
});

export const metaCampaignsQuerySchema = z.object({
  q: z
    .string({ error: "Enter a valid search term." })
    .trim()
    .max(100, { error: "Search term must be 100 characters or fewer." })
    .optional(),
  verdict: z
    .enum(["all", "scale", "watch", "pause"], {
      error: "Select a valid verdict filter.",
    })
    .default("all"),
});

export const metaCreateCampaignSchema = z.strictObject({
  name: z
    .string({ error: "Enter a campaign name." })
    .trim()
    .min(1, { error: "Campaign name is required." })
    .max(200, { error: "Campaign name must be 200 characters or fewer." }),
  externalCampaignId: z
    .string({ error: "Enter a valid external campaign ID." })
    .trim()
    .max(100, { error: "External campaign ID must be 100 characters or fewer." })
    .nullable()
    .optional(),
  objective: z
    .string({ error: "Enter a valid objective." })
    .trim()
    .max(100, { error: "Objective must be 100 characters or fewer." })
    .optional(),
  status: metaCampaignStatusSchema.optional(),
  verdict: metaVerdictSchema.optional(),
  spendUsd: usdAmountSchema.optional(),
  clicks: nonNegativeIntSchema.optional(),
  ctr: ctrSchema.optional(),
  orders: nonNegativeIntSchema.optional(),
  delivered: nonNegativeIntSchema.optional(),
  returned: nonNegativeIntSchema.optional(),
  revenueBdt: nonNegativeIntSchema.optional(),
  recommendation: z
    .string({ error: "Enter a valid recommendation." })
    .trim()
    .max(500, { error: "Recommendation must be 500 characters or fewer." })
    .optional(),
});

export const metaUpdateCampaignSchema = metaCreateCampaignSchema.partial();

export const metaCampaignStatusBodySchema = z.strictObject({
  status: metaCampaignStatusSchema,
});

export const metaCreativesQuerySchema = z.object({
  format: z
    .enum(["all", "Image 1:1", "Reel 9:16", "Carousel"], {
      error: "Select a valid format filter.",
    })
    .default("all"),
});

export const metaCreateCreativeSchema = z.strictObject({
  campaignId: optionalPositiveIdSchema,
  title: z
    .string({ error: "Enter a creative title." })
    .trim()
    .min(1, { error: "Creative title is required." })
    .max(200, { error: "Creative title must be 200 characters or fewer." }),
  format: metaCreativeFormatSchema,
  campaignName: z
    .string({ error: "Enter a valid campaign name." })
    .trim()
    .max(200, { error: "Campaign name must be 200 characters or fewer." })
    .optional(),
  hook: z
    .string({ error: "Enter a valid hook." })
    .trim()
    .max(500, { error: "Hook must be 500 characters or fewer." })
    .optional(),
  spendUsd: usdAmountSchema.optional(),
  ctr: ctrSchema.optional(),
  orders: nonNegativeIntSchema.optional(),
  delivered: nonNegativeIntSchema.optional(),
  status: metaCreativeStatusSchema.optional(),
});

export const metaUpdateCreativeSchema = metaCreateCreativeSchema.partial();

export const metaExpensesQuerySchema = z.object({
  status: z
    .enum(["all", "pending", "synced"], {
      error: "Select a valid status filter.",
    })
    .default("all"),
});

export const metaCreateExpenseSchema = z.strictObject({
  campaignId: optionalPositiveIdSchema,
  expenseDate: isoDateSchema,
  campaignName: z
    .string({ error: "Enter a campaign name." })
    .trim()
    .min(1, { error: "Campaign name is required." })
    .max(200, { error: "Campaign name must be 200 characters or fewer." }),
  description: z
    .string({ error: "Enter a valid description." })
    .trim()
    .max(300, { error: "Description must be 300 characters or fewer." })
    .optional(),
  amountUsd: positiveUsdAmountSchema,
  category: metaExpenseCategorySchema.optional(),
});
