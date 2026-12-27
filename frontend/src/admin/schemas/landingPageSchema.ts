import { z } from "zod"
import { LANDING_SECTION_TYPES } from "../types/landingPages"

export const LANDING_TEMPLATES = ["classic-cod", "minimal-offer"] as const
export const LANDING_STATUSES = ["draft", "published"] as const

export type LandingTemplate = (typeof LANDING_TEMPLATES)[number]
export type LandingStatus = (typeof LANDING_STATUSES)[number]
export type LandingSectionType = (typeof LANDING_SECTION_TYPES)[number]

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Use a #RRGGBB color.")

export const localUploadImageSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return null
    if (typeof value !== "string") return value
    const trimmed = value.trim()
    return trimmed === "" ? null : trimmed
  },
  z
    .string()
    .refine(
      (value) =>
        /^\/uploads\/[a-zA-Z0-9/_-]+\.webp$/.test(value) &&
        !value.includes("..") &&
        !value.includes("//uploads/"),
      "Image must be a local /uploads/...webp path."
    )
    .nullable()
    .optional()
)

const shortText = (max: number) => z.string().trim().max(max)

const heroSchema = z
  .object({
    badge: shortText(60).default(""),
    headline: shortText(180).default(""),
    subheadline: shortText(500).default(""),
    ctaText: shortText(60).default("অর্ডার করুন"),
    heroImageUrl: localUploadImageSchema,
  })
  .strip()
  .default({
    badge: "",
    headline: "",
    subheadline: "",
    ctaText: "অর্ডার করুন",
    heroImageUrl: null,
  })

const benefitItemSchema = z
  .object({
    title: shortText(100).min(1, "Benefit title is required."),
    description: shortText(300).default(""),
  })
  .strip()

const reviewItemSchema = z
  .object({
    name: shortText(80).min(1, "Reviewer name is required."),
    location: shortText(80).default(""),
    rating: z.coerce.number().int().min(1).max(5).default(5),
    comment: shortText(400).min(1, "Review comment is required."),
  })
  .strip()

const faqItemSchema = z
  .object({
    question: shortText(200).min(1, "Question is required."),
    answer: shortText(500).min(1, "Answer is required."),
  })
  .strip()

export const landingSectionItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    type: z.enum(LANDING_SECTION_TYPES),
    visible: z.boolean().default(true),
    label: z.string().trim().max(80).optional(),
  })
  .strip()

export type LandingSectionItem = z.infer<typeof landingSectionItemSchema>

const benefitsBlockSchema = z
  .object({
    enabled: z.boolean().default(true),
    title: shortText(120).default("কেন আমাদের পণ্যটি সেরা?"),
    items: z.array(benefitItemSchema).max(8).default([]),
  })
  .strip()
  .default({ enabled: true, title: "কেন আমাদের পণ্যটি সেরা?", items: [] })

const whyUsBlockSchema = z
  .object({
    enabled: z.boolean().default(true),
    title: shortText(120).default("কেন আমরা?"),
    items: z.array(benefitItemSchema).max(8).default([]),
  })
  .strip()
  .default({ enabled: true, title: "কেন আমরা?", items: [] })

const defaultDesign = {
  showHeader: true,
  showFooter: true,
  buttonStyle: "rounded" as const,
}

