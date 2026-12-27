import { z } from "zod";

export const LANDING_TEMPLATES = ["classic-cod", "minimal-offer"] as const;
export const LANDING_STATUSES = ["draft", "published"] as const;
export const LANDING_SECTION_TYPES = [
  "hero",
  "benefits",
  "why_us",
  "gallery",
  "reviews",
  "faq",
  "order_form",
] as const;

export type LandingTemplate = (typeof LANDING_TEMPLATES)[number];
export type LandingStatus = (typeof LANDING_STATUSES)[number];
export type LandingSectionType = (typeof LANDING_SECTION_TYPES)[number];

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, { error: "Use a #RRGGBB color." });

export const localUploadImageSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  },
  z
    .string()
    .refine(
      (value) =>
        /^\/uploads\/[a-zA-Z0-9/_-]+\.webp$/.test(value) &&
        !value.includes("..") &&
        !value.includes("//uploads/"),
      { error: "Image must be a local /uploads/...webp path." },
    )
    .nullable()
    .optional(),
);

const shortText = (max: number) => z.string().trim().max(max);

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
  });

const benefitItemSchema = z
  .object({
    title: shortText(100).min(1, { error: "Benefit title is required." }),
    description: shortText(300).default(""),
  })
  .strip();

const reviewItemSchema = z
  .object({
    name: shortText(80).min(1, { error: "Reviewer name is required." }),
    location: shortText(80).default(""),
    rating: z.coerce.number().int().min(1).max(5).default(5),
    comment: shortText(400).min(1, { error: "Review comment is required." }),
  })
  .strip();

const faqItemSchema = z
  .object({
    question: shortText(200).min(1, { error: "Question is required." }),
    answer: shortText(500).min(1, { error: "Answer is required." }),
  })
  .strip();

export const landingSectionItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    type: z.enum(LANDING_SECTION_TYPES),
    visible: z.boolean().default(true),
    label: z.string().trim().max(80).optional(),
  })
  .strip();

export type LandingSectionItem = z.infer<typeof landingSectionItemSchema>;

const benefitsBlockSchema = z
  .object({
    enabled: z.boolean().default(true),
    title: shortText(120).default("কেন আমাদের পণ্যটি সেরা?"),
    items: z.array(benefitItemSchema).max(8).default([]),
  })
  .strip()
  .default({ enabled: true, title: "কেন আমাদের পণ্যটি সেরা?", items: [] });

const whyUsBlockSchema = z
  .object({
    enabled: z.boolean().default(true),
    title: shortText(120).default("কেন আমরা?"),
    items: z.array(benefitItemSchema).max(8).default([]),
  })
  .strip()
  .default({ enabled: true, title: "কেন আমরা?", items: [] });

const defaultDesign = {
  showHeader: true,
  showFooter: true,
  buttonStyle: "rounded" as const,
};

export const landingPageConfigSchema = z
  .object({
    accentColor: z.preprocess(
      (value) => {
        if (value === null || value === undefined) return null;
        if (typeof value !== "string") return value;
        const trimmed = value.trim();
        return trimmed === "" ? null : trimmed;
      },
      hexColor.nullable().optional(),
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
  .strip();

export type LandingPageConfig = z.infer<typeof landingPageConfigSchema>;

export const DEFAULT_LANDING_PAGE_CONFIG: LandingPageConfig =
  landingPageConfigSchema.parse({});

/**
 * Legacy configs have no `sections` array, so derive the default ordered list
 * from each block's `enabled` flag (and whether `whyUs` has content).
 */
export function resolveLandingSections(
  config: LandingPageConfig,
): LandingSectionItem[] {
  if (config.sections && config.sections.length > 0) {
    return config.sections;
  }
  return [
    { id: "hero", type: "hero", visible: true },
    { id: "benefits", type: "benefits", visible: config.benefits.enabled },
    {
      id: "why-us",
      type: "why_us",
      visible: config.whyUs.enabled && config.whyUs.items.length > 0,
    },
    { id: "gallery", type: "gallery", visible: config.gallery.enabled },
    { id: "reviews", type: "reviews", visible: config.reviews.enabled },
    { id: "faq", type: "faq", visible: config.faq.enabled },
    { id: "order-form", type: "order_form", visible: true },
  ];
}

export const landingSlugSchema = z.preprocess(
  (value) => {
    if (value === "" || value === undefined || value === null) return null;
    if (typeof value === "string") return value.trim().toLowerCase();
    return value;
  },
  z
    .string()
    .min(2, { error: "Slug must be at least 2 characters." })
    .max(120, { error: "Slug must be at most 120 characters." })
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
      error: "Use lowercase letters, numbers and single hyphens only.",
    })
    .nullable(),
);

export const landingSeoSchema = z
  .object({
    metaTitle: shortText(160).default(""),
    metaDescription: shortText(320).default(""),
    ogImageUrl: localUploadImageSchema,
  })
  .strip()
  .default({ metaTitle: "", metaDescription: "", ogImageUrl: null });

const nullableProductId = z.preprocess(
  (value) => (value === "" || value === undefined ? null : value),
  z.coerce.number().int().positive().nullable(),
);

const landingProductIds = z
  .array(z.coerce.number().int().positive())
  .max(20)
  .optional();

export const createLandingPageSchema = z
  .object({
    title: z.string().trim().min(2, "Title is required.").max(150),
    template: z.enum(LANDING_TEMPLATES).default("classic-cod"),
    status: z.enum(LANDING_STATUSES).default("draft"),
    isPrimary: z.boolean().default(false),
    productId: nullableProductId.default(null),
    slug: landingSlugSchema.default(null),
    productIds: landingProductIds,
    seo: landingSeoSchema.optional(),
    config: landingPageConfigSchema.default(DEFAULT_LANDING_PAGE_CONFIG),
  })
  .strip();

export const updateLandingPageSchema = z
  .object({
    title: z.string().trim().min(2, "Title is required.").max(150),
    template: z.enum(LANDING_TEMPLATES),
    status: z.enum(LANDING_STATUSES),
    isPrimary: z.boolean(),
    productId: nullableProductId,
    slug: landingSlugSchema.default(null),
    productIds: landingProductIds,
    seo: landingSeoSchema.optional(),
    config: landingPageConfigSchema,
  })
  .strip();

export const updateLandingPageStatusSchema = z
  .object({
    status: z.enum(LANDING_STATUSES),
  })
  .strip();

export function formatLandingPageValidationErrors(
  error: z.ZodError,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!(key in errors)) errors[key] = issue.message;
  }
  return errors;
}
