import { useState, type FormEvent } from "react"
import { Link } from "react-router"
import { ExternalLink, PlugZap, ShieldCheck } from "lucide-react"
import { ConfirmationDialog } from "../../../../components/common/ConfirmationDialog"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import {
  formatUsdRate,
  type MetaAdsSettings,
  type MetaAttributionWindow,
  type MetaSyncFrequency,
  type MetaUpdateSettingsInput,
} from "../../../../types/metaAds"

type SettingsTabProps = {
  settings: MetaAdsSettings | undefined
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  canUpdate: boolean
  isSaving: boolean
  isDisconnecting: boolean
  saveError: string | null
  saveSuccess: boolean
  onSave: (input: MetaUpdateSettingsInput, onDone?: () => void) => void
  onDisconnect: (onDone?: () => void) => void
  onOpenManualConnect: () => void
  metaOAuthConfigured: boolean
  isStartingOAuth: boolean
  onStartOAuth: () => void
}

const inputClassName =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"

const SYNC_FREQUENCY_OPTIONS: { value: MetaSyncFrequency; label: string }[] = [
  { value: "hourly", label: "Every 1 hour" },
  { value: "every_6_hours", label: "Every 6 hours" },
  { value: "manual", label: "Manual only" },
]

const ATTRIBUTION_WINDOW_OPTIONS: { value: MetaAttributionWindow; label: string }[] = [
  { value: "7d_click_1d_view", label: "7-day click / 1-day view" },
  { value: "1d_click", label: "1-day click" },
]

const OAUTH_NOT_CONFIGURED_NOTE =
  "Meta OAuth is not configured yet — ask Platform Admin to set up Meta App credentials, or use Manual setup (Preview)."

function parseRate(
  raw: string,
  errors: Record<string, string>,
): string | undefined {
  const value = raw.trim()
  if (!/^\d+(\.\d{1,4})?$/.test(value)) {
    errors.usdRate = "Enter a decimal rate with up to 4 decimal places."
    return undefined
  }
  const [whole, fraction = ""] = value.split(".")
  const scaled = BigInt(whole + fraction.padEnd(4, "0").slice(0, 4))
  if (scaled === 0n) {
    errors.usdRate = "Exchange rate must be greater than 0."
    return undefined
  }
  if (scaled > 100000000n) {
    errors.usdRate = "Exchange rate must be 10,000 or fewer."
    return undefined
  }
  return `${whole}.${fraction.padEnd(4, "0").slice(0, 4)}`
}