export const landingPageConfigSchema = z
  .object({
    accentColor: z.preprocess(
      (value) => {
        if (value === null || value === undefined) return null
        if (typeof value !== "string") return value
        const trimmed = value.trim()
        return trimmed === "" ? null : trimmed
      },
      hexColor.nullable().optional()
    ),
    hero: heroSchema,
    benefits: benefitsBlockSchema,
    whyUs: whyUsBlockSchema,
    gallery: z
      .object({
        enabled: z.boolean().default(true),
        title: shortText(120).default("পণ্যের ছবি"),
        images: z.array(localUploadImageSchema).max(8).default([]),
      })
      .strip()
      .default({ enabled: true, title: "পণ্যের ছবি", images: [] }),
    reviews: z
      .object({
        enabled: z.boolean().default(true),
        title: shortText(120).default("ক্রেতাদের মতামত"),
        items: z.array(reviewItemSchema).max(10).default([]),
      })
      .strip()
      .default({ enabled: true, title: "ক্রেতাদের মতামত", items: [] }),
    faq: z
      .object({
        enabled: z.boolean().default(true),
        title: shortText(120).default("সাধারণ জিজ্ঞাসা"),
        items: z.array(faqItemSchema).max(10).default([]),
      })
      .strip()
      .default({ enabled: true, title: "সাধারণ জিজ্ঞাসা", items: [] }),
    orderSection: z
      .object({
        title: shortText(150).default(""),
        subtitle: shortText(300).default(""),
        orderNote: shortText(300).default(""),
        ctaLabel: shortText(60).default("অর্ডার নিশ্চিত করুন"),
      })
      .strip()
      .default({
        title: "",
        subtitle: "",
        orderNote: "",
        ctaLabel: "অর্ডার নিশ্চিত করুন",
      }),
    contactBar: z
      .object({
        showCallButton: z.boolean().default(true),
        showWhatsappButton: z.boolean().default(true),
      })
      .strip()
      .default({ showCallButton: true, showWhatsappButton: true }),
    design: z
      .object({
        showHeader: z.boolean().default(true),
        showFooter: z.boolean().default(true),
        buttonStyle: z.enum(["rounded", "pill"]).default("rounded"),
      })
      .strip()
      .default(defaultDesign),
    sections: z.array(landingSectionItemSchema).max(20).optional(),
  })
  .strip()

export type LandingPageConfig = z.infer<typeof landingPageConfigSchema>

export const DEFAULT_LANDING_PAGE_CONFIG: LandingPageConfig =
  landingPageConfigSchema.parse({})

export const landingSlugSchema = z.preprocess(
  (value) => {
    if (value === "" || value === undefined || value === null) return null
    if (typeof value === "string") return value.trim().toLowerCase()
    return value
  },
  z
    .string()
    .min(2, "Slug must be at least 2 characters.")
    .max(120, "Slug must be at most 120 characters.")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
      error: "Use lowercase letters, numbers and single hyphens only.",
    })
    .nullable()
)

export const landingSeoSchema = z
  .object({
    metaTitle: shortText(160).default(""),
    metaDescription: shortText(320).default(""),
    ogImageUrl: localUploadImageSchema,
  })
  .strip()
  .default({ metaTitle: "", metaDescription: "", ogImageUrl: null })

const nullableProductId = z.preprocess(
  (value) => (value === "" || value === undefined ? null : value),
  z.coerce.number().int().positive().nullable()
)

const landingProductIds = z
  .array(z.coerce.number().int().positive())
  .max(20)
  .default([])

export const landingPageFormSchema = z
  .object({
    title: z.string().trim().min(2, "Title is required.").max(150),
    template: z.enum(LANDING_TEMPLATES).default("classic-cod"),
    status: z.enum(LANDING_STATUSES).default("draft"),
    isPrimary: z.boolean().default(false),
    productId: nullableProductId.default(null),
    slug: landingSlugSchema.default(null),
    productIds: landingProductIds,
    seo: landingSeoSchema,
    config: landingPageConfigSchema.default(DEFAULT_LANDING_PAGE_CONFIG),
  })
  .strip()
  .superRefine((value, ctx) => {
    if (value.status === "published" && value.productIds.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["productIds"],
        message: "Select at least one product before publishing this landing page.",
      })
    }
  })

export type LandingPageFormValues = z.infer<typeof landingPageFormSchema>

export function normalizeLandingPageConfig(value: unknown): LandingPageConfig {
  const parsed = landingPageConfigSchema.safeParse(value ?? {})
  return parsed.success ? parsed.data : DEFAULT_LANDING_PAGE_CONFIG
}

export function generateLandingSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
}
