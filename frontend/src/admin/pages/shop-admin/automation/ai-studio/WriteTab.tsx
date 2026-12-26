import { useEffect, useState } from "react"
import {
  Check,
  Clapperboard,
  Copy,
  PenLine,
  Sparkles,
  Bookmark,
  BookmarkCheck,
} from "lucide-react"
import { EmptyState } from "../../../../components/common/EmptyState"
import { ErrorState } from "../../../../components/common/ErrorState"
import { InlineNotice } from "../../../../components/common/InlineNotice"
import { LoadingState } from "../../../../components/common/LoadingState"
import {
  angleLabel,
  getAiContentKey,
  languageLabel,
  modeLabel,
  toneLabel,
  type AiAngle,
  type AiGeneratedDraft,
  type AiLanguage,
  type AiStudioProduct,
  type AiTone,
  type AiWriteMode,
} from "../../../../types/aiStudio"

type WriteTabProps = {
  mode: AiWriteMode
  productId: number | null
  topic: string
  angle: AiAngle
  language: AiLanguage
  tone: AiTone
  count: 1 | 3 | 5
  products: AiStudioProduct[]
  productsLoading: boolean
  productsError: string | null
  onRetryProducts: () => void
  usedToday: number
  dailyLimit: number
  results: AiGeneratedDraft[]
  savedKeys: Set<string>
  isGenerating: boolean
  generateError: string | null
  savingKey: string | null
  saveError: string | null
  canUpdate: boolean
  canCreate: boolean
  onModeChange: (mode: AiWriteMode) => void
  onProductChange: (productId: number | null) => void
  onTopicChange: (topic: string) => void
  onAngleChange: (angle: AiAngle) => void
  onLanguageChange: (language: AiLanguage) => void
  onToneChange: (tone: AiTone) => void
  onCountChange: (count: 1 | 3 | 5) => void
  onGenerate: () => void
  onSave: (draft: AiGeneratedDraft) => void
  onOpenSettings: () => void
}

const MODE_OPTIONS: { value: AiWriteMode; label: string; icon: typeof PenLine }[] = [
  { value: "ad_copy", label: "Ad copy", icon: PenLine },
  { value: "video_script", label: "Video script", icon: Clapperboard },
  { value: "hooks", label: "Hooks", icon: Sparkles },
]

const ANGLES: AiAngle[] = ["offer", "problem_solution", "social_proof", "urgency", "story"]
const LANGUAGES: AiLanguage[] = ["bangla_english", "bangla", "english"]
const TONES: AiTone[] = ["friendly", "premium", "funny", "urgent"]
const COUNTS: Array<1 | 3 | 5> = [1, 3, 5]

