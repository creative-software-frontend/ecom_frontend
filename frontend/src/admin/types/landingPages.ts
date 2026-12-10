export const LANDING_TEMPLATES = ["classic-cod", "minimal-offer"] as const
export const LANDING_STATUSES = ["draft", "published"] as const

export type LandingTemplate = (typeof LANDING_TEMPLATES)[number]
export type LandingStatus = (typeof LANDING_STATUSES)[number]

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
  config: LandingPageConfig
}

export type LandingPagesListResponse = {
  items: LandingPageItem[]
}
