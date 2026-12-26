import { useState } from "react"
import { Check, Sparkles } from "lucide-react"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import {
  languageLabel,
  toneLabel,
  type AiLanguage,
  type AiStudioSettings,
  type AiTone,
  type AiUpdateSettingsInput,
} from "../../../../types/aiStudio"

type PillOption<T> = { value: T; label: string }

const LANGUAGE_OPTIONS: readonly PillOption<AiLanguage>[] = [
  { value: "bangla_english", label: languageLabel("bangla_english") },
  { value: "bangla", label: languageLabel("bangla") },
  { value: "english", label: languageLabel("english") },
]

const TONE_OPTIONS: readonly PillOption<AiTone>[] = [
  { value: "friendly", label: toneLabel("friendly") },
  { value: "premium", label: toneLabel("premium") },
  { value: "funny", label: toneLabel("funny") },
  { value: "urgent", label: toneLabel("urgent") },
]

type SegmentedPillsProps<T> = {
  legend: string
  options: readonly PillOption<T>[]
  value: T
  onChange: (value: T) => void
}

function SegmentedPills<T extends string>({
  legend,
  options,
  value,
  onChange,
}: SegmentedPillsProps<T>) {
  return (
    <fieldset>
      <legend className="text-xs font-medium text-(--text-primary)">
        {legend}
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={[
                "inline-flex h-8 items-center justify-center rounded-md border px-3 text-xs font-medium transition-colors",
                selected
                  ? "border-(--primary) bg-(--primary) text-white"
                  : "border-(--border-light) bg-(--bg-surface) text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)",
              ].join(" ")}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

type SwitchRowProps = {
  title: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

function SwitchRow({
  title,
  description,
  checked,
  disabled,
  onChange,
}: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-(--border-light) py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-(--text-primary)">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={[
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
          disabled ? "cursor-not-allowed opacity-50" : "",
          checked
            ? "border-primary bg-primary"
            : "border-(--border-light) bg-(--border-hover)",
        ].join(" ")}
      >
        <span
          className={[
            "inline-block h-4 w-4 transform rounded-full bg-(--bg-surface) transition-transform",
            checked ? "translate-x-6" : "translate-x-1",
          ].join(" ")}
        />
      </button>
    </div>
  )
}

type SettingsTabProps = {
  shopName: string
  settings: AiStudioSettings | undefined
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  canUpdate: boolean
  isSaving: boolean
  saveError: string | null
  saveSuccess: boolean
  onSave: (input: AiUpdateSettingsInput, onDone?: () => void) => void
}

