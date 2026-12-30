import { useState } from "react"
import { Link } from "react-router"
import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form"
import { Code2, ExternalLink, KeyRound, WandSparkles } from "lucide-react"
import { ImageUploadField } from "../../common/ImageUploadField"
import {
  generateLandingSlug,
  type LandingPageFormValues,
} from "../../../schemas/landingPageSchema"
import {
  resolveLandingSections,
  type LandingPageConfig,
  type LandingSeo,
} from "../../../types/landingPages"
import {
  BuilderField,
  CopyButton,
  cardClass,
  inputClass,
  textareaClass,
} from "./builderUtils"

export type LandingSeoPanelProps = {
  shopSlug: string | null
  landingId?: number
  title: string
  slug: string | null
  seo: LandingSeo
  config: LandingPageConfig
  productIds: number[]
  errors: FieldErrors<LandingPageFormValues>
  register: UseFormRegister<LandingPageFormValues>
  control: Control<LandingPageFormValues>
  onSlugChange: (slug: string | null) => void
}

export function LandingSeoPanel({
  shopSlug,
  landingId,
  title,
  slug,
  seo,
  config,
  productIds,
  errors,
  register,
  control,
  onSlugChange,
}: LandingSeoPanelProps) {
  const [showPayload, setShowPayload] = useState(false)
  const origin = window.location.origin
  const shopSegment = shopSlug ?? "<shopSlug>"
  const slugSegment = slug?.trim() || (landingId ? String(landingId) : "<id>")
  const externalSegment =
    slug?.trim() || (landingId ? String(landingId) : "primary")

  const publicApiUrl = `${origin}/api/storefront/${shopSegment}/landing/${slugSegment}`
  const externalApiUrl = `${origin}/s/${shopSegment}/api/landing-pages/${externalSegment}`
  const orderSubmitUrl = `${origin}/s/${shopSegment}/api/orders`

  const payload = {
    slug: slug?.trim() || null,
    title,
    seo: {
      metaTitle: seo.metaTitle,
      metaDescription: seo.metaDescription,
      ogImageUrl: seo.ogImageUrl ?? null,
    },
    design: config.design,
    productIds,
    sections: resolveLandingSections(config),
  }

  return (
    <div className="space-y-4">
      <div className={`${cardClass} p-4`}>
        <h2 className="text-sm font-semibold text-(--text-primary)">
          URL Slug
        </h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          Optional custom URL segment. Leave empty to address the page by ID.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <BuilderField label="Slug" error={errors.slug?.message}>
              <input
                className={inputClass}
                value={slug ?? ""}
                onChange={(event) => onSlugChange(event.target.value)}
                placeholder="e.g. summer-cod-offer"
                aria-label="Landing page slug"
              />
            </BuilderField>
          </div>
          <button
            type="button"
            onClick={() => onSlugChange(generateLandingSlug(title) || null)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
          >
            <WandSparkles className="size-3.5" />
            Auto-generate from title
          </button>
        </div>
        <p className="mt-2 text-xs text-(--text-muted)">
          2–120 characters, lowercase letters, numbers and single hyphens only
          (e.g. <span className="font-medium">summer-offer</span>). Slugs must
          be unique within the shop.
        </p>
      </div>

      <div className={`${cardClass} space-y-3 p-4`}>
        <h2 className="text-sm font-semibold text-(--text-primary)">
          Search & Social Metadata
        </h2>
        <BuilderField label="Meta Title" error={errors.seo?.metaTitle?.message}>
          <input
            className={inputClass}
            {...register("seo.metaTitle")}
            placeholder="Leave empty to use the page title"
          />
        </BuilderField>
        <BuilderField
          label="Meta Description"
          error={errors.seo?.metaDescription?.message}
        >
          <textarea
            className={textareaClass}
            {...register("seo.metaDescription")}
            placeholder="Short description for search results and link previews"
          />
        </BuilderField>
        <Controller
          control={control}
          name="seo.ogImageUrl"
          render={({ field }) => (
            <ImageUploadField
              label="Open Graph Image (optional)"
              value={field.value}
              onChange={(url) => field.onChange(url)}
              folder="landing"
              aspect="banner"
              hint="Used when this landing link is shared on social media."
              error={errors.seo?.ogImageUrl?.message}
            />
          )}
        />
      </div>

      <div className={`${cardClass} p-4`}>
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-(--text-primary)">
            Headless API Integration
          </h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Consume this landing page from a custom storefront or submit orders
            from an external integration.
          </p>
        </div>

        <div className="space-y-3">
          <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-(--text-primary)">
                  Public Storefront API URL
                </p>
                <p className="mt-0.5 text-xs text-(--text-muted)">
                  No API key required — returns the rendered landing payload.
                </p>
              </div>
              <CopyButton value={publicApiUrl} label="Public API URL" />
            </div>
            <p className="mt-2 overflow-x-auto rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-1.5 font-mono text-xs text-(--text-primary)">
              {publicApiUrl}
            </p>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-(--text-primary)">
                  External Shop API URL
                </p>
                <p className="mt-0.5 text-xs text-(--text-muted)">
                  Requires the <span className="font-mono">api-key</span>{" "}
                  header.
                </p>
              </div>
              <CopyButton value={externalApiUrl} label="External API URL" />
            </div>
            <p className="mt-2 overflow-x-auto rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-1.5 font-mono text-xs text-(--text-primary)">
              {externalApiUrl}
            </p>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-(--text-primary)">
                  External Order Submit URL
                </p>
                <p className="mt-0.5 text-xs text-(--text-muted)">
                  Requires <span className="font-mono">api-key</span>; include
                  an optional <span className="font-mono">landingPageId</span>{" "}
                  field to attribute the order to this landing page.
                </p>
              </div>
              <CopyButton value={orderSubmitUrl} label="Order Submit URL" />
            </div>
            <p className="mt-2 overflow-x-auto rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-1.5 font-mono text-xs text-(--text-primary)">
              {orderSubmitUrl}
            </p>
            <Link
              to="/shop/settings/plugin"
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-(--primary) hover:underline"
            >
              <KeyRound className="size-3.5" />
              API Key Settings
              <ExternalLink className="size-3" />
            </Link>
          </div>
        </div>

        <div className="mt-4 border-t border-(--border-light) pt-3">
          <button
            type="button"
            onClick={() => setShowPayload((prev) => !prev)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
          >
            <Code2 className="size-3.5" />
            {showPayload ? "Hide Live JSON Payload" : "Show Live JSON Payload"}
          </button>
          {showPayload ? (
            <pre className="mt-3 max-h-96 overflow-auto rounded-md border border-(--border-light) bg-(--bg-app) p-3 font-mono text-xs leading-5 text-(--text-primary)">
              {JSON.stringify(payload, null, 2)}
            </pre>
          ) : null}
        </div>
      </div>
    </div>
  )
}
