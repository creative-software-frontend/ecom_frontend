import { Activity, Eye, HeartPulse } from "lucide-react"
import { EmptyState } from "../../../../components/common/EmptyState"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import { formatAiBdt } from "../../../../types/aiStudio"
import {
  AD_DOCTOR_SAMPLE_ROWS,
  AD_DOCTOR_SAMPLE_SUMMARY,
  type AdDoctorSampleRow,
} from "./aiStudioMock"

const VERDICTS: Record<
  AdDoctorSampleRow["status"],
  { label: string; variant: StatusBadgeVariant }
> = {
  scale: { label: "Scale", variant: "success" },
  watch: { label: "Watch", variant: "warning" },
  pause: { label: "Pause", variant: "danger" },
}

type AdDoctorTabProps = {
  connected: boolean
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  showSample: boolean
  onShowSampleChange: (value: boolean) => void
}

type SummaryCardProps = {
  label: string
  value: string
  icon: typeof Activity
}

function SummaryCard({ label, value, icon: Icon }: SummaryCardProps) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs text-(--text-muted)">{label}</span>
        <Icon className="h-4 w-4 text-(--primary)" aria-hidden="true" />
      </div>
      <p className="mt-3 text-lg font-semibold tabular-nums text-(--text-primary)">{value}</p>
    </div>
  )
}

export function AdDoctorTab({
  connected,
  isLoading,
  errorMessage,
  onRetry,
  showSample,
  onShowSampleChange,
}: AdDoctorTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-(--text-primary)">Ad Doctor</h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Judge your Meta Ads by real delivered orders — not just clicks.
          </p>
        </div>
        <button
          type="button"
          aria-pressed={showSample}
          onClick={() => onShowSampleChange(!showSample)}
          className="inline-flex h-9 items-center gap-2 self-start rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
        >
          <Eye className="h-4 w-4" aria-hidden="true" />
          {showSample ? "Show empty state" : "Preview sample data"}
        </button>
      </div>

      {showSample ? (
        <>
          <div
            role="status"
            className="rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-4 py-3 text-sm text-(--status-pending-text)"
          >
            Sample data preview — connect Meta Ads to evaluate your real campaigns.
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <SummaryCard
              label="Ad Spend"
              value={formatAiBdt(AD_DOCTOR_SAMPLE_SUMMARY.adSpendBdt)}
              icon={Activity}
            />
            <SummaryCard
              label="Delivered Orders"
              value={String(AD_DOCTOR_SAMPLE_SUMMARY.deliveredOrders)}
              icon={HeartPulse}
            />
            <SummaryCard
              label="Avg Real CPA"
              value={formatAiBdt(AD_DOCTOR_SAMPLE_SUMMARY.avgRealCpaBdt)}
              icon={Activity}
            />
            <SummaryCard
              label="Scale Candidates"
              value={String(AD_DOCTOR_SAMPLE_SUMMARY.scaleCandidates)}
              icon={HeartPulse}
            />
          </div>

          <div className="overflow-x-auto rounded-md border border-(--border-light) bg-(--bg-surface)">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-(--border-light) text-(--text-muted)">
                  <th scope="col" className="px-3 py-3 font-medium">
                    Campaign / Creative
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Verdict
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 text-right font-medium">
                    Spend
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 text-right font-medium">
                    Clicks
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 text-right font-medium">
                    Orders
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 text-right font-medium">
                    Delivered
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 text-right font-medium">
                    Real CPA
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Recommendation
                  </th>
                </tr>
              </thead>
              <tbody>
                {AD_DOCTOR_SAMPLE_ROWS.map((row) => {
                  const verdict = VERDICTS[row.status]
                  return (
                    <tr key={row.id} className="border-b border-(--border-light) last:border-b-0">
                      <td className="px-3 py-3 align-top">
                        <p className="font-medium text-(--text-primary)">{row.campaignName}</p>
                        <p className="mt-1 text-(--text-muted)">{row.creativeTitle}</p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <StatusBadge variant={verdict.variant} label={verdict.label} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-(--text-primary)">
                        {formatAiBdt(row.spendBdt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-(--text-primary)">
                        {row.clicks}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-(--text-primary)">
                        {row.orders}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-(--text-primary)">
                        {row.delivered}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-(--text-primary)">
                        {formatAiBdt(row.realCpaBdt)}
                      </td>
                      <td className="max-w-[280px] px-3 py-3 align-top text-(--text-muted)">
                        {row.reason}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : isLoading ? (
        <LoadingState className="rounded-md border border-(--border-light) bg-(--bg-surface) px-6 py-10 text-center text-sm text-(--text-muted)">
          Loading Ad Doctor status...
        </LoadingState>
      ) : errorMessage ? (
        <ErrorState
          message={errorMessage}
          onRetry={onRetry}
          role="alert"
          className="rounded-md border border-(--border-light) bg-(--bg-surface) px-6 py-10 text-center"
          messageClassName="text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-4 inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
        />
      ) : (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-6 py-10">
          <EmptyState
            title="No ad data yet"
            description={
              connected
                ? "Ad Doctor is connected, but no campaign diagnosis is available yet."
                : "No ad data yet. Connect Meta Ads and let it sync — then your ads appear here, judged by real orders."
            }
            titleClassName="text-sm font-medium text-(--text-primary)"
            descriptionClassName="mx-auto mt-1 max-w-md text-xs text-(--text-muted)"
            className="text-center"
            wrapper={false}
            action={
              <button
                type="button"
                onClick={() => onShowSampleChange(true)}
                className="mt-4 inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
              >
                Preview sample data
              </button>
            }
          />
        </div>
      )}
    </div>
  )
}