export function SettingsTab({
  shopName,
  settings,
  isLoading,
  errorMessage,
  onRetry,
  canUpdate,
  isSaving,
  saveError,
  saveSuccess,
  onSave,
}: SettingsTabProps) {
  const [draft, setDraft] = useState<AiUpdateSettingsInput | null>(null)

  const voiceDescription =
    draft?.voiceDescription ?? settings?.voiceDescription ?? ""
  const avoidWords = draft?.avoidWords ?? settings?.avoidWords ?? ""
  const defaultLanguage =
    draft?.defaultLanguage ?? settings?.defaultLanguage ?? "bangla_english"
  const defaultTone = draft?.defaultTone ?? settings?.defaultTone ?? "friendly"
  const prepareIdeasNightly =
    draft?.prepareIdeasNightly ?? settings?.prepareIdeasNightly ?? false
  const notifyIdeasReady =
    draft?.notifyIdeasReady ?? settings?.notifyIdeasReady ?? false
  const aiConnected = settings?.aiConnected ?? false
  const controlsDisabled = !canUpdate || isSaving || isLoading || !settings

  const updateDraft = (patch: AiUpdateSettingsInput) => {
    setDraft((current) => ({ ...current, ...patch }))
  }

  const clearDraftField = (
    field: "prepareIdeasNightly" | "notifyIdeasReady"
  ) => {
    setDraft((current) => {
      if (!current) return null
      const next: AiUpdateSettingsInput = { ...current }
      delete next[field]
      return Object.keys(next).length > 0 ? next : null
    })
  }

  const handleToggle = (
    field: "prepareIdeasNightly" | "notifyIdeasReady",
    checked: boolean
  ) => {
    if (field === "prepareIdeasNightly") {
      onSave({ prepareIdeasNightly: checked }, () => clearDraftField(field))
    } else {
      onSave({ notifyIdeasReady: checked }, () => clearDraftField(field))
    }
  }

  const handleSaveBrandVoice = () => {
    onSave(
      {
        voiceDescription,
        avoidWords,
        defaultLanguage,
        defaultTone,
      },
      () => setDraft(null)
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <h2 className="text-base font-semibold text-(--text-primary)">
          Brand voice
        </h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          Set the tone your AI Studio drafts should follow.
        </p>

        {isLoading ? (
          <LoadingState className="mt-5 rounded-md border border-(--border-light) bg-(--bg-app) px-4 py-8 text-center text-sm text-(--text-muted)">
            Loading AI Studio settings...
          </LoadingState>
        ) : errorMessage ? (
          <ErrorState
            message={errorMessage}
            onRetry={onRetry}
            role="alert"
            className="mt-5 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-6 text-center"
            messageClassName="text-sm text-(--status-cancelled-text)"
            buttonClassName="mt-3 inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
          />
        ) : (
          <div className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="brand-shop-name"
                className="text-xs font-medium text-(--text-primary)"
              >
                Shop name
              </label>
              <input
                id="brand-shop-name"
                type="text"
                readOnly
                value={shopName}
                className="mt-2 h-9 w-full cursor-default rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm text-(--text-muted)"
              />
              <p className="mt-1 text-xs text-(--text-muted)">
                Shop name comes from your store profile.
              </p>
            </div>

            <div>
              <label
                htmlFor="brand-voice-description"
                className="text-xs font-medium text-(--text-primary)"
              >
                How should your shop sound?
              </label>
              <textarea
                id="brand-voice-description"
                rows={3}
                maxLength={1000}
                disabled={controlsDisabled}
                value={voiceDescription}
                onChange={(event) =>
                  updateDraft({ voiceDescription: event.target.value })
                }
                className="mt-2 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) disabled:cursor-not-allowed disabled:opacity-60"
              />
              <p className="mt-1 text-xs text-(--text-muted)">
                e.g. Polite, short sentences, friendly tone for COD shoppers.
              </p>
            </div>

            <div>
              <label
                htmlFor="brand-avoid-words"
                className="text-xs font-medium text-(--text-primary)"
              >
                Words / topics to avoid
              </label>
              <input
                id="brand-avoid-words"
                type="text"
                maxLength={500}
                disabled={controlsDisabled}
                value={avoidWords}
                onChange={(event) =>
                  updateDraft({ avoidWords: event.target.value })
                }
                placeholder="e.g. cheap, guaranteed"
                className="mt-2 h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) placeholder:text-(--text-muted) disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            <SegmentedPills
              legend="Default language"
              options={LANGUAGE_OPTIONS}
              value={defaultLanguage}
              onChange={(value) => {
                if (!controlsDisabled) updateDraft({ defaultLanguage: value })
              }}
            />

            <SegmentedPills
              legend="Default tone"
              options={TONE_OPTIONS}
              value={defaultTone}
              onChange={(value) => {
                if (!controlsDisabled) updateDraft({ defaultTone: value })
              }}
            />

            <div>
              <button
                type="button"
                onClick={handleSaveBrandVoice}
                disabled={controlsDisabled}
                className="inline-flex h-9 items-center rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving ? "Saving..." : "Save brand voice"}
              </button>
              {saveError ? (
                <p
                  role="alert"
                  className="mt-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
                >
                  {saveError}
                </p>
              ) : null}
              {saveSuccess ? (
                <p
                  role="status"
                  className="mt-3 inline-flex items-center gap-2 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-3 py-2 text-xs text-(--status-pending-text)"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Settings saved.
                </p>
              ) : null}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <h2 className="text-base font-semibold text-(--text-primary)">
          Automation
        </h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          Decide what runs on its own once the shop data is connected.
        </p>

        <div className="mt-5">
          <SwitchRow
            title="Prepare ideas every night"
            description="Auto-generate fresh daily ideas from your shop data."
            checked={prepareIdeasNightly}
            disabled={controlsDisabled}
            onChange={(checked) => handleToggle("prepareIdeasNightly", checked)}
          />
          <SwitchRow
            title="Notify me when ideas are ready"
            description="Receive a morning notification when new ideas are ready."
            checked={notifyIdeasReady}
            disabled={controlsDisabled}
            onChange={(checked) => handleToggle("notifyIdeasReady", checked)}
          />
          <SwitchRow
            title="Also write ad copy automatically"
            description="Auto-draft copy for the top 3 ideas nightly. Off by default and disabled until AI is connected."
            checked={aiConnected && (settings?.autoWriteTopCopies ?? false)}
            disabled={!aiConnected || controlsDisabled}
            onChange={() => undefined}
          />
        </div>

        <div className="mt-4 space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-muted)">
          <div className="flex items-center justify-between gap-2">
            <span>AI connection</span>
            <span className="font-medium text-(--text-primary)">
              {aiConnected ? "Connected" : "Not connected"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Today's AI writes</span>
            <span className="font-medium text-(--text-primary) tabular-nums">
              {settings?.usedToday ?? 0}/{settings?.dailyLimit ?? 40}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-3 py-2 text-xs text-(--status-pending-text)">
          <Sparkles
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>
            Template preview mode is active. Saved settings apply to your shop
            immediately.
          </span>
        </div>
      </section>
    </div>
  )
}
