import { useState, type FormEvent } from "react"
import { Link } from "react-router"
import { ExternalLink, PlugZap, ShieldCheck } from "lucide-react"
import { ConfirmationDialog } from "../../../../components/common/ConfirmationDialog"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { MetaAdsSettings, MetaAttributionWindow, MetaSyncFrequency } from "./metaAdsMock"

type SettingsTabProps = {
  settings: MetaAdsSettings
  isPreviewActive: boolean
  onSave: (next: MetaAdsSettings) => void
  onDisconnect: () => void
}

const inputClassName =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"

const SYNC_FREQUENCY_OPTIONS: { value: MetaSyncFrequency; label: string }[] = [
  { value: "hourly", label: "Every 1 hour" },
  { value: "every_6_hours", label: "Every 6 hours" },
  { value: "manual", label: "Manual only" },
]

const ATTRIBUTION_WINDOW_OPTIONS: { value: MetaAttributionWindow; label: string }[] = [
  { value: "7d_click_1d_view", label: "7-day click / 1-day view" },
  { value: "1d_click", label: "1-day click" },
]

type FieldErrors = {
  accountName?: string
  adAccountId?: string
  pixelId?: string
  usdRate?: string
  targetRealCpaBdt?: string
}

export function SettingsTab({
  settings,
  isPreviewActive,
  onSave,
  onDisconnect,
}: SettingsTabProps) {
  const [draft, setDraft] = useState<MetaAdsSettings>(settings)
  const [usdRateInput, setUsdRateInput] = useState(String(settings.usdRate))
  const [targetCpaInput, setTargetCpaInput] = useState(String(settings.targetRealCpaBdt))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [isDisconnectOpen, setIsDisconnectOpen] = useState(false)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const nextErrors: FieldErrors = {}
    const accountName = draft.accountName.trim()
    const adAccountId = draft.adAccountId.trim()
    const pixelId = draft.pixelId.trim()
    const usdRate = Number(usdRateInput)
    const targetRealCpaBdt = Number(targetCpaInput)

    if (!accountName) nextErrors.accountName = "Ad account name is required."
    if (!adAccountId) {
      nextErrors.adAccountId = "Ad account ID is required."
    } else if (!/^act_[A-Za-z0-9]+$/.test(adAccountId)) {
      nextErrors.adAccountId = "Use the format act_ followed by account digits."
    }
    if (!pixelId) nextErrors.pixelId = "Meta Pixel ID is required."

    if (!Number.isFinite(usdRate) || usdRate <= 0) {
      nextErrors.usdRate = "Enter a valid exchange rate greater than 0."
    }
    if (!Number.isFinite(targetRealCpaBdt) || targetRealCpaBdt < 0) {
      nextErrors.targetRealCpaBdt = "Enter a valid target CPA of 0 or more."
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setNotice(null)
      return
    }

    const next: MetaAdsSettings = {
      ...draft,
      accountName,
      adAccountId,
      pixelId,
      usdRate,
      targetRealCpaBdt: Math.round(targetRealCpaBdt),
    }

    setDraft(next)
    setUsdRateInput(String(next.usdRate))
    setTargetCpaInput(String(next.targetRealCpaBdt))
    onSave(next)
    setNotice("Meta Ads settings saved for this preview session.")
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <h2 className="text-base font-semibold text-(--text-primary)">
          Ad Account &amp; Currency Settings
        </h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          These values control how Meta Ads preview metrics are displayed and converted to BDT.
        </p>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="meta-account-name" className="text-xs font-medium text-(--text-primary)">
              Ad Account Name
            </label>
            <input
              id="meta-account-name"
              type="text"
              value={draft.accountName}
              onChange={(event) => {
                setDraft((current) => ({ ...current, accountName: event.target.value }))
                setNotice(null)
              }}
              className={inputClassName}
              placeholder="e.g. DZKOM Demo Shop"
            />
            {errors.accountName ? (
              <p className="mt-1 text-xs text-(--status-cancelled-text)">{errors.accountName}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="meta-account-id" className="text-xs font-medium text-(--text-primary)">
              Ad Account ID
            </label>
            <input
              id="meta-account-id"
              type="text"
              value={draft.adAccountId}
              onChange={(event) => {
                setDraft((current) => ({ ...current, adAccountId: event.target.value }))
                setNotice(null)
              }}
              className={inputClassName}
              placeholder="act_1234567890"
            />
            {errors.adAccountId ? (
              <p className="mt-1 text-xs text-(--status-cancelled-text)">{errors.adAccountId}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="meta-pixel-id" className="text-xs font-medium text-(--text-primary)">
              Meta Pixel ID
            </label>
            <input
              id="meta-pixel-id"
              type="text"
              inputMode="numeric"
              value={draft.pixelId}
              onChange={(event) => {
                setDraft((current) => ({ ...current, pixelId: event.target.value }))
                setNotice(null)
              }}
              className={inputClassName}
              placeholder="9876543210"
            />
            {errors.pixelId ? (
              <p className="mt-1 text-xs text-(--status-cancelled-text)">{errors.pixelId}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="meta-usd-rate" className="text-xs font-medium text-(--text-primary)">
                USD → BDT Exchange Rate (৳)
              </label>
              <input
                id="meta-usd-rate"
                type="number"
                min="0.01"
                step="0.01"
                value={usdRateInput}
                onChange={(event) => {
                  setUsdRateInput(event.target.value)
                  setNotice(null)
                }}
                className={inputClassName}
              />
              {errors.usdRate ? (
                <p className="mt-1 text-xs text-(--status-cancelled-text)">{errors.usdRate}</p>
              ) : (
                <p className="mt-1 text-xs text-(--text-muted)">
                  Updates BDT conversions across Meta Ads tabs immediately after save.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="meta-target-cpa" className="text-xs font-medium text-(--text-primary)">
                Target Real CPA (৳)
              </label>
              <input
                id="meta-target-cpa"
                type="number"
                min="0"
                step="1"
                value={targetCpaInput}
                onChange={(event) => {
                  setTargetCpaInput(event.target.value)
                  setNotice(null)
                }}
                className={inputClassName}
              />
              {errors.targetRealCpaBdt ? (
                <p className="mt-1 text-xs text-(--status-cancelled-text)">{errors.targetRealCpaBdt}</p>
              ) : (
                <p className="mt-1 text-xs text-(--text-muted)">
                  Per delivered COD order.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="meta-sync-frequency" className="text-xs font-medium text-(--text-primary)">
                Sync Frequency
              </label>
              <select
                id="meta-sync-frequency"
                value={draft.syncFrequency}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    syncFrequency: event.target.value as MetaSyncFrequency,
                  }))
                  setNotice(null)
                }}
                className={inputClassName}
              >
                {SYNC_FREQUENCY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="meta-attribution-window" className="text-xs font-medium text-(--text-primary)">
                Attribution Window
              </label>
              <select
                id="meta-attribution-window"
                value={draft.attributionWindow}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    attributionWindow: event.target.value as MetaAttributionWindow,
                  }))
                  setNotice(null)
                }}
                className={inputClassName}
              >
                {ATTRIBUTION_WINDOW_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-(--border-light) pt-4">
            <button
              type="submit"
              className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
            >
              Save settings
            </button>
            {notice ? (
              <p className="text-xs text-(--status-delivered-text)" role="status" aria-live="polite">
                {notice}
              </p>
            ) : null}
          </div>
        </form>
      </section>

      <div className="space-y-4">
        <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-4 text-(--primary)" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-(--text-primary)">
                Pixel &amp; Conversions API (CAPI)
              </h2>
              <p className="mt-1 text-xs text-(--text-muted)">
                Meta Pixel and server-side CAPI tokens are managed in Marketing Settings so they can be reused across storefront tracking and order events.
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <p className="text-xs text-(--text-muted)">Current Pixel ID (preview)</p>
            <p className="mt-1 text-sm font-medium tabular-nums text-(--text-primary)">
              {settings.pixelId || "Not set"}
            </p>
          </div>

          <Link
            to="/shop/settings/marketing"
            className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            Open Marketing Settings
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </Link>
        </section>

        <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <PlugZap className="mt-0.5 size-4 text-(--primary)" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-(--text-primary)">
                  Connection Management
                </h2>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Disconnect the preview account to return to the clean empty state. You can reconnect anytime.
                </p>
              </div>
            </div>
            <StatusBadge
              variant={isPreviewActive ? "success" : "inactive"}
              label={isPreviewActive ? "Connected" : "Disconnected"}
            />
          </div>

          <div className="mt-4 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <p className="text-xs text-(--text-muted)">Connected account</p>
            <p className="mt-1 text-sm font-medium text-(--text-primary)">
              {settings.accountName}
            </p>
            <p className="mt-0.5 text-xs tabular-nums text-(--text-muted)">
              {settings.adAccountId}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsDisconnectOpen(true)}
            disabled={!isPreviewActive}
            className="mt-4 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            Disconnect Meta Account
          </button>
        </section>
      </div>

      <ConfirmationDialog
        open={isDisconnectOpen}
        title="Disconnect Meta account?"
        description="This will turn off the Meta Ads preview connection and show the disconnected empty state. You can reconnect or preview sample data again anytime."
        confirmLabel="Disconnect account"
        cancelLabel="Keep connected"
        variant="warning"
        icon={PlugZap}
        onCancel={() => setIsDisconnectOpen(false)}
        onConfirm={() => {
          setIsDisconnectOpen(false)
          onDisconnect()
        }}
      />
    </div>
  )
}
