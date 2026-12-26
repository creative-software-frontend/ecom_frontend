import { useState } from "react"
import { AlertTriangle, CreditCard, ShieldCheck } from "lucide-react"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import {
  calcDecimalPercent,
  calcDecimalRemainingUsd,
  formatBdt,
  formatUsd,
  formatUsdRate,
  usdToBdtRounded,
  type MetaAccountHealth,
  type MetaAdsAccountLimits,
  type MetaUpdateLimitsInput,
} from "../../../../types/metaAds"

type AccountLimitsTabProps = {
  limits: MetaAdsAccountLimits | undefined
  usdRate: string
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  canUpdate: boolean
  isSaving: boolean
  saveError: string | null
  saveSuccess: boolean
  onSave: (input: MetaUpdateLimitsInput, onDone?: () => void) => void
}

const USD_MAX_SCALED = 1000000000n // 10,000,000.00 in cents

function healthBadgeVariant(
  health: MetaAccountHealth,
): StatusBadgeVariant {
  if (health === "healthy") return "success"
  if (health === "warning") return "warning"
  return "danger"
}

function healthLabel(health: MetaAccountHealth): string {
  if (health === "healthy") return "Healthy"
  if (health === "warning") return "Warning"
  return "Restricted"
}

function progressFillClass(value: number): string {
  if (value >= 90) return "bg-(--status-cancelled-text)"
  if (value >= 75) return "bg-(--status-pending-text)"
  return "bg-(--primary)"
}

function normalizeUsd(
  raw: string,
  label: string,
  errors: Record<string, string>,
  key: string,
): string {
  const value = raw.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    errors[key] = `${label} must be a non-negative number with up to 2 decimal places.`
    return "0.00"
  }
  const [whole, fraction = ""] = value.split(".")
  const scaled = BigInt(whole + fraction.padEnd(2, "0").slice(0, 2))
  if (scaled > USD_MAX_SCALED) {
    errors[key] = `${label} is above the allowed maximum.`
    return "0.00"
  }
  return `${whole}.${fraction.padEnd(2, "0").slice(0, 2)}`
}

function parseBoundedInt(
  raw: string,
  max: number,
  label: string,
  errors: Record<string, string>,
  key: string,
): number {
  const value = raw.trim()
  if (!/^\d+$/.test(value)) {
    errors[key] = `${label} must be a whole number of 0 or more.`
    return 0
  }
  const parsed = Number(value)
  if (parsed > max) {
    errors[key] = `${label} must be ${max.toLocaleString("en-US")} or fewer.`
    return 0
  }
  return parsed
}

type ProgressBarProps = {
  label: string
  usedLabel: string
  capLabel: string
  usedBdtLabel: string
  capBdtLabel: string
  value: number
}