export function SettingsTab({
  settings,
  isLoading,
  errorMessage,
  onRetry,
  canUpdate,
  isSaving,
  isDisconnecting,
  saveError,
  saveSuccess,
  onSave,
  onDisconnect,
  onOpenManualConnect,
  metaOAuthConfigured,
  isStartingOAuth,
  onStartOAuth,
}: SettingsTabProps) {
  // Null-override form state: no useEffect syncing from server state.
  const [draft, setDraft] = useState<MetaUpdateSettingsInput | null>(null)
  const [textInputs, setTextInputs] = useState<{
    usdRate?: string
    targetRealCpaBdt?: string
  }>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isDisconnectOpen, setIsDisconnectOpen] = useState(false)

  const setField = <K extends keyof MetaUpdateSettingsInput>(
    key: K,
    value: MetaUpdateSettingsInput[K],
  ) => {
    setDraft((current) => ({ ...(current ?? {}), [key]: value }))
    setErrors({})
  }

  if (isLoading) {
    return (
      <LoadingState className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10">
        <p className="text-sm text-(--text-muted)">Loading Meta Ads settings...</p>
      </LoadingState>
    )
  }

  if (errorMessage) {
    return (
      <ErrorState
        className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10"
        message={errorMessage}
        onRetry={onRetry}
        messageClassName="text-sm text-(--status-cancelled-text)"
        buttonClassName="mt-3 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
        role="alert"
      />
    )
  }

  const controlsDisabled = !canUpdate || isSaving

  const accountName = draft?.accountName ?? settings?.accountName ?? ""
  const adAccountId = draft?.adAccountId ?? settings?.adAccountId ?? ""
  const usdRate =
    textInputs.usdRate ?? settings?.usdRate ?? "122.0000"
  const targetRealCpaBdt =
    textInputs.targetRealCpaBdt ??
    String(settings?.targetRealCpaBdt ?? 0)
  const syncFrequency =
    draft?.syncFrequency ?? settings?.syncFrequency ?? "hourly"
  const attributionWindow =
    draft?.attributionWindow ?? settings?.attributionWindow ?? "7d_click_1d_view"
  const connected = settings?.connected ?? false

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    const trimmedName = accountName.trim()
    const trimmedId = adAccountId.trim()
    if (!trimmedName) nextErrors.accountName = "Ad account name is required."
    else if (trimmedName.length > 150)
      nextErrors.accountName = "Account name must be 150 characters or fewer."
    if (!/^act_[A-Za-z0-9]+$/.test(trimmedId)) {
      nextErrors.adAccountId = "Use the format act_ followed by account digits."
    }

    const parsedRate = parseRate(usdRate, nextErrors)
    const rawTargetCpa = targetRealCpaBdt.trim()
    let targetCpaNumber = 0
    if (!/^\d+$/.test(rawTargetCpa)) {
      nextErrors.targetRealCpaBdt = "Enter a whole number of 0 or more."
    } else {
      targetCpaNumber = Number(rawTargetCpa)
      if (targetCpaNumber > 1000000) {
        nextErrors.targetRealCpaBdt = "Target CPA must be 1,000,000 or fewer."
      }
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const payload: MetaUpdateSettingsInput = {
      accountName: trimmedName,
      adAccountId: trimmedId,
      usdRate: parsedRate,
      targetRealCpaBdt: targetCpaNumber,
      syncFrequency,
      attributionWindow,
    }

    onSave(payload, () => {
      setDraft(null)
      setTextInputs({})
    })
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <h2 className="text-base font-semibold text-(--text-primary)">
          Ad Account &amp; Currency Settings
        </h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          These values control how Meta Ads metrics are converted to BDT and
          stored in your shop database.
        </p>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="meta-account-name" className="text-xs font-medium text-(--text-primary)">
              Ad Account Name
            </label>
            <input
              id="meta-account-name"
              type="text"
              value={accountName}
              disabled={controlsDisabled}
              onChange={(event) => setField("accountName", event.target.value)}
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
              value={adAccountId}
              disabled={controlsDisabled}
              onChange={(event) => setField("adAccountId", event.target.value)}
              className={inputClassName}
              placeholder="act_1234567890"
            />
            {errors.adAccountId ? (
              <p className="mt-1 text-xs text-(--status-cancelled-text)">{errors.adAccountId}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="meta-usd-rate" className="text-xs font-medium text-(--text-primary)">
                USD → BDT Exchange Rate (৳)
              </label>
              <input
                id="meta-usd-rate"
                type="text"
                inputMode="decimal"
                value={usdRate}
                disabled={controlsDisabled}
                onChange={(event) => {
                  setTextInputs((current) => ({
                    ...current,
                    usdRate: event.target.value,
                  }))
                  setErrors({})
                }}
                className={inputClassName}
              />
              {errors.usdRate ? (
                <p className="mt-1 text-xs text-(--status-cancelled-text)">{errors.usdRate}</p>
              ) : (
                <p className="mt-1 text-xs text-(--text-muted)">
                  Updates BDT conversions across Meta Ads tabs after save.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="meta-target-cpa" className="text-xs font-medium text-(--text-primary)">
                Target Real CPA (৳)
              </label>
              <input
                id="meta-target-cpa"
                type="text"
                inputMode="numeric"
                value={targetRealCpaBdt}
                disabled={controlsDisabled}
                onChange={(event) => {
                  setTextInputs((current) => ({
                    ...current,
                    targetRealCpaBdt: event.target.value,
                  }))
                  setErrors({})
                }}
                className={inputClassName}
              />
              {errors.targetRealCpaBdt ? (
                <p className="mt-1 text-xs text-(--status-cancelled-text)">
                  {errors.targetRealCpaBdt}
                </p>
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
                value={syncFrequency}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setField(
                    "syncFrequency",
                    event.target.value as MetaSyncFrequency,
                  )
                }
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
                value={attributionWindow}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setField(
                    "attributionWindow",
                    event.target.value as MetaAttributionWindow,
                  )
                }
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

          {Object.keys(errors).length > 0 ? (
            <p
              role="alert"
              className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
            >
              Please fix the highlighted fields before saving.
            </p>
          ) : null}
          {saveError ? (
            <p
              role="alert"
              className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
            >
              {saveError}
            </p>
          ) : null}
          {saveSuccess ? (
            <p
              role="status"
              aria-live="polite"
              className="rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-3 py-2 text-xs text-(--status-delivered-text)"
            >
              Meta Ads settings saved.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 border-t border-(--border-light) pt-4">
            <button
              type="submit"
              disabled={controlsDisabled}
              className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? "Saving..." : "Save settings"}
            </button>
            {!canUpdate ? (
              <p className="text-xs text-(--text-muted)">
                Marketing update permission is required to save settings.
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
                Meta Pixel and server-side CAPI tokens are managed in Marketing
                Settings so they can be reused across storefront tracking and
                order events.
              </p>
            </div>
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
                  Manage your connected Meta ad account or connect a manual
                  preview ledger.
                </p>
              </div>
            </div>
            <StatusBadge
              variant={settings?.connectionMode === "oauth" ? "success" : "info"}
              label={
                settings?.connectionMode === "oauth"
                  ? "Facebook OAuth"
                  : "Manual preview"
              }
            />
          </div>

          <div className="mt-4 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <p className="text-xs text-(--text-muted)">Connected account</p>
            <p className="mt-1 text-sm font-medium text-(--text-primary)">
              {settings?.accountName || "Not connected"}
            </p>
            <p className="mt-0.5 text-xs tabular-nums text-(--text-muted)">
              {settings?.adAccountId || "—"}
            </p>
            {settings ? (
              <p className="mt-1 text-xs tabular-nums text-(--text-muted)">
                Exchange rate: 1 USD = ৳{formatUsdRate(settings.usdRate)}
              </p>
            ) : null}
          </div>

          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={onStartOAuth}
              disabled={!canUpdate || !metaOAuthConfigured || isStartingOAuth}
              aria-disabled={!canUpdate || !metaOAuthConfigured || isStartingOAuth}
              title={metaOAuthConfigured ? undefined : OAUTH_NOT_CONFIGURED_NOTE}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              {isStartingOAuth ? "Connecting…" : "Continue with Facebook"}
            </button>
            {!metaOAuthConfigured ? (
              <p className="text-xs text-(--text-muted)">
                {OAUTH_NOT_CONFIGURED_NOTE}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {canUpdate ? (
                <button
                  type="button"
                  onClick={onOpenManualConnect}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  Manual setup (Preview)
                </button>
              ) : null}
              <button
                type="button"
                disabled={!connected || !canUpdate || isDisconnecting}
                onClick={() => setIsDisconnectOpen(true)}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDisconnecting ? "Disconnecting..." : "Disconnect Meta Account"}
              </button>
            </div>
          </div>
        </section>
      </div>

      <ConfirmationDialog
        open={isDisconnectOpen}
        title="Disconnect Meta account?"
        description="This marks the Meta ad account as disconnected. Your saved campaigns, creatives and expenses remain in your shop database."
        confirmLabel="Disconnect account"
        cancelLabel="Keep connected"
        variant="warning"
        icon={PlugZap}
        isPending={isDisconnecting}
        onCancel={() => setIsDisconnectOpen(false)}
        onConfirm={() =>
          onDisconnect(() => setIsDisconnectOpen(false))
        }
      />
    </div>
  )
}
