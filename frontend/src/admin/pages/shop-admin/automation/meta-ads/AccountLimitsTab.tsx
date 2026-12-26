import { useState } from "react"
import { AlertTriangle, CreditCard, ShieldCheck } from "lucide-react"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import {
  formatBdt,
  formatUsd,
  usdToBdt,
  type MetaAccountLimits,
} from "./metaAdsMock"

type AccountLimitsTabProps = {
  limits: MetaAccountLimits
  usdRate: number
  onSave: (next: MetaAccountLimits) => void
}

function healthBadgeVariant(
  health: MetaAccountLimits["accountHealth"]
): StatusBadgeVariant {
  if (health === "healthy") return "success"
  if (health === "warning") return "warning"
  return "danger"
}

function healthLabel(health: MetaAccountLimits["accountHealth"]): string {
  if (health === "healthy") return "Healthy"
  if (health === "warning") return "Warning"
  return "Restricted"
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, value))
}

function percent(used: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  return clampPercent((used / total) * 100)
}

function progressFillClass(value: number): string {
  if (value >= 90) return "bg-(--status-cancelled-text)"
  if (value >= 75) return "bg-(--status-pending-text)"
  return "bg-(--primary)"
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
  const safeValue = clampPercent(value)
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
  inputMin: number
  inputMax?: number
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
  inputMin,
  inputMax,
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
              onClick={onToggle}
              className={[
                "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors",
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
              type="number"
              min={inputMin}
              max={inputMax}
              step="1"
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

export function AccountLimitsTab({
  limits,
  usdRate,
  onSave,
}: AccountLimitsTabProps) {
  const [draft, setDraft] = useState<MetaAccountLimits>(limits)
  const [spendCapWarningEnabled, setSpendCapWarningEnabled] = useState(true)
  const [highReturnEnabled, setHighReturnEnabled] = useState(true)
  const [highCpaEnabled, setHighCpaEnabled] = useState(true)
  const [spendCapWarningInput, setSpendCapWarningInput] = useState(
    String(limits.spendCapWarningPercent)
  )
  const [highReturnInput, setHighReturnInput] = useState(
    String(limits.highReturnRateAlertPercent)
  )
  const [highCpaInput, setHighCpaInput] = useState(
    String(limits.highRealCpaAlertBdt)
  )
  const [notice, setNotice] = useState<string | null>(null)

  const monthlyPercent = percent(
    draft.currentMonthlySpendUsd,
    draft.monthlySpendLimitUsd
  )
  const dailyPercent = percent(
    draft.currentDailySpendUsd,
    draft.dailySpendLimitUsd
  )
  const monthlyRemainingUsd = Math.max(
    0,
    draft.monthlySpendLimitUsd - draft.currentMonthlySpendUsd
  )
  const dailyRemainingUsd = Math.max(
    0,
    draft.dailySpendLimitUsd - draft.currentDailySpendUsd
  )

  const handleSave = () => {
    const spendCapWarningPercent = Number(spendCapWarningInput)
    const highReturnRateAlertPercent = Number(highReturnInput)
    const highRealCpaAlertBdt = Number(highCpaInput)

    const next: MetaAccountLimits = {
      ...draft,
      alertsEnabled:
        spendCapWarningEnabled || highReturnEnabled || highCpaEnabled,
      spendCapWarningPercent:
        Number.isFinite(spendCapWarningPercent) &&
        spendCapWarningPercent >= 0 &&
        spendCapWarningPercent <= 100
          ? spendCapWarningPercent
          : draft.spendCapWarningPercent,
      highReturnRateAlertPercent:
        Number.isFinite(highReturnRateAlertPercent) &&
        highReturnRateAlertPercent >= 0 &&
        highReturnRateAlertPercent <= 100
          ? highReturnRateAlertPercent
          : draft.highReturnRateAlertPercent,
      highRealCpaAlertBdt:
        Number.isFinite(highRealCpaAlertBdt) && highRealCpaAlertBdt >= 0
          ? Math.round(highRealCpaAlertBdt)
          : draft.highRealCpaAlertBdt,
    }

    setDraft(next)
    setSpendCapWarningInput(String(next.spendCapWarningPercent))
    setHighReturnInput(String(next.highReturnRateAlertPercent))
    setHighCpaInput(String(next.highRealCpaAlertBdt))
    onSave(next)
    setNotice("Alert rules updated for this preview session.")
  }

  return (
    <div className="space-y-4">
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
              variant={healthBadgeVariant(draft.accountHealth)}
              label={healthLabel(draft.accountHealth)}
            />
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-(--text-muted)">Account ID</dt>
              <dd className="mt-0.5 text-sm font-medium text-(--text-primary) tabular-nums">
                {draft.adAccountId}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-(--text-muted)">Account name</dt>
              <dd className="mt-0.5 text-sm font-medium text-(--text-primary)">
                {draft.accountName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-(--text-muted)">Payment card</dt>
              <dd className="mt-0.5 text-sm font-medium text-(--text-primary) tabular-nums">
                •••• {draft.paymentCardLast4}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-(--text-muted)">Active campaigns</dt>
              <dd className="mt-0.5 text-sm font-medium text-(--text-primary) tabular-nums">
                {draft.activeCampaigns} / {draft.maxActiveCampaigns}
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <ProgressBar
              label="Monthly spend used"
              usedLabel={formatUsd(draft.currentMonthlySpendUsd)}
              capLabel={formatUsd(draft.monthlySpendLimitUsd)}
              usedBdtLabel={formatBdt(
                usdToBdt(draft.currentMonthlySpendUsd, usdRate)
              )}
              capBdtLabel={formatBdt(
                usdToBdt(draft.monthlySpendLimitUsd, usdRate)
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
              ({formatBdt(usdToBdt(monthlyRemainingUsd, usdRate))})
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

          <div className="mt-4">
            <ProgressBar
              label="Daily spend used"
              usedLabel={formatUsd(draft.currentDailySpendUsd)}
              capLabel={formatUsd(draft.dailySpendLimitUsd)}
              usedBdtLabel={formatBdt(
                usdToBdt(draft.currentDailySpendUsd, usdRate)
              )}
              capBdtLabel={formatBdt(
                usdToBdt(draft.dailySpendLimitUsd, usdRate)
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
                {formatBdt(usdToBdt(dailyRemainingUsd, usdRate))}
              </p>
            </div>
            <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <p className="text-xs text-(--text-muted)">Daily cap</p>
              <p className="mt-1 text-lg font-semibold text-(--text-primary) tabular-nums">
                {formatUsd(draft.dailySpendLimitUsd)}
              </p>
              <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">
                {formatBdt(usdToBdt(draft.dailySpendLimitUsd, usdRate))}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-muted)">
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0 text-(--status-pending-text)"
              aria-hidden="true"
            />
            <span>
              Daily pacing is based on the latest synced spend. Use Sync now on
              the page header to refresh.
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
              Preview-only rules to flag risky spend, return spikes, and high
              Real CPA before they hurt cash flow.
            </p>
          </div>
          <StatusBadge
            variant={draft.alertsEnabled ? "success" : "inactive"}
            label={draft.alertsEnabled ? "Alerts active" : "Alerts off"}
          />
        </div>

        <div className="mt-4 space-y-3">
          <SwitchRow
            id="limit-spend-cap-warning"
            label="Spend cap warning threshold"
            description="Warn when account spend reaches this share of the monthly cap."
            checked={spendCapWarningEnabled}
            onToggle={() => {
              setSpendCapWarningEnabled((value) => !value)
              setNotice(null)
            }}
            inputId="limit-spend-cap-warning-value"
            inputLabel="Threshold"
            inputValue={spendCapWarningInput}
            inputSuffix="%"
            onInputChange={(value) => {
              setSpendCapWarningInput(value)
              setNotice(null)
            }}
            inputMin={1}
            inputMax={100}
          />

          <SwitchRow
            id="limit-high-return-rate"
            label="High return-rate alert"
            description="Flag campaigns when returned orders cross this percentage of total orders."
            checked={highReturnEnabled}
            onToggle={() => {
              setHighReturnEnabled((value) => !value)
              setNotice(null)
            }}
            inputId="limit-high-return-rate-value"
            inputLabel="Threshold"
            inputValue={highReturnInput}
            inputSuffix="%"
            onInputChange={(value) => {
              setHighReturnInput(value)
              setNotice(null)
            }}
            inputMin={1}
            inputMax={100}
          />

          <SwitchRow
            id="limit-high-real-cpa"
            label="High Real CPA alert"
            description="Flag campaigns when Real CPA (per delivered COD order) exceeds this amount."
            checked={highCpaEnabled}
            onToggle={() => {
              setHighCpaEnabled((value) => !value)
              setNotice(null)
            }}
            inputId="limit-high-real-cpa-value"
            inputLabel="Threshold"
            inputValue={highCpaInput}
            inputSuffix="৳"
            onInputChange={(value) => {
              setHighCpaInput(value)
              setNotice(null)
            }}
            inputMin={0}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
          >
            Save alert rules
          </button>
          {notice ? (
            <p
              className="text-xs text-(--status-delivered-text)"
              role="status"
              aria-live="polite"
            >
              {notice}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  )
}
