import { useMemo, useState } from "react"
import { Pause, Play, Search } from "lucide-react"
import { ConfirmationDialog } from "../../../../components/common/ConfirmationDialog"
import { EmptyState } from "../../../../components/common/EmptyState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import { formatFixed } from "../../../../lib/formatNumber"
import {
  calcRealCpaBdt,
  calcReturnRate,
  formatBdt,
  formatUsd,
  usdToBdt,
  type MetaCampaignRow,
  type MetaVerdict,
} from "./metaAdsMock"

type VerdictFilter = "all" | MetaVerdict

type AdPerformanceTabProps = {
  campaigns: MetaCampaignRow[]
  usdRate: number
  onPauseCampaign: (id: string) => void
  onResumeCampaign: (id: string) => void
}

const VERDICT_FILTERS: { key: VerdictFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "scale", label: "Scale" },
  { key: "watch", label: "Watch" },
  { key: "pause", label: "Pause" },
]

function verdictBadgeVariant(verdict: MetaVerdict): StatusBadgeVariant {
  if (verdict === "scale") return "success"
  if (verdict === "watch") return "warning"
  return "danger"
}

export function AdPerformanceTab({
  campaigns,
  usdRate,
  onPauseCampaign,
  onResumeCampaign,
}: AdPerformanceTabProps) {
  const [search, setSearch] = useState("")
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all")
  const [pendingPauseId, setPendingPauseId] = useState<string | null>(null)

  const counts = useMemo<Record<VerdictFilter, number>>(
    () => ({
      all: campaigns.length,
      scale: campaigns.filter((campaign) => campaign.verdict === "scale").length,
      watch: campaigns.filter((campaign) => campaign.verdict === "watch").length,
      pause: campaigns.filter((campaign) => campaign.verdict === "pause").length,
    }),
    [campaigns],
  )

  const filteredCampaigns = useMemo(() => {
    const query = search.trim().toLowerCase()
    return campaigns.filter((campaign) => {
      const matchesVerdict =
        verdictFilter === "all" || campaign.verdict === verdictFilter
      const matchesQuery =
        query.length === 0 ||
        campaign.name.toLowerCase().includes(query) ||
        campaign.objective.toLowerCase().includes(query)
      return matchesVerdict && matchesQuery
    })
  }, [campaigns, search, verdictFilter])

  const pendingCampaign =
    campaigns.find((campaign) => campaign.id === pendingPauseId) ?? null

  const clearFilters = () => {
    setSearch("")
    setVerdictFilter("all")
  }

  const handleConfirmPause = () => {
    if (pendingPauseId !== null) onPauseCampaign(pendingPauseId)
    setPendingPauseId(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-3">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-(--text-muted)"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or objective"
            aria-label="Search campaigns by name or objective"
            className="h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pl-8 pr-3 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2" aria-label="Verdict filter">
          {VERDICT_FILTERS.map((filter) => {
            const active = verdictFilter === filter.key
            return (
              <button
                key={filter.key}
                type="button"
                aria-pressed={active}
                onClick={() => setVerdictFilter(filter.key)}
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
      </div>

      {filteredCampaigns.length === 0 ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10">
          <EmptyState
            title="No campaigns found"
            description="Try a different search term or verdict filter."
            action={
              <div className="mt-4">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
                >
                  Clear filters
                </button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-(--border-light) bg-(--bg-surface)">
          <table className="w-full min-w-[1080px] text-left text-xs">
            <thead className="bg-(--bg-table-header) text-(--text-muted)">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Campaign
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Status
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Verdict
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Spend
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Clicks / CTR
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Orders / Delivered / Return %
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Real CPA
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredCampaigns.map((campaign) => {
                const realCpa = calcRealCpaBdt(
                  campaign.spendUsd,
                  campaign.delivered,
                  usdRate,
                )
                const returnRate = calcReturnRate(
                  campaign.orders,
                  campaign.returned,
                )

                return (
                  <tr
                    key={campaign.id}
                    className="border-t border-(--border-light)"
                  >
                    <td className="max-w-xs px-3 py-2.5 align-top">
                      <p className="text-sm font-medium text-(--text-primary)">
                        {campaign.name}
                      </p>
                      <p className="mt-0.5 text-xs text-(--text-muted)">
                        {campaign.objective}
                      </p>
                      <p className="mt-1 text-xs text-(--text-muted)">
                        {campaign.recommendation}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <StatusBadge
                        variant={
                          campaign.status === "active" ? "active" : "inactive"
                        }
                        label={campaign.status === "active" ? "Active" : "Paused"}
                      />
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <StatusBadge
                        variant={verdictBadgeVariant(campaign.verdict)}
                        label={
                          campaign.verdict === "scale"
                            ? "Scale"
                            : campaign.verdict === "watch"
                              ? "Watch"
                              : "Pause"
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5 align-top tabular-nums text-(--text-primary)">
                      <span className="font-medium">
                        {formatUsd(campaign.spendUsd)}
                      </span>
                      <span className="mt-0.5 block text-(--text-muted)">
                        {formatBdt(usdToBdt(campaign.spendUsd, usdRate))}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top tabular-nums text-(--text-primary)">
                      <span className="font-medium">{campaign.clicks}</span>
                      <span className="mt-0.5 block text-(--text-muted)">
                        {formatFixed(campaign.ctr, 2)}% CTR
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top tabular-nums text-(--text-primary)">
                      <span className="font-medium">
                        {campaign.orders} / {campaign.delivered}
                      </span>
                      <span className="mt-0.5 block text-(--text-muted)">
                        {formatFixed(returnRate, 1)}% returned
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top font-medium tabular-nums text-(--text-primary)">
                      {realCpa === null ? "—" : formatBdt(realCpa)}
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      {campaign.status === "active" ? (
                        <button
                          type="button"
                          onClick={() => setPendingPauseId(campaign.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                        >
                          <Pause className="size-3" aria-hidden="true" />
                          Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onResumeCampaign(campaign.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--primary-soft) px-2 text-xs font-medium text-(--primary) transition-colors hover:bg-(--bg-surface-hover)"
                        >
                          <Play className="size-3" aria-hidden="true" />
                          Resume
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmationDialog
        open={pendingPauseId !== null}
        title="Pause this campaign?"
        description={
          pendingCampaign
            ? `Ad spend for "${pendingCampaign.name}" will be paused in this preview. You can resume it from the same row.`
            : "This campaign will be paused in this preview."
        }
        confirmLabel="Pause campaign"
        cancelLabel="Keep active"
        variant="warning"
        icon={Pause}
        onCancel={() => setPendingPauseId(null)}
        onConfirm={handleConfirmPause}
      />
    </div>
  )
}
