import { useMemo } from "react"
import { ArrowUpRight, Info } from "lucide-react"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import { formatFixed } from "../../../../lib/formatNumber"
import {
  calcDeliveryRate,
  calcRealCpaBdt,
  calcReturnRate,
  calcRoas,
  formatBdt,
  formatUsd,
  usdToBdt,
  type MetaAdsTab,
  type MetaCampaignRow,
  type MetaCreativeRow,
  type MetaDailyTrendPoint,
  type MetaVerdict,
} from "./metaAdsMock"

type SummaryTabProps = {
  campaigns: MetaCampaignRow[]
  creatives: MetaCreativeRow[]
  dailyTrends: MetaDailyTrendPoint[]
  usdRate: number
  onOpenTab: (tab: MetaAdsTab) => void
}

type KpiCardProps = {
  label: string
  primary: string
  secondary?: string
}

function verdictBadgeVariant(verdict: MetaVerdict): StatusBadgeVariant {
  if (verdict === "scale") return "success"
  if (verdict === "watch") return "warning"
  return "danger"
}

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
  campaigns,
  creatives,
  dailyTrends,
  usdRate,
  onOpenTab,
}: SummaryTabProps) {
  const metrics = useMemo(() => {
    const spendUsd = campaigns.reduce((sum, campaign) => sum + campaign.spendUsd, 0)
    const orders = campaigns.reduce((sum, campaign) => sum + campaign.orders, 0)
    const delivered = campaigns.reduce(
      (sum, campaign) => sum + campaign.delivered,
      0,
    )
    const revenueBdt = campaigns.reduce(
      (sum, campaign) => sum + campaign.revenueBdt,
      0,
    )

    return {
      spendUsd,
      spendBdt: usdToBdt(spendUsd, usdRate),
      orders,
      delivered,
      deliveryRate: calcDeliveryRate(orders, delivered),
      realCpaBdt: calcRealCpaBdt(spendUsd, delivered, usdRate),
      roas: calcRoas(revenueBdt, spendUsd, usdRate),
    }
  }, [campaigns, usdRate])

  const alerts = useMemo(() => {
    const roasOf = (campaign: MetaCampaignRow): number =>
      calcRoas(campaign.revenueBdt, campaign.spendUsd, usdRate) ?? 0

    const scaling = campaigns.filter((campaign) => campaign.verdict === "scale")
    const topScale =
      scaling.length > 0
        ? scaling.reduce((best, current) =>
            roasOf(current) > roasOf(best) ? current : best,
          )
        : null

    const highReturn =
      campaigns.length > 0
        ? campaigns.reduce((best, current) =>
            calcReturnRate(current.orders, current.returned) >
            calcReturnRate(best.orders, best.returned)
              ? current
              : best,
          )
        : null

    const fatigueCount = creatives.filter(
      (creative) => creative.status === "fatigue",
    ).length

    return {
      topScale,
      topScaleRoas: topScale ? roasOf(topScale) : null,
      highReturn,
      highReturnRate: highReturn
        ? calcReturnRate(highReturn.orders, highReturn.returned)
        : 0,
      fatigueCount,
    }
  }, [campaigns, creatives, usdRate])

  const trendScale = useMemo(() => {
    return {
      spend: Math.max(
        1,
        ...dailyTrends.map((point) => point.spendUsd),
      ),
      delivered: Math.max(1, ...dailyTrends.map((point) => point.delivered)),
    }
  }, [dailyTrends])

  const percentOf = (value: number, max: number): number =>
    Math.max(0, Math.min(100, (value / max) * 100))

  return (
    <div className="space-y-4">
      <section
        aria-label="Meta ads key metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        <KpiCard
          label="Ad Spend"
          primary={formatUsd(metrics.spendUsd)}
          secondary={formatBdt(metrics.spendBdt)}
        />
        <KpiCard label="Meta Orders" primary={String(metrics.orders)} />
        <KpiCard label="Delivered Orders" primary={String(metrics.delivered)} />
        <KpiCard
          label="Delivery Rate"
          primary={`${formatFixed(metrics.deliveryRate, 1)}%`}
          secondary={`${metrics.delivered} of ${metrics.orders} orders`}
        />
        <KpiCard
          label="Real CPA"
          primary={
            metrics.realCpaBdt === null ? "—" : formatBdt(metrics.realCpaBdt)
          }
          secondary="per delivered order"
        />
        <KpiCard
          label="Ad ROAS"
          primary={metrics.roas === null ? "—" : `${formatFixed(metrics.roas, 2)}x`}
          secondary={formatBdt(metrics.spendBdt)}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-(--text-primary)">
                7-Day Spend vs Delivered Orders
              </h2>
              <p className="mt-0.5 text-xs text-(--text-muted)">
                Flat daily comparison from local sample data.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-(--text-muted)">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-3 rounded-sm bg-(--primary)" />
                Spend
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-3 rounded-sm bg-(--primary-soft) ring-1 ring-(--primary)" />
                Delivered
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {dailyTrends.map((point) => (
              <div key={point.dayLabel} className="flex items-center gap-3">
                <span className="w-9 shrink-0 text-xs text-(--text-muted)">
                  {point.dayLabel}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="h-1.5 overflow-hidden rounded-sm bg-(--bg-app)">
                    <div
                      className="h-full rounded-sm bg-(--primary)"
                      style={{
                        width: `${percentOf(point.spendUsd, trendScale.spend)}%`,
                      }}
                    />
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-sm bg-(--bg-app)">
                    <div
                      className="h-full rounded-sm bg-(--primary-soft) ring-1 ring-(--primary)"
                      style={{
                        width: `${percentOf(point.delivered, trendScale.delivered)}%`,
                      }}
                    />
                  </div>
                </div>
                <span className="w-32 shrink-0 text-right text-xs tabular-nums text-(--text-primary)">
                  {formatUsd(point.spendUsd)} · {point.delivered} delivered
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-(--text-muted)">
            Bar length is relative to each series' seven-day peak.
          </p>
        </section>

        <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-(--text-primary)">
              COD Action Alerts
            </h2>
            <StatusBadge variant="info" label="3 signals" />
          </div>
          <p className="mt-0.5 text-xs text-(--text-muted)">
            Derived from spend, delivery and creative status.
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
                {alerts.topScale
                  ? `${alerts.topScale.name} is at ${formatFixed(alerts.topScaleRoas, 2)}x ROAS. Increase spend gradually.`
                  : "No campaign is ready to scale yet."}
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
                <StatusBadge
                  variant={verdictBadgeVariant(
                    alerts.highReturn?.verdict ?? "watch",
                  )}
                  label="Watch"
                />
              </div>
              <p className="mt-1 text-xs text-(--text-muted)">
                {alerts.highReturn
                  ? `${alerts.highReturn.name} has ${formatFixed(alerts.highReturnRate, 1)}% returned orders. Check COD notes before scaling.`
                  : "No return-rate data available yet."}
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
                  ? `${alerts.fatigueCount} creative${alerts.fatigueCount === 1 ? "" : "s"} show fatigue. Test a fresh hook this week.`
                  : "No fatigued creatives in the current sample."}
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
          Real CPA and all BDT values use 1 USD = ৳{usdRate}.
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