function SegmentedButton({
  active,
  label,
  onClick,
  icon: Icon,
}: {
  active: boolean
  label: string
  onClick: () => void
  icon?: typeof PenLine
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={[
        "inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors",
        active
          ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
          : "border-(--border-light) bg-(--bg-surface) text-(--text-primary) hover:bg-(--bg-surface-hover)",
      ].join(" ")}
    >
      {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
      {label}
    </button>
  )
}

export function WriteTab({
  mode,
  productId,
  topic,
  angle,
  language,
  tone,
  count,
  products,
  productsLoading,
  productsError,
  onRetryProducts,
  usedToday,
  dailyLimit,
  results,
  savedKeys,
  isGenerating,
  generateError,
  savingKey,
  saveError,
  canUpdate,
  canCreate,
  onModeChange,
  onProductChange,
  onTopicChange,
  onAngleChange,
  onLanguageChange,
  onToneChange,
  onCountChange,
  onGenerate,
  onSave,
  onOpenSettings,
}: WriteTabProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [copyErrorKey, setCopyErrorKey] = useState<string | null>(null)

  useEffect(() => {
    if (!copiedKey) return
    const timer = window.setTimeout(() => setCopiedKey(null), 1600)
    return () => window.clearTimeout(timer)
  }, [copiedKey])

  const limitReached = usedToday >= dailyLimit
  const writeDisabled = limitReached || isGenerating || !canUpdate
  const writeLabel = !canUpdate
    ? "No permission"
    : isGenerating
      ? "Writing..."
      : limitReached
        ? "Daily limit reached"
        : "Write it"

  const handleCopy = async (item: AiGeneratedDraft, key: string) => {
    const text = `${item.title}\n\n${item.body}`
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setCopyErrorKey(null)
    } catch {
      setCopyErrorKey(key)
      setCopiedKey(null)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-medium text-(--text-primary)">Mode</p>
            <div className="flex flex-wrap gap-2">
              {MODE_OPTIONS.map((option) => (
                <SegmentedButton
                  key={option.value}
                  active={mode === option.value}
                  label={option.label}
                  icon={option.icon}
                  onClick={() => onModeChange(option.value)}
                />
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="ai-studio-product"
              className="mb-2 block text-xs font-medium text-(--text-primary)"
            >
              Product
            </label>
            {productsError ? (
              <ErrorState
                message={productsError}
                onRetry={onRetryProducts}
                role="alert"
                className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
                messageClassName="text-xs"
                buttonClassName="mt-2 inline-flex h-7 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary)"
                retryLabel="Retry"
              />
            ) : productsLoading ? (
              <LoadingState className="flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-xs text-(--text-muted)">
                Loading products...
              </LoadingState>
            ) : (
              <select
                id="ai-studio-product"
                value={productId == null ? "" : String(productId)}
                onChange={(event) => {
                  const value = event.target.value
                  onProductChange(value === "" ? null : Number(value))
                }}
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
              >
                <option value="">— No product (write about a topic) —</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label
              htmlFor="ai-studio-topic"
              className="mb-2 block text-xs font-medium text-(--text-primary)"
            >
              About (optional)
            </label>
            <input
              id="ai-studio-topic"
              type="text"
              maxLength={200}
              value={topic}
              onChange={(event) => onTopicChange(event.target.value)}
              placeholder="Eid collection, free delivery inside Dhaka"
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) placeholder:text-(--text-muted) outline-none transition-colors focus:border-(--primary)"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-(--text-primary)">Angle</p>
            <div className="flex flex-wrap gap-2">
              {ANGLES.map((value) => (
                <SegmentedButton
                  key={value}
                  active={angle === value}
                  label={angleLabel(value)}
                  onClick={() => onAngleChange(value)}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-(--text-primary)">Language</p>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((value) => (
                <SegmentedButton
                  key={value}
                  active={language === value}
                  label={languageLabel(value)}
                  onClick={() => onLanguageChange(value)}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-(--text-primary)">Tone</p>
            <div className="flex flex-wrap gap-2">
              {TONES.map((value) => (
                <SegmentedButton
                  key={value}
                  active={tone === value}
                  label={toneLabel(value)}
                  onClick={() => onToneChange(value)}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-(--text-primary)">How many versions?</p>
            <div className="flex flex-wrap gap-2">
              {COUNTS.map((value) => (
                <SegmentedButton
                  key={value}
                  active={count === value}
                  label={String(value)}
                  onClick={() => onCountChange(value)}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onGenerate}
            disabled={writeDisabled}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {writeLabel}
          </button>

          {generateError ? (
            <div
              role="alert"
              className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
            >
              {generateError}
            </div>
          ) : null}

          <InlineNotice
            variant="success"
            message="Template preview mode is active. Drafts are generated by the server from your real product data without external AI API calls."
            onDismiss={onOpenSettings}
            dismissLabel="Open AI Studio settings"
            dismissText="Open Settings"
            className="flex flex-col gap-2 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2.5 text-xs text-(--text-muted)"
            dismissClassName="inline-flex h-7 w-fit items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            ariaLive="polite"
          />

          <p className="text-xs text-(--text-muted)">
            Today:{" "}
            <span className="font-medium text-(--text-primary) tabular-nums">
              {usedToday}/{dailyLimit}
            </span>{" "}
            AI writes used.
          </p>
        </div>
      </section>

      <section className="min-w-0 rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-(--text-primary)">Generated results</h2>
            <p className="mt-1 text-xs text-(--text-muted)">
              Review, copy, and save the versions you like.
            </p>
          </div>
          {results.length > 0 ? (
            <span className="rounded-md border border-(--border-light) bg-(--bg-app) px-2 py-1 text-xs text-(--text-muted)">
              <span className="tabular-nums">{results.length}</span>{" "}
              {results.length === 1 ? "version" : "versions"}
            </span>
          ) : null}
        </div>

        {saveError ? (
          <div
            role="alert"
            className="mb-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
          >
            {saveError}
          </div>
        ) : null}

        {results.length === 0 ? (
          <div className="rounded-md border border-(--border-light) bg-(--bg-app) px-6 py-12">
            <EmptyState
              title='Pick a product or topic and press "Write it"'
              description="Your generated versions will appear here."
              titleClassName="text-sm font-medium text-(--text-primary)"
              descriptionClassName="mx-auto mt-1 max-w-sm text-xs text-(--text-muted)"
              className="text-center"
            />
          </div>
        ) : (
          <div className="space-y-3">
            {results.map((item, index) => {
              const key = getAiContentKey(item)
              const isSaved = savedKeys.has(key)
              const isSaving = savingKey === key
              const isCopied = copiedKey === key
              const copyFailed = copyErrorKey === key
              const saveDisabled = isSaved || isSaving || !canCreate
              const saveLabel = isSaving
                ? "Saving..."
                : isSaved
                  ? "Saved"
                  : !canCreate
                    ? "No permission"
                    : "Save"
              return (
                <article
                  key={`${item.createdAt}-${index}`}
                  className="rounded-md border border-(--border-light) bg-(--bg-app) p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
                          {modeLabel(item.mode)}
                        </span>
                        <span className="text-xs text-(--text-muted)">{angleLabel(item.angle)}</span>
                        <span className="text-xs text-(--text-muted)">·</span>
                        <span className="text-xs text-(--text-muted)">{toneLabel(item.tone)}</span>
                        <span className="text-xs text-(--text-muted)">·</span>
                        <span className="text-xs text-(--text-muted)">{languageLabel(item.language)}</span>
                      </div>
                      <h3 className="mt-2 text-sm font-semibold text-(--text-primary)">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-(--text-muted)">
                        For: <span className="text-(--text-primary)">{item.productName}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy(item, key)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-(--status-delivered-text)" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {isCopied ? "Copied" : copyFailed ? "Copy failed" : "Copy"}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSave(item)}
                        disabled={saveDisabled}
                        className={[
                          "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                          isSaved
                            ? "border-(--border-light) bg-(--bg-surface) text-(--text-muted)"
                            : "border-(--primary) bg-(--primary-soft) text-(--primary) hover:bg-(--bg-surface)",
                        ].join(" ")}
                      >
                        {isSaved ? (
                          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {saveLabel}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-3">
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-(--text-primary)">
                      {item.body}
                    </p>
                  </div>
                  {copyFailed ? (
                    <p className="mt-2 text-xs text-(--status-cancelled-text)">
                      Could not copy to clipboard. Please select and copy manually.
                    </p>
                  ) : null}
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
