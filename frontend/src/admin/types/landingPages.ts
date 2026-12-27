export const LANDING_TEMPLATES = ["classic-cod", "minimal-offer"] as const
export const LANDING_STATUSES = ["draft", "published"] as const
export const LANDING_SECTION_TYPES = [
  "hero",
  "benefits",
  "why_us",
  "gallery",
  "reviews",
  "faq",
  "order_form",
] as const

export type LandingTemplate = (typeof LANDING_TEMPLATES)[number]
export type LandingStatus = (typeof LANDING_STATUSES)[number]
export type LandingSectionType = (typeof LANDING_SECTION_TYPES)[number]

export type LandingSectionItem = {
  id: string
  type: LandingSectionType
  visible: boolean
  label?: string
}

export type LandingSeo = {
  metaTitle: string
  metaDescription: string
  ogImageUrl?: string | null
}

export type LandingDesign = {
  showHeader: boolean
  showFooter: boolean
  buttonStyle: "rounded" | "pill"
}

export type LandingBenefitItem = {
  title: string
  description: string
}

export type LandingReviewItem = {
  name: string
  location: string
  rating: number
  comment: string
}

export type LandingFaqItem = {
  question: string
  answer: string
}

export type LandingPageConfig = {
  accentColor?: string | null
  hero: {
    badge: string
    headline: string
    subheadline: string
    ctaText: string
    heroImageUrl?: string | null
  }
  benefits: {
    enabled: boolean
    title: string
    items: LandingBenefitItem[]
  }
  whyUs: {
    enabled: boolean
    title: string
    items: LandingBenefitItem[]
  }
  gallery: {
    enabled: boolean
    title: string
    images: Array<string | null | undefined>
  }
  reviews: {
    enabled: boolean
    title: string
    items: LandingReviewItem[]
  }
  faq: {
    enabled: boolean
    title: string
    items: LandingFaqItem[]
  }
  orderSection: {
    title: string
    subtitle: string
    orderNote: string
    ctaLabel: string
  }
  contactBar: {
    showCallButton: boolean
    showWhatsappButton: boolean
  }
  design: LandingDesign
  sections?: LandingSectionItem[]
}

export type LandingPageProductSummary = {
  id: number
  name: string
  slug: string
  currentPrice: number
  regularPrice: number
  inStock: boolean
  isActive: boolean
  isBlocked: boolean
  images: unknown
}

export type LandingPageItem = {
  id: number
  shopId: number
  productId: number | null
  slug: string | null
  productIds: number[]
  products: LandingPageProductSummary[]
  seo: LandingSeo
  title: string
  template: LandingTemplate
  status: LandingStatus
  isPrimary: boolean
  config: LandingPageConfig | unknown
  createdAt: string
  updatedAt: string
  product: LandingPageProductSummary | null
  orderCount: number
}

export type LandingPageWriteInput = {
  title: string
  template: LandingTemplate
  status: LandingStatus
  isPrimary: boolean
  productId: number | null
  slug: string | null
  productIds: number[]
  seo: LandingSeo
  config: LandingPageConfig
}

export type LandingPagesListResponse = {
  items: LandingPageItem[]
}

/**
 * Mirrors `resolveLandingSections` in `backend/src/schemas/landingPage.schema.ts`.
 * Legacy configs without an explicit `sections[]` derive their order and
 * visibility from the block flags.
 */
export function resolveLandingSections(
  config: LandingPageConfig
): LandingSectionItem[] {
  if (config.sections && config.sections.length > 0) {
    return config.sections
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
  ]
}
