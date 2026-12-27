import { useState, type ReactNode } from "react"
import type {
  FieldErrors,
  UseFormRegister,
  UseFormSetValue,
} from "react-hook-form"
import { Check, Copy } from "lucide-react"
import { productImages } from "@/lib/storefrontApi"
import { InlineNotice } from "../../common/InlineNotice"
import { FieldError, FieldLabel } from "../../settings/SettingsField"
import type { LandingPageFormValues } from "../../../schemas/landingPageSchema"
import type {
  LandingPageProductSummary,
  LandingSectionItem,
  LandingSectionType,
} from "../../../types/landingPages"
import type { Product } from "../../../types/product"

export const inputClass =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-sm text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60"

export const textareaClass =
  "min-h-24 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-2 text-sm text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60"

export const cardClass = "rounded-md border border-(--border-light) bg-(--bg-surface)"

export const SECTION_META: Record<
  LandingSectionType,
  { label: string; description: string; baseId: string }
> = {
  hero: {
    label: "Hero",
    description: "Headline, offer copy, CTA and hero image.",
    baseId: "hero",
  },
  benefits: {
    label: "Benefits",
    description: "Short reasons to buy, shown in cards.",
    baseId: "benefits",
  },
  why_us: {
    label: "Why Us",
    description: "Trust points that explain why shoppers choose you.",
    baseId: "why-us",
  },
  gallery: {
    label: "Gallery",
    description: "Up to 8 product photos.",
    baseId: "gallery",
  },
  reviews: {
    label: "Reviews",
    description: "Customer quotes with 1–5 star ratings.",
    baseId: "reviews",
  },
  faq: {
    label: "FAQ",
    description: "Answers to common pre-checkout questions.",
    baseId: "faq",
  },
  order_form: {
    label: "Order Form",
    description: "Multi-product COD checkout preview and contact bar.",
    baseId: "order-form",
  },
}

/** Storefront accent swatches — rendered as the user's chosen storefront color. */
export const ACCENT_PRESETS = [
  "#0D9488",
  "#0F766E",
  "#2563EB",
  "#7C3AED",
  "#DC2626",
  "#EA580C",
  "#111827",
] as const

export const DEFAULT_PREVIEW_ACCENT = "#0D9488"

export type BuilderFormControls = {
  register: UseFormRegister<LandingPageFormValues>
  setValue: UseFormSetValue<LandingPageFormValues>
  errors: FieldErrors<LandingPageFormValues>
}

export type LandingPreviewProduct = {
  id: number
  name: string
  slug?: string
  currentPrice: number
  regularPrice: number
  inStock: boolean
  stockQuantity?: number
  images: string[]
  shortDescription?: string | null
  isFreeShipping?: boolean
}

export function toPreviewProduct(
  product: Product | LandingPageProductSummary
): LandingPreviewProduct {
  return {
    id: product.id,
    name: product.name,
    slug: "slug" in product ? product.slug : undefined,
    currentPrice: product.currentPrice,
    regularPrice: product.regularPrice,
    inStock: product.inStock,
    stockQuantity: "stockQuantity" in product ? product.stockQuantity : undefined,
    images: productImages(product.images),
    shortDescription:
      "shortDescription" in product ? product.shortDescription : null,
    isFreeShipping:
      "isFreeShipping" in product ? Boolean(product.isFreeShipping) : false,
  }
}

export function createSectionItem(
  type: LandingSectionType,
  existing: readonly LandingSectionItem[]
): LandingSectionItem {
  const base = SECTION_META[type].baseId
  const taken = new Set(existing.map((section) => section.id))
  if (!taken.has(base)) {
    return { id: base, type, visible: true }
  }
  let id = `${base}-${Date.now().toString(36).slice(-5)}`
  while (taken.has(id)) {
    id = `${base}-${Math.random().toString(36).slice(2, 7)}`
  }
  return { id: id.slice(0, 64), type, visible: true }
}

export function isHexColor(value: string | null | undefined): value is string {
  return typeof value === "string" && /^#[0-9A-Fa-f]{6}$/.test(value)
}

export function BuilderField({
  label,
  htmlFor,
  required,
  error,
  children,
}: {
  label: string
  htmlFor?: string
  required?: boolean
  error?: string
  children: ReactNode
}) {
  return (
    <div>
      {htmlFor ? (
        <FieldLabel htmlFor={htmlFor} required={required}>
          {label}
        </FieldLabel>
      ) : (
        <p className="mb-1.5 text-xs font-semibold text-(--text-primary)">
          {label}
          {required ? (
            <span className="ml-1 text-(--status-cancelled-text)">*</span>
          ) : null}
        </p>
      )}
      {children}
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  )
}

export function CopyButton({
  value,
  label,
  className,
}: {
  value: string
  label: string
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value)
      setError(null)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
      setError(`Could not copy ${label.toLowerCase()}.`)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void handleCopy()}
        className={
          className ??
          "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
        }
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
      {error ? (
        <InlineNotice
          variant="error"
          message={error}
          dismissLabel="Dismiss copy error"
          onDismiss={() => setError(null)}
          className="text-xs text-(--status-cancelled-text)"
        />
      ) : null}
    </div>
  )
}
