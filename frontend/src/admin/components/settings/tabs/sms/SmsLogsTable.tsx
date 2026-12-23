import { useState } from "react"
import DataTable, { type TableColumn } from "react-data-table-component"
import { Download } from "lucide-react"
import { adminDataTableStyles } from "@/admin/lib/dataTableStyles"
import { formatTimestamp } from "@/admin/lib/formatTime"
import { EmptyState } from "../../../common/EmptyState"
import { ErrorState } from "../../../common/ErrorState"
import { LoadingState } from "../../../common/LoadingState"
import { StatusBadge } from "../../../common/StatusBadge"
import { useSmsLogsQuery } from "../../../../hooks/useSmsGatewayQuery"
import type {
  SmsLog,
  SmsLogsFilter,
  SmsLogsQueryParams,
} from "../../../../api/smsGatewayApi"

const PAGE_SIZE = 10

const STATUS_FILTERS: { value: SmsLogsFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "sent", label: "Sent" },
  { value: "failed", label: "Failed" },
]

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function formatCost(value: unknown): string {
  const amount = Number(value ?? 0)
  return (Number.isFinite(amount) ? amount : 0).toFixed(2)
}

function downloadLogsCsv(items: SmsLog[]) {
  const headers = [
    "Title",
    "Event",
    "Order",
    "Mobile",
    "Message",
    "Mode",
    "Parts",
    "Cost",
    "Status",
    "Error",
    "Created At",
  ]
  const rows = items.map((item) => [
    item.title,
    item.event,
    item.orderId == null ? "" : item.orderId,
    item.mobile,
    item.message,
    item.providerMode ?? "own_gateway",
    item.smsParts ?? 1,
    formatCost(item.cost),
    item.status,
    item.errorMessage ?? "",
    item.createdAt,
  ])
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `sms-logs-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function modeLabel(mode: SmsLog["providerMode"] | null | undefined): string {
  return mode === "platform_sms" ? "Platform" : "Own"
}

export function SmsLogsTable() {
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<SmsLogsFilter>("all")

  const params: SmsLogsQueryParams = {
    page,
    limit: PAGE_SIZE,
    status: filter,
  }
  const logsQuery = useSmsLogsQuery(params)
  const items = logsQuery.data?.items ?? []
  const total = logsQuery.data?.total ?? 0

  const columns: TableColumn<SmsLog>[] = [
    {
      name: "TITLE / EVENT",
      minWidth: "240px",
      cell: (row) => (
        <div className="py-2">
          <p className="text-sm font-medium text-(--text-primary)">
            {row.title}
          </p>
          <p className="mt-0.5 text-xs text-(--text-muted)">
            {row.event}
            {row.orderId != null ? ` · Order #${row.orderId}` : ""}
          </p>
        </div>
      ),
    },
    {
      name: "RECIPIENT",
      minWidth: "140px",
      cell: (row) => (
        <span className="font-mono text-xs text-(--text-primary)">
          {row.mobile}
        </span>
      ),
    },
    {
      name: "MESSAGE",
      minWidth: "260px",
      cell: (row) => (
        <div className="py-2">
          <p className="line-clamp-2 max-w-md text-xs text-(--text-primary)">
            {row.message}
          </p>
          {row.errorMessage && (
            <p className="mt-1 line-clamp-2 max-w-md text-xs text-(--status-cancelled-text)">
              {row.errorMessage}
            </p>
          )}
        </div>
      ),
    },
    {
      name: "MODE / COST",
      minWidth: "140px",
      cell: (row) => (
        <div className="text-xs text-(--text-primary)">
          <p className="font-medium">{modeLabel(row.providerMode ?? "own_gateway")}</p>
          <p className="mt-0.5 text-(--text-muted) tabular-nums">
            {row.smsParts ?? 1}p · ৳{formatCost(row.cost)}
          </p>
        </div>
      ),
    },
    {
      name: "STATUS",
      cell: (row) => (
        <StatusBadge
          variant={row.status === "sent" ? "success" : "danger"}
          label={row.status === "sent" ? "Sent" : "Failed"}
        />
      ),
    },
    {
      name: "DISPATCH TIME",
      minWidth: "120px",
      cell: (row) => (
        <span className="text-xs text-(--text-muted)">
          {formatTimestamp(row.createdAt)}
        </span>
      ),
    },
  ]

  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--border-light) p-4">
        <div>
          <h2 className="text-sm font-semibold text-(--text-primary)">
            SMS Delivery Logs
          </h2>
          <p className="text-xs text-(--text-muted)">
            Every order-status and gateway test attempt, newest first.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value as SmsLogsFilter)
              setPage(1)
            }}
            className="h-8 rounded-md border border-(--border-light) bg-(--bg-app) px-2 text-xs text-(--text-primary) outline-none"
            aria-label="Filter SMS logs by status"
          >
            {STATUS_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => downloadLogsCsv(items)}
            disabled={items.length === 0}
            className="flex items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-app) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-3.5" /> Export
          </button>
        </div>
      </div>

      {logsQuery.isLoading ? (
        <LoadingState className="px-4 py-10 text-center text-sm text-(--text-muted)">
          Loading SMS logs…
        </LoadingState>
      ) : logsQuery.isError ? (
        <ErrorState
          message="Failed to load SMS logs."
          onRetry={() => void logsQuery.refetch()}
          className="px-4 py-10 text-center text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No SMS logs yet"
          description="Order-status messages and gateway test messages will appear here once sent."
          className="px-4 py-10 text-center text-sm text-(--text-muted)"
        />
      ) : (
        <DataTable
          className="admin-data-table"
          ariaLabel="SMS delivery logs"
          keyField="id"
          columns={columns}
          data={items}
          customStyles={adminDataTableStyles}
          responsive
          pagination
          paginationServer
          paginationTotalRows={total}
          paginationDefaultPage={page}
          paginationPerPage={PAGE_SIZE}
          paginationRowsPerPageOptions={[PAGE_SIZE]}
          onChangePage={setPage}
          noDataComponent={
            <div className="px-4 py-10 text-center text-sm text-(--text-muted)">
              No SMS logs found.
            </div>
          }
        />
      )}
    </div>
  )
}
