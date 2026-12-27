import type { FieldErrors } from "react-hook-form"
import { FormToggle } from "../../settings/SettingsField"
import { DEFAULT_LANDING_PAGE_CONFIG, type LandingPageFormValues } from "../../../schemas/landingPageSchema"
import type { LandingDesign, LandingTemplate } from "../../../types/landingPages"
import {
  ACCENT_PRESETS,
  BuilderField,
  DEFAULT_PREVIEW_ACCENT,
  cardClass,
  inputClass,
  isHexColor,
} from "./builderUtils"

export type LandingDesignPanelProps = {
  template: LandingTemplate
  accentColor: string | null | undefined
  design: LandingDesign
  errors: FieldErrors<LandingPageFormValues>["config"]
  onTemplateChange: (template: LandingTemplate) => void
  onAccentChange: (accent: string | null) => void
  onDesignChange: (patch: Partial<LandingDesign>) => void
}

const TEMPLATE_OPTIONS: Array<{
  value: LandingTemplate
  title: string
  desc: string
}> = [
  {
    value: "classic-cod",
    title: "Classic COD",
    desc: "Bold hero, strong offer framing, conversion-first layout.",
  },
  {
    value: "minimal-offer",
    title: "Minimal Offer",
    desc: "Clean split layout with compact sections and lighter emphasis.",
  },
]

export function LandingDesignPanel({
  template,
  accentColor,
  design,
  errors,
  onTemplateChange,
  onAccentChange,
  onDesignChange,
}: LandingDesignPanelProps) {
  const colorValue = accentColor ?? ""
  const colorInputValue = isHexColor(colorValue) ? colorValue : DEFAULT_PREVIEW_ACCENT

  return (
    <div className="space-y-4">
      <div className={`${cardClass} p-4`}>
        <p className="text-xs font-semibold text-(--text-primary)">Template</p>
        <p className="mt-1 text-xs text-(--text-muted)">
          Choose the storefront layout style.
        </p>
        <div className="mt-3 grid gap-2">
          {TEMPLATE_OPTIONS.map((option) => {
            const active = template === option.value
            return (
              <label
                key={option.value}
                className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 ${
                  active
                    ? "border-(--primary) bg-(--primary-soft)/40"
                    : "border-(--border-light) bg-(--bg-surface)"
                }`}
              >
                <input
                  type="radio"
                  name="landing-template"
                  value={option.value}
                  checked={active}
                  onChange={() => onTemplateChange(option.value)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-sm font-medium text-(--text-primary)">
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-(--text-muted)">
                    {option.desc}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </div>

      <div className={`${cardClass} p-4`}>
        <BuilderField
          label="Accent Color (optional)"
          error={errors?.accentColor?.message}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {ACCENT_PRESETS.map((preset) => {
              const active = colorValue.toLowerCase() === preset.toLowerCase()
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onAccentChange(preset)}
                  aria-label={`Use accent ${preset}`}
                  title={preset}
                  className={`size-7 rounded-full border-2 ${
                    active
                      ? "border-(--primary) ring-2 ring-(--primary)/25"
                      : "border-(--border-light)"
                  }`}
                  style={{ backgroundColor: preset }}
                />
              )
            })}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="color"
              aria-label="Accent color picker"
              value={colorInputValue}
              onChange={(event) => onAccentChange(event.target.value)}
              className="h-9 w-12 cursor-pointer rounded-md border border-(--border-light) bg-(--bg-surface) p-1"
            />
            <input
              value={colorValue}
              onChange={(event) => onAccentChange(event.target.value)}
              placeholder={DEFAULT_PREVIEW_ACCENT}
              aria-label="Custom accent hex color"
              className={inputClass}
            />
            <button
              type="button"
              onClick={() =>
                onAccentChange(DEFAULT_LANDING_PAGE_CONFIG.accentColor ?? null)
              }
              className="inline-flex h-9 shrink-0 items-center rounded-md border border-(--border-light) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
            >
              Reset
            </button>
          </div>
          <p className="mt-1.5 text-xs text-(--text-muted)">
            Use #RRGGBB. Leave empty to use the shop brand color.
          </p>
        </BuilderField>
      </div>

      <div className={`${cardClass} space-y-3 p-4`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-(--text-primary)">Show Header</p>
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Display the storefront top bar with contact shortcuts.
            </p>
          </div>
          <FormToggle
            aria-label="Show Header"
            checked={design.showHeader}
            onChange={(next) => onDesignChange({ showHeader: next })}
          />
        </div>
        <div className="flex items-start justify-between gap-3 border-t border-(--border-light) pt-3">
          <div>
            <p className="text-xs font-semibold text-(--text-primary)">Show Footer</p>
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Display the storefront footer bar.
            </p>
          </div>
          <FormToggle
            aria-label="Show Footer"
            checked={design.showFooter}
            onChange={(next) => onDesignChange({ showFooter: next })}
          />
        </div>
      </div>

      <div className={`${cardClass} p-4`}>
        <p className="text-xs font-semibold text-(--text-primary)">Button Style</p>
        <div className="mt-2 inline-flex w-full rounded-md border border-(--border-light) bg-(--bg-app) p-0.5">
          {(["rounded", "pill"] as const).map((style) => {
            const active = design.buttonStyle === style
            return (
              <button
                key={style}
                type="button"
                onClick={() => onDesignChange({ buttonStyle: style })}
                className={`h-8 flex-1 rounded text-xs font-medium ${
                  active
                    ? "bg-(--bg-surface) text-(--text-primary) shadow-sm"
                    : "text-(--text-muted) hover:text-(--text-primary)"
                }`}
              >
                {style === "rounded" ? "Rounded" : "Pill"}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
