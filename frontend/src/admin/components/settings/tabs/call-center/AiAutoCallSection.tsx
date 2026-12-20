import { useMemo, useState } from "react"
import { Clock3, PhoneCall, TrendingUp } from "lucide-react"
import { StatusBadge } from "../../../common/StatusBadge"
import { InlineNotice } from "../../../common/InlineNotice"
import {
  CALL_DASHBOARD_SNAPSHOTS,
  DEFAULT_AI_AUTO_CALL_SETTINGS,
  formatBdtAmount,
  formatDuration,
  type AiAutoCallSettings,
  type CallDateRange,
  type IvrStepConfig,
} from "./callCenterMock"

type AiAutoCallSectionProps = {
  showSample: boolean
  callBalanceLabel: string
}

type NoticeState = { variant: "success" | "error"; message: string } | null

const RANGE_OPTIONS: { id: CallDateRange; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 Days" },
  { id: "30d", label: "30 Days" },
  { id: "all", label: "All" },
]

const VARIABLE_CHIPS = ["{name}", "{amount}", "{store_name}"] as const

function updateStep(
  steps: IvrStepConfig[],
  id: string,
  patch: Partial<IvrStepConfig>
): IvrStepConfig[] {
  return steps.map((step) => (step.id === id ? { ...step, ...patch } : step))
}