function ProgressBar({
  label,
  usedLabel,
  capLabel,
  usedBdtLabel,
  capBdtLabel,
  value,
}: ProgressBarProps) {
  const safeValue = Math.max(0, Math.min(100, value))
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-(--text-primary)">{label}</p>
        <p className="text-xs font-medium text-(--text-primary) tabular-nums">
          {safeValue.toFixed(1)}% used
        </p>
      </div>
      <div
        className="h-2 overflow-hidden rounded-sm bg-(--bg-app)"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(safeValue)}
      >
        <div
          className={`h-full rounded-sm ${progressFillClass(safeValue)}`}
          style={{ width: `${safeValue}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-(--text-muted)">
        <span className="tabular-nums">
          <span className="font-medium text-(--text-primary)">{usedLabel}</span>{" "}
          of {capLabel}
        </span>
        <span className="tabular-nums">
          {usedBdtLabel} / {capBdtLabel}
        </span>
      </div>
    </div>
  )
}

type SwitchRowProps = {
  id: string
  label: string
  description: string
  checked: boolean
  onToggle: () => void
  inputId: string
  inputLabel: string
  inputValue: string
  inputSuffix: string
  onInputChange: (value: string) => void
  disabled?: boolean
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  onToggle,
  inputId,
  inputLabel,
  inputValue,
  inputSuffix,
  onInputChange,
  disabled = false,
}: SwitchRowProps) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            <button
              id={id}
              type="button"
              role="switch"
              aria-checked={checked}
              aria-label={label}
              disabled={disabled}
              onClick={onToggle}
              className={[
                "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                checked
                  ? "border-(--primary) bg-(--primary)"
                  : "border-(--border-light) bg-(--border-hover)",
              ].join(" ")}
            >
              <span
                className={[
                  "inline-block size-3.5 rounded-full bg-(--bg-surface) transition-transform",
                  checked ? "translate-x-4" : "translate-x-0.5",
                ].join(" ")}
              />
            </button>
            <div className="min-w-0">
              <label
                htmlFor={id}
                className="block text-sm font-medium text-(--text-primary)"
              >
                {label}
              </label>
              <p className="mt-0.5 text-xs text-(--text-muted)">
                {description}
              </p>
            </div>
          </div>
        </div>

        <label className="block w-full sm:w-44">
          <span className="mb-1 block text-xs font-medium text-(--text-primary)">
            {inputLabel}
          </span>
          <div className="flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) focus-within:border-(--primary)">
            <input
              id={inputId}
              type="text"
              inputMode="numeric"
              value={inputValue}
              disabled={disabled || !checked}
              onChange={(event) => onInputChange(event.target.value)}
              className="h-8 w-full rounded-md bg-transparent px-2.5 text-xs text-(--text-primary) tabular-nums outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
            <span className="shrink-0 border-l border-(--border-light) px-2 text-xs text-(--text-muted)">
              {inputSuffix}
            </span>
          </div>
        </label>
      </div>
    </div>
  )
}

const inputClassName =
  "h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"

export function AccountLimitsTab({
  limits,
  usdRate,
  isLoading,
  errorMessage,
  onRetry,
  canUpdate,
  isSaving,
  saveError,
  saveSuccess,
  onSave,
}: AccountLimitsTabProps) {
  // Null-override draft: no useEffect syncing from server state.
  const [draft, setDraft] = useState<MetaUpdateLimitsInput | null>(null)
  const [numberInputs, setNumberInputs] = useState<{
    maxActiveCampaigns?: string
    spendCapWarningPercent?: string
    highReturnRateAlertPercent?: string
    highRealCpaAlertBdt?: string
  }>({})
  const [errors, setErrors] = useState<Record<string, string>>({})

  const setField = <K extends keyof MetaUpdateLimitsInput>(
    key: K,
    value: MetaUpdateLimitsInput[K],
  ) => {
    setDraft((current) => ({ ...(current ?? {}), [key]: value }))
    setErrors({})
  }

  const setNumberInput = (
    key: keyof typeof numberInputs,
    value: string,
  ) => {
    setNumberInputs((current) => ({ ...current, [key]: value }))
    setErrors({})
  }

  if (isLoading) {
    return (
      <LoadingState className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10">
        <p className="text-sm text-(--text-muted)">Loading account limits...</p>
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

  if (!limits) return null

  const controlsDisabled = !canUpdate || isSaving

  const accountHealth = draft?.accountHealth ?? limits.accountHealth
  const paymentCardLast4 = draft?.paymentCardLast4 ?? limits.paymentCardLast4
  const dailySpendLimitUsd =
    draft?.dailySpendLimitUsd ?? limits.dailySpendLimitUsd
  const monthlySpendLimitUsd =
    draft?.monthlySpendLimitUsd ?? limits.monthlySpendLimitUsd
  const currentDailySpendUsd =
    draft?.currentDailySpendUsd ?? limits.currentDailySpendUsd
  const currentMonthlySpendUsd =
    draft?.currentMonthlySpendUsd ?? limits.currentMonthlySpendUsd
  const maxActiveCampaigns =
    numberInputs.maxActiveCampaigns ??
    String(draft?.maxActiveCampaigns ?? limits.maxActiveCampaigns)
  const spendCapWarningEnabled =
    draft?.spendCapWarningEnabled ?? limits.spendCapWarningEnabled
  const highReturnEnabled = draft?.highReturnEnabled ?? limits.highReturnEnabled
  const highCpaEnabled = draft?.highCpaEnabled ?? limits.highCpaEnabled
  const spendCapWarningPercent =
    numberInputs.spendCapWarningPercent ??
    String(draft?.spendCapWarningPercent ?? limits.spendCapWarningPercent)
  const highReturnRateAlertPercent =
    numberInputs.highReturnRateAlertPercent ??
    String(draft?.highReturnRateAlertPercent ?? limits.highReturnRateAlertPercent)
  const highRealCpaAlertBdt =
    numberInputs.highRealCpaAlertBdt ??
    String(draft?.highRealCpaAlertBdt ?? limits.highRealCpaAlertBdt)
  const alertsEnabled =
    spendCapWarningEnabled || highReturnEnabled || highCpaEnabled

  const monthlyPercent = calcDecimalPercent(
    currentMonthlySpendUsd,
    monthlySpendLimitUsd,
  )
  const dailyPercent = calcDecimalPercent(
    currentDailySpendUsd,
    dailySpendLimitUsd,
  )
  const monthlyRemainingUsd = calcDecimalRemainingUsd(
    monthlySpendLimitUsd,
    currentMonthlySpendUsd,
  )
  const dailyRemainingUsd = calcDecimalRemainingUsd(
    dailySpendLimitUsd,
    currentDailySpendUsd,
  )

  const handleSave = () => {
    const nextErrors: Record<string, string> = {}
    const payload: MetaUpdateLimitsInput = {
      accountHealth,
      paymentCardLast4,
      dailySpendLimitUsd: normalizeUsd(
        dailySpendLimitUsd,
        "Daily spend limit (USD)",
        nextErrors,
        "dailySpendLimitUsd",
      ),
      monthlySpendLimitUsd: normalizeUsd(
        monthlySpendLimitUsd,
        "Monthly spend limit (USD)",
        nextErrors,
        "monthlySpendLimitUsd",
      ),
      currentDailySpendUsd: normalizeUsd(
        currentDailySpendUsd,
        "Current daily spend (USD)",
        nextErrors,
        "currentDailySpendUsd",
      ),
      currentMonthlySpendUsd: normalizeUsd(
        currentMonthlySpendUsd,
        "Current monthly spend (USD)",
        nextErrors,
        "currentMonthlySpendUsd",
      ),
      maxActiveCampaigns: parseBoundedInt(
        maxActiveCampaigns,
        10000,
        "Max active campaigns",
        nextErrors,
        "maxActiveCampaigns",
      ),
      alertsEnabled,
      spendCapWarningEnabled,
      spendCapWarningPercent: parseBoundedInt(
        spendCapWarningPercent,
        100,
        "Spend cap warning",
        nextErrors,
        "spendCapWarningPercent",
      ),
      highReturnEnabled,
      highReturnRateAlertPercent: parseBoundedInt(
        highReturnRateAlertPercent,
        100,
        "High return-rate alert",
        nextErrors,
        "highReturnRateAlertPercent",
      ),
      highCpaEnabled,
      highRealCpaAlertBdt: parseBoundedInt(
        highRealCpaAlertBdt,
        1000000,
        "High Real CPA alert",
        nextErrors,
        "highRealCpaAlertBdt",
      ),
    }

    if (
      draft?.paymentCardLast4 !== undefined &&
      !/^\d{4}$|^$/.test(payload.paymentCardLast4 ?? "")
    ) {
      nextErrors.paymentCardLast4 = "Enter exactly 4 digits or leave blank."
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    onSave(payload, () => {
      setDraft(null)
      setNumberInputs({})
    })
  }

  return (
    <div className="space-y-4">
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
          Account limits and alert rules saved.
        </p>
      ) : null}

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CreditCard
                  className="size-4 text-(--primary)"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-(--text-primary)">
                  Monthly / Account Spend Cap
                </h2>
              </div>
              <p className="mt-1 text-xs text-(--text-muted)">
                Track account-level spend against your monthly Meta cap.
              </p>
            </div>
            <StatusBadge
              variant={healthBadgeVariant(accountHealth)}
              label={healthLabel(accountHealth)}
            />
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-(--text-muted)">Account ID</dt>
              <dd className="mt-0.5 text-sm font-medium text-(--text-primary) tabular-nums">
                {limits.adAccountId}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-(--text-muted)">Account name</dt>
              <dd className="mt-0.5 text-sm font-medium text-(--text-primary)">
                {limits.accountName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-(--text-muted)">Active campaigns</dt>
              <dd className="mt-0.5 text-sm font-medium text-(--text-primary) tabular-nums">
                {limits.activeCampaigns} / {maxActiveCampaigns}
              </dd>
            </div>
          </dl>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-(--text-primary)">
                Account health
              </span>
              <select
                value={accountHealth}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setField(
                    "accountHealth",
                    event.target.value as MetaAccountHealth,
                  )
                }
                className={inputClassName}
              >
                <option value="healthy">Healthy</option>
                <option value="warning">Warning</option>
                <option value="restricted">Restricted</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-(--text-primary)">
                Payment card (last 4 digits)
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={paymentCardLast4}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setField("paymentCardLast4", event.target.value)
                }
                className={inputClassName}
              />
              {errors.paymentCardLast4 ? (
                <span className="text-xs text-(--status-cancelled-text)">
                  {errors.paymentCardLast4}
                </span>
              ) : null}
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-(--text-primary)">
                Monthly cap (USD)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={monthlySpendLimitUsd}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setField("monthlySpendLimitUsd", event.target.value)
                }
                className={inputClassName}
              />
              {errors.monthlySpendLimitUsd ? (
                <span className="text-xs text-(--status-cancelled-text)">
                  {errors.monthlySpendLimitUsd}
                </span>
              ) : null}
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-(--text-primary)">
                Monthly spend used (USD)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={currentMonthlySpendUsd}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setField("currentMonthlySpendUsd", event.target.value)
                }
                className={inputClassName}
              />
              {errors.currentMonthlySpendUsd ? (
                <span className="text-xs text-(--status-cancelled-text)">
                  {errors.currentMonthlySpendUsd}
                </span>
              ) : null}
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-(--text-primary)">
                Max active campaigns
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={maxActiveCampaigns}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setNumberInput("maxActiveCampaigns", event.target.value)
                }
                className={inputClassName}
              />
              {errors.maxActiveCampaigns ? (
                <span className="text-xs text-(--status-cancelled-text)">
                  {errors.maxActiveCampaigns}
                </span>
              ) : null}
            </label>
          </div>

          <div className="mt-4">
            <ProgressBar
              label="Monthly spend used"
              usedLabel={formatUsd(currentMonthlySpendUsd)}
              capLabel={formatUsd(monthlySpendLimitUsd)}
              usedBdtLabel={formatBdt(
                usdToBdtRounded(currentMonthlySpendUsd, usdRate),
              )}
              capBdtLabel={formatBdt(
                usdToBdtRounded(monthlySpendLimitUsd, usdRate),
              )}
              value={monthlyPercent}
            />
          </div>

          <p className="mt-3 text-xs text-(--text-muted)">
            Remaining headroom:{" "}
            <span className="font-medium text-(--text-primary) tabular-nums">
              {formatUsd(monthlyRemainingUsd)}
            </span>{" "}
            <span className="tabular-nums">
              ({formatBdt(usdToBdtRounded(monthlyRemainingUsd, usdRate))})
            </span>
          </p>
        </article>

        <article className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
          <div className="flex items-start gap-2">
            <ShieldCheck
              className="mt-0.5 size-4 text-(--primary)"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-semibold text-(--text-primary)">
                Daily Spend Limit
              </h2>
              <p className="mt-1 text-xs text-(--text-muted)">
                Keep daily Meta spend in line with COD cash flow and delivery
                capacity.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-(--text-primary)">
                Daily cap (USD)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={dailySpendLimitUsd}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setField("dailySpendLimitUsd", event.target.value)
                }
                className={inputClassName}
              />
              {errors.dailySpendLimitUsd ? (
                <span className="text-xs text-(--status-cancelled-text)">
                  {errors.dailySpendLimitUsd}
                </span>
              ) : null}
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-(--text-primary)">
                Current daily spend (USD)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={currentDailySpendUsd}
                disabled={controlsDisabled}
                onChange={(event) =>
                  setField("currentDailySpendUsd", event.target.value)
                }
                className={inputClassName}
              />
              {errors.currentDailySpendUsd ? (
                <span className="text-xs text-(--status-cancelled-text)">
                  {errors.currentDailySpendUsd}
                </span>
              ) : null}
            </label>
          </div>

          <div className="mt-4">
            <ProgressBar
              label="Daily spend used"
              usedLabel={formatUsd(currentDailySpendUsd)}
              capLabel={formatUsd(dailySpendLimitUsd)}
              usedBdtLabel={formatBdt(
                usdToBdtRounded(currentDailySpendUsd, usdRate),
              )}
              capBdtLabel={formatBdt(
                usdToBdtRounded(dailySpendLimitUsd, usdRate),
              )}
              value={dailyPercent}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <p className="text-xs text-(--text-muted)">Remaining today</p>
              <p className="mt-1 text-lg font-semibold text-(--text-primary) tabular-nums">
                {formatUsd(dailyRemainingUsd)}
              </p>
              <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">
                {formatBdt(usdToBdtRounded(dailyRemainingUsd, usdRate))}
              </p>
            </div>
            <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <p className="text-xs text-(--text-muted)">Daily cap</p>
              <p className="mt-1 text-lg font-semibold text-(--text-primary) tabular-nums">
                {formatUsd(dailySpendLimitUsd)}
              </p>
              <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">
                {formatBdt(usdToBdtRounded(dailySpendLimitUsd, usdRate))}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-muted)">
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0 text-(--status-pending-text)"
              aria-hidden="true"
            />
            <span>
              Spend figures reflect your saved ledger values at 1 USD = ৳
              {formatUsdRate(usdRate)}. Use Sync now on the page header to refresh
              sync status.
            </span>
          </div>
        </article>
      </section>

      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">
              COD Guardrail &amp; Alert Rules
            </h2>
            <p className="mt-1 text-xs text-(--text-muted)">
              Rules to flag risky spend, return spikes, and high Real CPA before
              they hurt cash flow.
            </p>
          </div>
          <StatusBadge
            variant={alertsEnabled ? "success" : "inactive"}
            label={alertsEnabled ? "Alerts active" : "Alerts off"}
          />
        </div>

        {Object.keys(errors).length > 0 ? (
          <p
            role="alert"
            className="mt-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
          >
            Please fix the highlighted threshold values before saving.
          </p>
        ) : null}

        <div className="mt-4 space-y-3">
          <SwitchRow
            id="limit-spend-cap-warning"
            label="Spend cap warning threshold"
            description="Warn when account spend reaches this share of the monthly cap."
            checked={spendCapWarningEnabled}
            disabled={controlsDisabled}
            onToggle={() =>
              setField("spendCapWarningEnabled", !spendCapWarningEnabled)
            }
            inputId="limit-spend-cap-warning-value"
            inputLabel="Threshold"
            inputValue={spendCapWarningPercent}
            inputSuffix="%"
            onInputChange={(value) =>
              setNumberInput("spendCapWarningPercent", value)
            }
          />

          <SwitchRow
            id="limit-high-return-rate"
            label="High return-rate alert"
            description="Flag campaigns when returned orders cross this percentage of total orders."
            checked={highReturnEnabled}
            disabled={controlsDisabled}
            onToggle={() => setField("highReturnEnabled", !highReturnEnabled)}
            inputId="limit-high-return-rate-value"
            inputLabel="Threshold"
            inputValue={highReturnRateAlertPercent}
            inputSuffix="%"
            onInputChange={(value) =>
              setNumberInput("highReturnRateAlertPercent", value)
            }
          />

          <SwitchRow
            id="limit-high-real-cpa"
            label="High Real CPA alert"
            description="Flag campaigns when Real CPA (per delivered COD order) exceeds this amount."
            checked={highCpaEnabled}
            disabled={controlsDisabled}
            onToggle={() => setField("highCpaEnabled", !highCpaEnabled)}
            inputId="limit-high-real-cpa-value"
            inputLabel="Threshold"
            inputValue={highRealCpaAlertBdt}
            inputSuffix="৳"
            onInputChange={(value) =>
              setNumberInput("highRealCpaAlertBdt", value)
            }
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={handleSave}
            className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? "Saving..." : "Save limits and alert rules"}
          </button>
          {!canUpdate ? (
            <p className="text-xs text-(--text-muted)">
              Marketing update permission is required to save changes.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  )
}
