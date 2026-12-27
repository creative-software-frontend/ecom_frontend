import { useMemo, useState } from "react"
import { Search } from "lucide-react"
import { EmptyState } from "../../../common/EmptyState"
import { StatusBadge, type StatusBadgeVariant } from "../../../common/StatusBadge"
import {
  CALL_HISTORY_ROWS,
  formatBdtAmount,
  formatDuration,
  type CallHistoryRow,
} from "./callCenterMock"

type CallHistorySectionProps = {
  showSample: boolean
}

type TypeFilter = "all" | CallHistoryRow["type"]
type StatusFilter = "all" | CallHistoryRow["status"]

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "ai_auto", label: "AI Auto" },
  { value: "human", label: "Human" },
  { value: "live_ai", label: "Live AI" },
]

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "confirmed", label: "Confirmed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no_answer", label: "No Answer" },
  { value: "forwarded", label: "Forwarded" },
  { value: "failed", label: "Failed" },
  { value: "answered", label: "Answered" },
  { value: "missed", label: "Missed" },
]

function typeLabel(type: CallHistoryRow["type"]): string {
  if (type === "ai_auto") return "AI Auto"
  if (type === "human") return "Human"
  return "Live AI"
}

function statusMeta(
  status: CallHistoryRow["status"]
): { label: string; variant: StatusBadgeVariant } {
  switch (status) {
    case "confirmed":
      return { label: "Confirmed", variant: "success" }
    case "cancelled":
      return { label: "Cancelled", variant: "danger" }
    case "no_answer":
      return { label: "No Answer", variant: "warning" }
    case "forwarded":
      return { label: "Forwarded", variant: "info" }
    case "failed":
      return { label: "Failed", variant: "danger" }
    case "answered":
      return { label: "Answered", variant: "success" }
    case "missed":
      return { label: "Missed", variant: "warning" }
    default:
      return { label: status, variant: "inactive" }
  }
}

export function CallHistorySection({ showSample }: CallHistorySectionProps) {
  const [query, setQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")

  const rows = useMemo(() => {
    const source = showSample ? CALL_HISTORY_ROWS : []
    const q = query.trim().toLowerCase()
    return source.filter((row) => {
      if (typeFilter !== "all" && row.type !== typeFilter) return false
      if (statusFilter !== "all" && row.status !== statusFilter) return false
      if (!q) return true
      return (
        row.orderNumber.toLowerCase().includes(q) ||
        row.customerName.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q)
      )
    })
  }, [query, showSample, statusFilter, typeFilter])

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">Call History</h2>
            <p className="mt-1 text-xs text-(--text-muted)">
              Review recent AI, human, and live AI call outcomes. This table is mock preview data.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:w-[720px]">
            <label className="relative block">
              <span className="sr-only">Search call history</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-(--text-muted)" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search order, customer, phone"
                className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-9 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
              />
            </label>
            <label className="block">
              <span className="sr-only">Filter by type</span>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
              >
                {TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="sr-only">Filter by status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-(--border-light) bg-(--bg-surface)">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-(--border-light) bg-(--bg-table-header)">
              <th className="px-4 py-3 text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Order #</th>
              <th className="px-4 py-3 text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Customer / Phone</th>
              <th className="px-4 py-3 text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Type</th>
              <th className="px-4 py-3 text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Direction</th>
              <th className="px-4 py-3 text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Duration</th>
              <th className="px-4 py-3 text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Status</th>
              <th className="px-4 py-3 text-right text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Cost (৳)</th>
              <th className="px-4 py-3 text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Time</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10">
                  <EmptyState
                    title={showSample ? "No calls match your filters" : "No call history to preview"}
                    description={
                      showSample
                        ? "Try clearing the search or selecting a different type/status filter."
                        : "Switch to sample data to preview how call history will appear."
                    }
                    className="flex flex-col items-center justify-center text-center"
                    titleClassName="text-sm font-medium text-(--text-primary)"
                    descriptionClassName="mt-1 max-w-md text-xs text-(--text-muted)"
                  />
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const badge = statusMeta(row.status)
                return (
                  <tr key={row.id} className="border-b border-(--border-light) last:border-b-0">
                    <td className="px-4 py-3 font-medium text-(--text-primary)">{row.orderNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-(--text-primary)">{row.customerName}</p>
                      <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">{row.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-(--text-primary)">{typeLabel(row.type)}</td>
                    <td className="px-4 py-3 text-(--text-muted)">
                      {row.direction === "outgoing" ? "Outgoing" : "Incoming"}
                    </td>
                    <td className="px-4 py-3 text-(--text-muted) tabular-nums">{formatDuration(row.durationSec)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={badge.variant} label={badge.label} />
                    </td>
                    <td className="px-4 py-3 text-right text-(--text-primary) tabular-nums">{formatBdtAmount(row.costBdt)}</td>
                    <td className="px-4 py-3 text-(--text-muted)">{row.createdAt}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
