import { useState } from "react"
import { Check, Sparkles } from "lucide-react"
import {
  languageLabel,
  toneLabel,
  type AutomationSettings,
  type BrandVoiceSettings,
  type Language,
  type Tone,
} from "./aiStudioMock"

type PillOption<T> = { value: T; label: string }

const LANGUAGE_OPTIONS: readonly PillOption<Language>[] = [
  { value: "bangla_english", label: languageLabel("bangla_english") },
  { value: "bangla", label: languageLabel("bangla") },
  { value: "english", label: languageLabel("english") },
]

const TONE_OPTIONS: readonly PillOption<Tone>[] = [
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
      <legend className="text-xs font-medium text-(--text-primary)">{legend}</legend>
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

function SwitchRow({ title, description, checked, disabled, onChange }: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-(--border-light) py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-(--text-primary)">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">{description}</p>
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
            ? "border-(--primary) bg-(--primary)"
            : "border-(--border-light) bg-(--bg-app)",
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
  brandVoice: BrandVoiceSettings
  onBrandVoiceChange: (value: BrandVoiceSettings) => void
  automationSettings: AutomationSettings
  onAutomationChange: (value: AutomationSettings) => void
}

export function SettingsTab({
  brandVoice,
  onBrandVoiceChange,
  automationSettings,
  onAutomationChange,
}: SettingsTabProps) {
  const [saved, setSaved] = useState(false)

  const updateBrandVoice = (patch: Partial<BrandVoiceSettings>) => {
    setSaved(false)
    onBrandVoiceChange({ ...brandVoice, ...patch })
  }

  const updateAutomation = (patch: Partial<AutomationSettings>) => {
    onAutomationChange({ ...automationSettings, ...patch })
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <h2 className="text-base font-semibold text-(--text-primary)">Brand voice</h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          Set the tone your AI Studio drafts should follow. Preview session only.
        </p>

        <div className="mt-5 space-y-5">
          <div>
            <label htmlFor="brand-shop-name" className="text-xs font-medium text-(--text-primary)">
              Shop name
            </label>
            <input
              id="brand-shop-name"
              type="text"
              value={brandVoice.shopName}
              onChange={(event) => updateBrandVoice({ shopName: event.target.value })}
              className="mt-2 h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary)"
            />
          </div>

          <div>
            <label htmlFor="brand-voice-description" className="text-xs font-medium text-(--text-primary)">
              How should your shop sound?
            </label>
            <textarea
              id="brand-voice-description"
              rows={3}
              value={brandVoice.voiceDescription}
              onChange={(event) => updateBrandVoice({ voiceDescription: event.target.value })}
              className="mt-2 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary)"
            />
            <p className="mt-1 text-xs text-(--text-muted)">
              e.g. Polite, short sentences, friendly tone for COD shoppers.
            </p>
          </div>

          <div>
            <label htmlFor="brand-avoid-words" className="text-xs font-medium text-(--text-primary)">
              Words / topics to avoid
            </label>
            <input
              id="brand-avoid-words"
              type="text"
              value={brandVoice.avoidWords}
              onChange={(event) => updateBrandVoice({ avoidWords: event.target.value })}
              placeholder="e.g. cheap, guaranteed"
              className="mt-2 h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) placeholder:text-(--text-muted)"
            />
          </div>

          <SegmentedPills
            legend="Default language"
            options={LANGUAGE_OPTIONS}
            value={brandVoice.defaultLanguage}
            onChange={(value) => updateBrandVoice({ defaultLanguage: value })}
          />

          <SegmentedPills
            legend="Default tone"
            options={TONE_OPTIONS}
            value={brandVoice.defaultTone}
            onChange={(value) => updateBrandVoice({ defaultTone: value })}
          />

          <div>
            <button
              type="button"
              onClick={() => setSaved(true)}
              className="inline-flex h-9 items-center rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
            >
              Save brand voice
            </button>
            {saved ? (
              <p
                role="status"
                className="mt-3 inline-flex items-center gap-2 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-3 py-2 text-xs text-(--status-pending-text)"
              >
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Brand voice saved for this preview session.
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <h2 className="text-base font-semibold text-(--text-primary)">Automation</h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          Decide what runs on its own once the shop data is connected.
        </p>

        <div className="mt-5">
          <SwitchRow
            title="Prepare ideas every night"
            description="Auto-generate fresh daily ideas from your shop data. Uses no AI balance."
            checked={automationSettings.prepareIdeasNightly}
            onChange={(checked) => updateAutomation({ prepareIdeasNightly: checked })}
          />
          <SwitchRow
            title="Notify me when ideas are ready"
            description="Receive a morning notification when new ideas are ready."
            checked={automationSettings.notifyIdeasReady}
            onChange={(checked) => updateAutomation({ notifyIdeasReady: checked })}
          />
          <SwitchRow
            title="Also write ad copy automatically"
            description="Auto-draft copy for the top 3 ideas nightly. Off by default and disabled until AI is connected."
            checked={automationSettings.autoWriteTopCopies}
            disabled
            onChange={(checked) => updateAutomation({ autoWriteTopCopies: checked })}
          />
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-3 py-2 text-xs text-(--status-pending-text)">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            AI is not connected yet. Preview mode is active — automation changes stay in this session only.
          </span>
        </div>
      </section>
    </div>
  )
}
