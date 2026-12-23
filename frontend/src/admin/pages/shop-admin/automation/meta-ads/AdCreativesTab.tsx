import { useMemo, useState } from "react"
import { Link } from "react-router"
import {
  ArrowUpRight,
  Clapperboard,
  Image as ImageIcon,
  Layers,
  type LucideIcon,
} from "lucide-react"
import { EmptyState } from "../../../../components/common/EmptyState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import { formatFixed } from "../../../../lib/formatNumber"
import {
  calcRealCpaBdt,
  formatBdt,
  formatUsd,
  usdToBdt,
  type MetaCreativeFormat,
  type MetaCreativeRow,
  type MetaCreativeStatus,
} from "./metaAdsMock"

type FormatFilter = "all" | MetaCreativeFormat

type AdCreativesTabProps = {
  creatives: MetaCreativeRow[]
  usdRate: number
}

type MiniStatProps = {
  label: string
  value: string
  sub?: string
}

const FORMAT_FILTERS: { key: FormatFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "Image 1:1", label: "Image 1:1" },
  { key: "Reel 9:16", label: "Reel 9:16" },
  { key: "Carousel", label: "Carousel" },
]

const FORMAT_ICONS: Record<MetaCreativeFormat, LucideIcon> = {
  "Image 1:1": ImageIcon,
  "Reel 9:16": Clapperboard,
  Carousel: Layers,
}

const CREATIVE_BADGES: Record<
  MetaCreativeStatus,
  { variant: StatusBadgeVariant; label: string }
> = {
  winner: { variant: "success", label: "Winner" },
  fresh: { variant: "info", label: "Fresh" },
  fatigue: { variant: "warning", label: "Fatigue" },
}

function MiniStat({ label, value, sub }: MiniStatProps) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-2">
      <p className="text-xs text-(--text-muted)">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-(--text-primary)">
        {value}
      </p>
      {sub ? (
        <p className="mt-0.5 text-xs tabular-nums text-(--text-muted)">{sub}</p>
      ) : null}
    </div>
  )
}

export function AdCreativesTab({ creatives, usdRate }: AdCreativesTabProps) {
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all")

  const counts = useMemo<Record<FormatFilter, number>>(
    () => ({
      all: creatives.length,
      "Image 1:1": creatives.filter(
        (creative) => creative.format === "Image 1:1",
      ).length,
      "Reel 9:16": creatives.filter(
        (creative) => creative.format === "Reel 9:16",
      ).length,
      Carousel: creatives.filter((creative) => creative.format === "Carousel")
        .length,
    }),
    [creatives],
  )

  const filteredCreatives = useMemo(
    () =>
      formatFilter === "all"
        ? creatives
        : creatives.filter((creative) => creative.format === formatFilter),
    [creatives, formatFilter],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-3">
        <div className="flex flex-wrap items-center gap-2" aria-label="Format filter">
          {FORMAT_FILTERS.map((filter) => {
            const active = formatFilter === filter.key
            return (
              <button
                key={filter.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFormatFilter(filter.key)}
                className={[
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                  active
                    ? "bg-(--primary) text-(--primary-foreground)"
                    : "border border-(--border-light) bg-(--bg-surface) text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)",
                ].join(" ")}
              >
                {filter.label}
                <span className="tabular-nums">({counts[filter.key]})</span>
              </button>
            )
          })}
        </div>
        <p className="text-xs text-(--text-muted)">
          Real CPA is calculated per delivered order.
        </p>
      </div>

      {filteredCreatives.length === 0 ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10">
          <EmptyState
            title="No creatives found"
            description="No creative uses this format in the sample data."
            action={
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setFormatFilter("all")}
                  className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
                >
                  Clear filters
                </button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCreatives.map((creative) => {
            const Icon = FORMAT_ICONS[creative.format]
            const badge = CREATIVE_BADGES[creative.status]
            const realCpa = calcRealCpaBdt(
              creative.spendUsd,
              creative.delivered,
              usdRate,
            )

            return (
              <article
                key={creative.id}
                className="flex flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"
              >
                <div className="relative m-3 flex h-28 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app)">
                  <Icon
                    className="size-9 text-(--primary)"
                    aria-hidden="true"
                  />
                  <span className="absolute left-2 top-2 inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
                    {creative.format}
                  </span>
                </div>

                <div className="flex-1 space-y-3 px-3 pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-(--text-primary)">
                        {creative.title}
                      </h3>
                      <Link
                        to="/shop/automation/meta-ads?tab=performance"
                        className="mt-0.5 inline-block text-xs font-medium text-(--primary) hover:underline"
                      >
                        {creative.campaignName}
                      </Link>
                    </div>
                    <StatusBadge variant={badge.variant} label={badge.label} />
                  </div>

                  <blockquote className="border-l-2 border-(--primary) bg-(--primary-soft) px-2 py-1.5 text-xs italic text-(--text-primary)">
                    “{creative.hook}”
                  </blockquote>

                  <div className="grid grid-cols-2 gap-2">
                    <MiniStat
                      label="Spend"
                      value={formatUsd(creative.spendUsd)}
                      sub={formatBdt(usdToBdt(creative.spendUsd, usdRate))}
                    />
                    <MiniStat
                      label="CTR"
                      value={`${formatFixed(creative.ctr, 2)}%`}
                    />
                    <MiniStat
                      label="Delivered"
                      value={String(creative.delivered)}
                      sub={`${creative.orders} orders`}
                    />
                    <MiniStat
                      label="Real CPA"
                      value={realCpa === null ? "—" : formatBdt(realCpa)}
                    />
                  </div>
                </div>

                <div className="border-t border-(--border-light) bg-(--bg-app) px-3 py-2">
                  <Link
                    to="/shop/automation/ai-studio?tab=write"
                    className="inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
                  >
                    Make variation in AI Studio
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
