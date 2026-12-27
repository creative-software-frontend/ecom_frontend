import { ArrowUpRight, Info } from "lucide-react"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import {
  calcDecimalPercent,
  formatBdt,
  parseScaledDecimal,
  formatIsoDate,
  formatShortDay,
  formatUsd,
  formatUsdRate,
  type MetaAdsSummary,
  type MetaAdsTab,
} from "../../../../types/metaAds"

type SummaryTabProps = {
  summary: MetaAdsSummary | undefined
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  onOpenTab: (tab: MetaAdsTab) => void
}

type KpiCardProps = {
  label: string
  primary: string
  secondary?: string
}

const panelClassName = "rounded-md border border-(--border-light) bg-(--bg-surface) p-4"

function KpiCard({ label, primary, secondary }: KpiCardProps) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-3">
      <p className="text-xs font-medium text-(--text-muted)">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-(--text-primary)">
        {primary}
      </p>
      {secondary ? (
        <p className="mt-0.5 text-xs tabular-nums text-(--text-muted)">
          {secondary}
        </p>
      ) : null}
    </div>
  )
}

export function SummaryTab({
  summary,
  isLoading,
  errorMessage,
  onRetry,
  onOpenTab,
}: SummaryTabProps) {
  if (isLoading) {
    return (
      <LoadingState className={panelClassName}>
        <p className="text-sm text-(--text-muted)">Loading Meta Ads summary...</p>
      </LoadingState>
    )
  }

  if (errorMessage) {
    return (
      <ErrorState
        className={panelClassName}
        message={errorMessage}
        onRetry={onRetry}
        messageClassName="text-sm text-(--status-cancelled-text)"
        buttonClassName="mt-3 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
        role="alert"
      />
    )
  }

  if (!summary) return null

  const { kpis, alerts, dailyTrends } = summary
  const peakSpendUsd = dailyTrends.reduce(
    (peak, point) =>
      parseScaledDecimal(point.spendUsd, 2) > parseScaledDecimal(peak, 2)
        ? point.spendUsd
        : peak,
    "0.00",
  )
  const hasSpend = parseScaledDecimal(peakSpendUsd, 2) > 0n

  return (
    <div className="space-y-4">
      <section
        aria-label="Meta ads key metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        <KpiCard
          label="Ad Spend"
          primary={formatUsd(kpis.spendUsd)}
          secondary={formatBdt(kpis.spendBdt)}
        />
        <KpiCard label="Meta Orders" primary={String(kpis.orders)} />
        <KpiCard label="Delivered Orders" primary={String(kpis.delivered)} />
        <KpiCard
          label="Delivery Rate"
          primary={`${kpis.deliveryRate}%`}
          secondary={`${kpis.delivered} of ${kpis.orders} orders`}
        />
        <KpiCard
          label="Real CPA"
          primary={
            kpis.realCpaBdt === null ? "—" : formatBdt(kpis.realCpaBdt)
          }
          secondary="per delivered order"
        />
        <KpiCard
          label="Ad ROAS"
          primary={kpis.roas === null ? "—" : `${kpis.roas}x`}
          secondary={formatBdt(kpis.spendBdt)}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className={panelClassName}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-(--text-primary)">
                7-Day Recorded Ad Spend
              </h2>
              <p className="mt-0.5 text-xs text-(--text-muted)">
                Recorded expense entries from your shop database, not live Meta API data.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-(--text-muted)">
              <span className="h-2 w-3 rounded-sm bg-(--primary)" />
              USD spend
            </span>
          </div>

          {dailyTrends.length === 0 || !hasSpend ? (
            <p className="mt-4 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-4 text-xs text-(--text-muted)">
              No ad spend recorded in the last 7 days. Add an expense on the Expenses tab to start tracking daily spend.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {dailyTrends.map((point) => (
                <div key={point.date} className="flex items-center gap-3">
                  <span className="w-16 shrink-0 text-xs text-(--text-muted)">
                    {formatShortDay(point.date)}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="h-2 overflow-hidden rounded-sm bg-(--bg-app)">
                      <div
                        className="h-full rounded-sm bg-(--primary)"
                        style={{
                          width: `${calcDecimalPercent(point.spendUsd, peakSpendUsd)}%`,
                        }}
                      />
                    </div>
                    <p className="text-xs text-(--text-muted)">
                      {formatIsoDate(point.date)}
                    </p>
                  </div>
                  <span className="w-44 shrink-0 text-right text-xs tabular-nums text-(--text-primary)">
                    {formatUsd(point.spendUsd)} · {formatBdt(point.spendBdt)}
                    <span className="block text-(--text-muted)">
                      {point.expenseCount}{" "}
                      {point.expenseCount === 1 ? "entry" : "entries"}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-4 text-xs text-(--text-muted)">
            Bar length is relative to the seven-day USD spend peak.
          </p>
        </section>

        <section className={panelClassName}>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-(--text-primary)">
              COD Action Alerts
            </h2>
            <StatusBadge variant="info" label="3 signals" />
          </div>
          <p className="mt-0.5 text-xs text-(--text-muted)">
            Computed from your campaigns and creatives on the server.
          </p>

          <div className="mt-4 space-y-3">
            <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-(--text-primary)">
                  Top scaling campaign
                </p>
                <StatusBadge variant="success" label="Scale" />
              </div>
              <p className="mt-1 text-xs text-(--text-muted)">
                {alerts.topScale > 0
                  ? `${alerts.topScale} active campaign${alerts.topScale === 1 ? " is" : "s are"} marked to scale. Review spend gradually.`
                  : "No active campaign is ready to scale yet."}
              </p>
              <button
                type="button"
                onClick={() => onOpenTab("performance")}
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
              >
                Review in Ad Performance
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-(--text-primary)">
                  High return-rate warning
                </p>
                <StatusBadge variant="warning" label="Watch" />
              </div>
              <p className="mt-1 text-xs text-(--text-muted)">
                {alerts.highReturn > 0
                  ? `${alerts.highReturn} campaign${alerts.highReturn === 1 ? " has" : "s have"} crossed your return-rate alert threshold. Check COD notes before scaling.`
                  : "No campaigns currently exceed the return-rate threshold."}
              </p>
              <button
                type="button"
                onClick={() => onOpenTab("performance")}
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
              >
                Review in Ad Performance
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-(--text-primary)">
                  Creative fatigue alert
                </p>
                <StatusBadge variant="warning" label="Fatigue" />
              </div>
              <p className="mt-1 text-xs text-(--text-muted)">
                {alerts.fatigueCount > 0
                  ? `${alerts.fatigueCount} creative${alerts.fatigueCount === 1 ? " shows" : "s show"} fatigue. Test a fresh hook this week.`
                  : "No fatigued creatives recorded yet."}
              </p>
              <button
                type="button"
                onClick={() => onOpenTab("creatives")}
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
              >
                Open Ad Creatives
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-xs text-(--text-muted)">
        <span className="inline-flex items-center gap-2">
          <Info className="size-4 shrink-0 text-(--primary)" aria-hidden="true" />
          Real CPA and all BDT values use 1 USD = ৳{formatUsdRate(summary.usdRate)}.
        </span>
        <button
          type="button"
          onClick={() => onOpenTab("settings")}
          className="font-medium text-(--primary) hover:underline"
        >
          Open currency settings
        </button>
      </div>
    </div>
  )
}