export function AiAutoCallSection({
  showSample,
  callBalanceLabel,
}: AiAutoCallSectionProps) {
  const [view, setView] = useState<"dashboard" | "settings">("dashboard")
  const [range, setRange] = useState<CallDateRange>("7d")
  const [settings, setSettings] = useState<AiAutoCallSettings>(
    DEFAULT_AI_AUTO_CALL_SETTINGS
  )
  const [draft, setDraft] = useState<AiAutoCallSettings>(
    DEFAULT_AI_AUTO_CALL_SETTINGS
  )
  const [testPhone, setTestPhone] = useState("01700000000")
  const [notice, setNotice] = useState<NoticeState>(null)

  const snapshot = CALL_DASHBOARD_SNAPSHOTS[range]
  const active = showSample ? snapshot : {
    ...snapshot,
    totalCalls: 0,
    costBdt: 0,
    confirmed: 0,
    cancelled: 0,
    noAnswer: 0,
    forwarded: 0,
    failed: 0,
    avgDurationSec: 0,
    peakHourLabel: "No data yet",
    dailyTrend: [],
    hourly: snapshot.hourly.map((point) => ({ ...point, calls: 0 })),
  }

  const confirmationRate =
    active.totalCalls > 0 ? Math.round((active.confirmed / active.totalCalls) * 100) : 0
  const answerRate =
    active.totalCalls > 0
      ? Math.round(((active.totalCalls - active.noAnswer) / active.totalCalls) * 100)
      : 0

  const maxTrend = useMemo(() => {
    const values = active.dailyTrend.flatMap((point) => [point.calls, point.confirmed])
    return Math.max(1, ...values)
  }, [active.dailyTrend])

  const maxHourly = useMemo(
    () => Math.max(1, ...active.hourly.map((point) => point.calls)),
    [active.hourly]
  )

  const saveSettings = () => {
    setSettings(draft)
    setNotice({
      variant: "success",
      message: "Preview saved locally. No backend API was called.",
    })
  }

  const sendTestCall = () => {
    const trimmed = testPhone.trim()
    if (!trimmed) {
      setNotice({ variant: "error", message: "Enter a phone number for the test call preview." })
      return
    }
    setNotice({
      variant: "success",
      message: `Preview mode: test call would be sent to ${trimmed}. No real call was placed.`,
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-md border border-(--border-light) bg-(--bg-surface) p-1">
          {(["dashboard", "settings"] as const).map((item) => {
            const activeView = view === item
            return (
              <button
                key={item}
                type="button"
                onClick={() => setView(item)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  activeView
                    ? "bg-(--primary-soft) text-(--primary)"
                    : "text-(--text-muted) hover:text-(--text-primary)"
                }`}
              >
                {item === "dashboard" ? "Dashboard" : "Settings"}
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-(--text-muted)">
          <StatusBadge
            variant={settings.enabled ? "success" : "inactive"}
            label={settings.enabled ? "AI Call Verification On" : "AI Call Verification Off"}
          />
          <span className="rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-1">
            Call Balance: <span className="font-medium text-(--text-primary) tabular-nums">{callBalanceLabel}</span>
          </span>
        </div>
      </div>

      {notice ? (
        <InlineNotice
          variant={notice.variant}
          message={notice.message}
          onDismiss={() => setNotice(null)}
          dismissLabel="Dismiss notice"
          className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
            notice.variant === "success"
              ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 text-(--status-delivered-text)"
              : "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 text-(--status-cancelled-text)"
          }`}
          dismissClassName="shrink-0 text-xs font-medium underline underline-offset-2"
        />
      ) : null}

      {view === "dashboard" ? (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {RANGE_OPTIONS.map((option) => {
                const isActive = range === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setRange(option.id)}
                    className={`inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium transition-colors ${
                      isActive
                        ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
                        : "border-(--border-light) bg-(--bg-surface) text-(--text-muted) hover:text-(--text-primary)"
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
              <StatusBadge variant="active" label="Active" />
            </div>
            <div className="text-xs text-(--text-muted)">
              Call Balance: <span className="font-semibold text-(--text-primary) tabular-nums">{callBalanceLabel}</span>
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-3 text-xs text-(--text-muted)">
            <span className="font-medium text-(--text-primary)">Key guide:</span>{" "}
            1 = Confirm · 2 = Cancel · 3 = Moderator · Max {settings.retryAttempts} attempts · {settings.retryGapMinutes} min gap
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <MetricCard
              label="Total Calls"
              value={String(active.totalCalls)}
              hint={`Cost ${formatBdtAmount(active.costBdt)}`}
            />
            <MetricCard
              label="Confirmed"
              value={String(active.confirmed)}
              hint={`${confirmationRate}% confirm rate`}
              valueClassName="text-(--status-delivered-text)"
            />
            <MetricCard
              label="Cancelled"
              value={String(active.cancelled)}
              hint="Customer pressed 2"
              valueClassName="text-(--status-cancelled-text)"
            />
            <MetricCard
              label="No Answer"
              value={String(active.noAnswer)}
              hint={`${answerRate}% answer rate`}
              valueClassName="text-(--status-pending-text)"
            />
            <MetricCard
              label="Forwarded"
              value={String(active.forwarded)}
              hint="Transferred to moderator"
              valueClassName="text-(--status-confirmed-text)"
            />
            <MetricCard
              label="Failed"
              value={String(active.failed)}
              hint="Call could not be completed"
              valueClassName="text-(--status-cancelled-text)"
            />
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-(--text-primary)">Confirmation Rate</p>
                <p className="mt-0.5 text-xs text-(--text-muted)">
                  Confirmed calls out of total calls for the selected range.
                </p>
              </div>
              <p className="text-sm font-semibold text-(--text-primary) tabular-nums">{confirmationRate}%</p>
            </div>
            <div className="mt-3 h-2 rounded-full bg-(--bg-surface-hover)">
              <div
                className="h-2 rounded-full bg-(--primary)"
                style={{ width: `${confirmationRate}%` }}
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-(--text-primary)">Call Trend</p>
                  <p className="mt-0.5 text-xs text-(--text-muted)">Total calls vs confirmed calls.</p>
                </div>
                <TrendingUp className="size-4 text-(--text-muted)" />
              </div>
              {active.dailyTrend.length === 0 ? (
                <div className="mt-6 rounded-md border border-dashed border-(--border-light) bg-(--bg-app) px-4 py-8 text-center text-sm text-(--text-muted)">
                  No call trend data for this preview state.
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  {active.dailyTrend.map((point) => (
                    <div key={point.label} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-(--text-primary)">{point.label}</span>
                        <span className="text-(--text-muted) tabular-nums">
                          {point.calls} calls · {point.confirmed} confirmed
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 rounded-full bg-(--bg-surface-hover)">
                          <div
                            className="h-2 rounded-full bg-(--primary)"
                            style={{ width: `${(point.calls / maxTrend) * 100}%` }}
                          />
                        </div>
                        <div className="h-2 rounded-full bg-(--bg-surface-hover)">
                          <div
                            className="h-2 rounded-full bg-(--status-delivered-text)"
                            style={{ width: `${(point.confirmed / maxTrend) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center gap-4 pt-1 text-xs text-(--text-muted)">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-(--primary)" /> Total calls
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-(--status-delivered-text)" /> Confirmed
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Avg Duration</p>
                      <p className="mt-2 text-xl font-bold text-(--text-primary) tabular-nums">
                        {formatDuration(active.avgDurationSec)}
                      </p>
                    </div>
                    <Clock3 className="size-4 text-(--text-muted)" />
                  </div>
                </div>
                <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Peak Hour</p>
                      <p className="mt-2 text-sm font-semibold text-(--text-primary)">{active.peakHourLabel}</p>
                    </div>
                    <PhoneCall className="size-4 text-(--text-muted)" />
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
                <p className="text-sm font-semibold text-(--text-primary)">Hourly Distribution</p>
                <p className="mt-0.5 text-xs text-(--text-muted)">Call volume by time of day.</p>
                <div className="mt-4 space-y-2.5">
                  {active.hourly.map((point) => (
                    <div key={point.hour} className="flex items-center gap-3">
                      <span className="w-14 shrink-0 text-xs text-(--text-muted)">{point.hour}</span>
                      <div className="h-2 flex-1 rounded-full bg-(--bg-surface-hover)">
                        <div
                          className="h-2 rounded-full bg-(--primary)"
                          style={{ width: `${(point.calls / maxHourly) * 100}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-xs text-(--text-muted) tabular-nums">{point.calls}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-(--text-primary)">AI Call Verification</h2>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Control automated IVR verification calls for COD orders. This is a UI-only preview.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <ToggleRow
                  label="AI Call Verification"
                  checked={draft.enabled}
                  onChange={(checked) => setDraft((prev) => ({ ...prev, enabled: checked }))}
                />
                <ToggleRow
                  label="Auto Call"
                  checked={draft.autoCallOnOrder}
                  onChange={(checked) => setDraft((prev) => ({ ...prev, autoCallOnOrder: checked }))}
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {draft.steps.map((step) => (
              <div key={step.id} className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex size-6 items-center justify-center rounded-full bg-(--primary-soft) text-xs font-semibold text-(--primary)">
                        {step.stepNumber}
                      </span>
                      <h3 className="text-sm font-semibold text-(--text-primary)">{step.label}</h3>
                    </div>
                    <p className="mt-1 text-xs text-(--text-muted)">{step.description}</p>
                  </div>
                  <div className="inline-flex w-fit rounded-md border border-(--border-light) bg-(--bg-app) p-1">
                    {(["tts", "audio"] as const).map((mode) => {
                      const activeMode = step.mode === mode
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              steps: updateStep(prev.steps, step.id, { mode }),
                            }))
                          }
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                            activeMode
                              ? "bg-(--bg-surface) text-(--primary) shadow-sm"
                              : "text-(--text-muted) hover:text-(--text-primary)"
                          }`}
                        >
                          {mode === "tts" ? "TTS" : "Audio"}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {(step.id === "greeting" || step.id === "confirmation") && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-(--text-muted)">Variables:</span>
                    {VARIABLE_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            steps: updateStep(prev.steps, step.id, {
                              text: `${step.text}${step.text.endsWith(" ") ? "" : " "}${chip}`,
                            }),
                          }))
                        }
                        className="rounded-md border border-(--border-light) bg-(--bg-app) px-2 py-1 text-xs font-medium text-(--text-primary) hover:border-(--primary) hover:text-(--primary)"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-3">
                  {step.mode === "tts" ? (
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Message text</span>
                      <textarea
                        value={step.text}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            steps: updateStep(prev.steps, step.id, { text: e.target.value }),
                          }))
                        }
                        rows={3}
                        className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                      />
                    </label>
                  ) : (
                    <div className="rounded-md border border-dashed border-(--border-light) bg-(--bg-app) px-4 py-4">
                      <p className="text-sm font-medium text-(--text-primary)">
                        {step.audioFileName ?? "No audio selected"}
                      </p>
                      <p className="mt-1 text-xs text-(--text-muted)">MP3 / WAV preview only. No file upload is performed.</p>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            steps: updateStep(prev.steps, step.id, {
                              audioFileName: `${step.id}-preview.mp3`,
                            }),
                          }))
                        }
                        className="mt-3 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                      >
                        Choose mock audio
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <h3 className="text-sm font-semibold text-(--text-primary)">Call handling rules</h3>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <InputField
                label="Last-resort number (digit 3)"
                value={draft.lastResortNumber}
                onChange={(value) => setDraft((prev) => ({ ...prev, lastResortNumber: value }))}
                placeholder="01700000000"
              />
              <NumberField
                label="Retry attempts"
                value={draft.retryAttempts}
                min={1}
                max={10}
                onChange={(value) => setDraft((prev) => ({ ...prev, retryAttempts: value }))}
              />
              <NumberField
                label="Retry gap (minutes)"
                value={draft.retryGapMinutes}
                min={1}
                max={120}
                onChange={(value) => setDraft((prev) => ({ ...prev, retryGapMinutes: value }))}
              />
              <NumberField
                label="Calls at once"
                value={draft.maxConcurrency}
                min={1}
                max={50}
                onChange={(value) => setDraft((prev) => ({ ...prev, maxConcurrency: value }))}
              />
              <div className="sm:col-span-2 lg:col-span-2">
                <ToggleRow
                  label="IVR Confirm -> Auto Order Create"
                  checked={draft.ivrAutoCreateOrder}
                  onChange={(checked) => setDraft((prev) => ({ ...prev, ivrAutoCreateOrder: checked }))}
                  description="When enabled, a confirmed IVR response would auto-create/confirm the order in a future connected flow."
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={saveSettings}
                className="inline-flex h-9 items-center rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
              >
                Save settings
              </button>
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <h3 className="text-sm font-semibold text-(--text-primary)">Test this template</h3>
            <p className="mt-1 text-xs text-(--text-muted)">
              Send a preview test call to a mobile number. No real call or backend request will happen.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <label className="block flex-1">
                <span className="sr-only">Test mobile number</span>
                <input
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                />
              </label>
              <button
                type="button"
                onClick={sendTestCall}
                className="inline-flex h-10 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) px-4 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                Send test call
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function MetricCard({
  label,
  value,
  hint,
  valueClassName,
}: {
  label: string
  value: string
  hint: string
  valueClassName?: string
}) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
      <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">{label}</p>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${valueClassName ?? "text-(--text-primary)"}`}>{value}</p>
      <p className="mt-1 text-xs text-(--text-muted)">{hint}</p>
    </div>
  )
}

function ToggleRow({
  label,
  checked,
  onChange,
  description,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  description?: string
}) {
  return (
    <label className="flex items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? "border-(--primary) bg-(--primary)"
            : "border-(--border-light) bg-(--bg-surface-hover)"
        }`}
      >
        <span
          className={`inline-block size-4 rounded-full bg-(--bg-surface) transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-(--text-primary)">{label}</span>
        {description ? <span className="mt-0.5 block text-xs text-(--text-muted)">{description}</span> : null}
      </span>
    </label>
  )
}

function InputField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
      />
    </label>
  )
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const next = Number(e.target.value)
          if (Number.isNaN(next)) return
          onChange(Math.min(max, Math.max(min, next)))
        }}
        className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
      />
    </label>
  )
}
