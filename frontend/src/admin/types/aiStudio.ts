/* ================================================================
   AI Studio types — mirrors backend/src/schemas/aiStudio.schema.ts,
   backend/src/lib/aiContentGenerator.ts and
   backend/src/controllers/adminAiStudio.controller.ts verbatim.
   ================================================================ */

export type AiStudioTab =
  | "today"
  | "write"
  | "creative-kit"
  | "ad-doctor"
  | "library"
  | "settings"

export type AiWriteMode = "ad_copy" | "video_script" | "hooks"

export type AiAngle =
  | "offer"
  | "problem_solution"
  | "social_proof"
  | "urgency"
  | "story"

export type AiLanguage = "bangla_english" | "bangla" | "english"

export type AiTone = "friendly" | "premium" | "funny" | "urgent"

export type AiIdeaKind = "best_seller" | "low_stock" | "season"

export type AiIdeaBatch = "a" | "b"

export type AiLibraryFilter = "all" | AiWriteMode

export type AiStudioProduct = {
  id: number
  name: string
  category: string
  priceBdt: number
  stock: number
  salesCount: number
  isFeatured: boolean
  images: unknown
}

export type AiStudioProductsResponse = {
  items: AiStudioProduct[]
}

export type AiIdeaCard = {
  id: string
  kind: AiIdeaKind
  productId: number
  title: string
  description: string
  allowPictures: boolean
  product: {
    id: number
    name: string
    category: string
    priceBdt: number
    stock: number
    salesCount: number
  }
}

export type AiIdeasResponse = {
  batch: AiIdeaBatch
  date: string
  items: AiIdeaCard[]
  dismissedCount: number
}

export type AiDismissIdeaResponse = {
  ideaKey: string
  dismissedDate: string
}

export type AiRestoreIdeasResponse = {
  restoredCount: number
}

export type AiGenerateInput = {
  mode: AiWriteMode
  productId?: number | null
  topic?: string
  angle: AiAngle
  language: AiLanguage
  tone: AiTone
  count: 1 | 3 | 5
}

export type AiGeneratedDraft = {
  mode: AiWriteMode
  productId: number | null
  productName: string
  angle: AiAngle
  language: AiLanguage
  tone: AiTone
  title: string
  body: string
  createdAt: string
}

export type AiGenerateResponse = {
  items: AiGeneratedDraft[]
  usedToday: number
  dailyLimit: number
  providerMode: "template_preview"
}

export type AiContentItem = {
  id: number
  shopId: number
  productId: number | null
  productName: string
  mode: AiWriteMode
  angle: AiAngle
  language: AiLanguage
  tone: AiTone
  title: string
  body: string
  createdAt: string
}

export type AiLibraryCounts = {
  all: number
  ad_copy: number
  video_script: number
  hooks: number
}

export type AiLibraryResponse = {
  mode: AiLibraryFilter
  items: AiContentItem[]
  counts: AiLibraryCounts
}

export type AiCreateLibraryItemInput = {
  mode: AiWriteMode
  productId?: number | null
  productName: string
  angle: AiAngle
  language: AiLanguage
  tone: AiTone
  title: string
  body: string
}

export type AiStudioSettings = {
  id: number
  shopId: number
  voiceDescription: string
  avoidWords: string
  defaultLanguage: AiLanguage
  defaultTone: AiTone
  prepareIdeasNightly: boolean
  notifyIdeasReady: boolean
  autoWriteTopCopies: boolean
  dailyLimit: number
  createdAt: string
  updatedAt: string
  usedToday: number
  aiConnected: boolean
}

export type AiUpdateSettingsInput = {
  voiceDescription?: string
  avoidWords?: string
  defaultLanguage?: AiLanguage
  defaultTone?: AiTone
  prepareIdeasNightly?: boolean
  notifyIdeasReady?: boolean
  autoWriteTopCopies?: boolean
}

export type AiAdDoctorResponse = {
  connected: boolean
  summary: null
  rows: []
}

export function formatAiBdt(amount: number): string {
  return `৳${amount.toLocaleString("en-BD")}`
}

export function angleLabel(angle: AiAngle): string {
  const labels: Record<AiAngle, string> = {
    offer: "Offer",
    problem_solution: "Problem → Solution",
    social_proof: "Social proof",
    urgency: "Urgency",
    story: "Story",
  }
  return labels[angle]
}

export function languageLabel(language: AiLanguage): string {
  const labels: Record<AiLanguage, string> = {
    bangla_english: "Bangla + English",
    bangla: "Bangla",
    english: "English",
  }
  return labels[language]
}

export function toneLabel(tone: AiTone): string {
  const labels: Record<AiTone, string> = {
    friendly: "Friendly",
    premium: "Premium",
    funny: "Funny",
    urgent: "Urgent",
  }
  return labels[tone]
}

export function modeLabel(mode: AiWriteMode): string {
  const labels: Record<AiWriteMode, string> = {
    ad_copy: "Ad copy",
    video_script: "Video script",
    hooks: "Hooks",
  }
  return labels[mode]
}

type AiContentKeyInput = {
  mode: AiWriteMode
  productId: number | null
  productName: string
  angle: AiAngle
  language: AiLanguage
  tone: AiTone
  title: string
  body: string
}

/** Stable identity shared by generated drafts and saved library rows. */
export function getAiContentKey(item: AiContentKeyInput): string {
  return JSON.stringify([
    item.mode,
    item.productId,
    item.productName,
    item.angle,
    item.language,
    item.tone,
    item.title,
    item.body,
  ])
}
