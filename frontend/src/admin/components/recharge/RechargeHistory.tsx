import { useEffect, useMemo, useState } from "react"
import DataTable, { type TableColumn } from "react-data-table-component"
import { Check, Copy, Wallet } from "lucide-react"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { formatOrderDate, formatTaka } from "../../lib/orderStatus"
import { getErrorMessage } from "../../lib/errors"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { useShopRechargesQuery } from "../../hooks/useRechargeQuery"
import { StatusBadge } from "../common/StatusBadge"
import { LoadingState } from "../common/LoadingState"
import { ErrorState } from "../common/ErrorState"
import { EmptyState } from "../common/EmptyState"
import type {
  RechargePurpose,
  RechargeRecord,
  RechargeStatus,
  RechargeStatusFilter,
} from "../../types/recharge"

const statusConfig: Record<
  RechargeStatus,
  { label: string; variant: "warning" | "success" | "danger" }
> = {
  pending: { label: "Pending", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
}

const methodLabels: Record<string, string> = {
  bkash: "bKash",
  nagad: "Nagad",
  qr: "Bangla QR",
}

const FILTER_TABS: { value: RechargeStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
]

function TrxCell({ trxId }: { trxId: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(trxId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard unavailable — silent fail.
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <span className="font-mono text-xs tracking-wide text-(--text-primary)">
        {trxId}
      </span>
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="rounded p-0.5 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
        aria-label="Copy transaction ID"
      >
        {copied ? (
          <Check className="size-3 text-(--status-delivered-text)" />
        ) : (
          <Copy className="size-3" />
        )}
      </button>
    </div>
  )
}

type RechargeHistoryProps = {
  purpose: RechargePurpose
  title?: string
  description?: string
}

export function RechargeHistory({
  purpose,
  title = "Recharge History",
  description,
}: RechargeHistoryProps) {
  const [statusFilter, setStatusFilter] =
    useState<RechargeStatusFilter>("all")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const debouncedSearch = useDebouncedValue(search, 300)

  const listParams = useMemo(
    () => ({
      purpose,
      status: statusFilter,
      q: debouncedSearch.trim() || undefined,
      page,
      limit: pageSize,
    }),
    [purpose, statusFilter, debouncedSearch, page, pageSize]
  )

  const query = useShopRechargesQuery(listParams)
  const items = query.data?.items ?? []
  const summary = query.data?.summary
  const counts = {
    all:
      (summary?.pendingCount ?? 0) +
      (summary?.approvedCount ?? 0) +
      (summary?.rejectedCount ?? 0),
    pending: summary?.pendingCount ?? 0,
    approved: summary?.approvedCount ?? 0,
    rejected: summary?.rejectedCount ?? 0,
  }

  useEffect(() => {
    setPage(1)
  }, [purpose, statusFilter, debouncedSearch])

  const columns: TableColumn<RechargeRecord>[] = [
    {
      name: "DATE",
      minWidth: "150px",
      cell: (row) => (
        <span className="text-xs text-(--text-muted) tabular-nums">
          {formatOrderDate(row.createdAt)}
        </span>
      ),
    },
    {
      name: "USER TRXID",
      minWidth: "150px",
      cell: (row) => <TrxCell trxId={row.userTrxId} />,
    },
    {
      name: "VERIFIED TRXID",
      minWidth: "180px",
      cell: (row) => {
        if (row.status === "approved" && row.internalTrxId) {
          return <TrxCell trxId={row.internalTrxId} />
        }
        if (row.status === "pending") {
          return (
            <span className="text-xs text-(--status-pending-text)">
              Pending verification
            </span>
          )
        }
        return (
          <span className="text-xs text-(--text-muted) italic opacity-60">
            —
          </span>
        )
      },
    },
    {
      name: "METHOD",
      width: "120px",
      minWidth: "115px",
      cell: (row) => (
        <span className="whitespace-nowrap text-xs font-medium text-(--text-primary)">
          {methodLabels[row.method] ?? row.method}
        </span>
      ),
    },
    {
      name: "AMOUNT",
      width: "120px",
      right: true,
      cell: (row) => (
        <span className="text-sm font-semibold text-(--text-primary) tabular-nums">
          {formatTaka(row.amount)}
        </span>
      ),
    },
    {
      name: "STATUS",
      width: "120px",
      cell: (row) => {
        const config = statusConfig[row.status]
        return <StatusBadge variant={config.variant} label={config.label} />
      },
    },
    {
      name: "NOTE",
      minWidth: "180px",
      cell: (row) =>
        row.adminNote ? (
          <span className="text-xs text-(--text-muted)">{row.adminNote}</span>
        ) : (
          <span className="text-xs text-(--text-muted) italic opacity-60">
            —
          </span>
        ),
    },
  ]

  return (
    <section className="overflow-hidden rounded-lg border border-(--border-light) bg-(--bg-surface)">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--border-light) px-5 py-4">
        <div className="flex items-center gap-2">
          <Wallet className="size-4 text-(--primary)" />
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">
              {title}
            </h2>
            {description && (
              <p className="text-xs text-(--text-muted)">{description}</p>
            )}
          </div>
        </div>
        <span className="text-xs text-(--text-muted)">
          Total recharged:{" "}
          <strong className="font-semibold text-(--text-primary) tabular-nums">
            {formatTaka(summary?.totalApprovedAmount ?? 0)}
          </strong>
        </span>
      </div>

      {/* Filter tabs + search */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--border-light) bg-(--bg-table-header) px-4 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {FILTER_TABS.map((tab) => {
            const isActive = statusFilter === tab.value
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-(--primary) text-white"
                    : "text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                }`}
              >
                {tab.label}{" "}
                <span className="ml-1 opacity-75 tabular-nums">
                  ({counts[tab.value]})
                </span>
              </button>
            )
          })}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search TrxID or account"
          className="h-8 w-56 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs text-(--text-primary) transition-all outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20"
        />
      </div>

      {/* Table or state */}
      {query.isLoading ? (
        <LoadingState
          className="flex items-center justify-center py-12 text-sm text-(--text-muted)"
          ariaLabel="Loading recharge history"
        >
          Loading recharge history…
        </LoadingState>
      ) : query.isError && !query.data ? (
        <ErrorState
          className="space-y-3 px-4 py-12 text-center"
          messageClassName="text-sm text-(--text-muted)"
          buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-sm font-medium text-white hover:bg-(--primary-hover)"
          message={getErrorMessage(
            query.error,
            "Could not load recharge history."
          )}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        counts.all === 0 ? (
          <EmptyState
            title="No recharge records yet"
            description="Your recharge history will appear here once you submit a payment."
            className="flex flex-col items-center justify-center gap-2 py-12 text-center"
            titleClassName="text-sm font-medium text-(--text-primary)"
            descriptionClassName="text-xs text-(--text-muted)"
          />
        ) : (
          <EmptyState
            title="No records match your filters"
            description="Try changing the status filter or search query."
            className="flex flex-col items-center justify-center gap-2 py-12 text-center"
            titleClassName="text-sm font-medium text-(--text-primary)"
            descriptionClassName="text-xs text-(--text-muted)"
          />
        )
      ) : (
        <DataTable
          key={`${purpose}-${statusFilter}-${debouncedSearch}`}
          columns={columns}
          data={items}
          customStyles={adminDataTableStyles}
          pagination
          paginationServer
          paginationTotalRows={query.data?.total ?? 0}
          paginationPerPage={pageSize}
          paginationRowsPerPageOptions={[10, 20, 50]}
          onChangePage={(nextPage) => setPage(nextPage)}
          onChangeRowsPerPage={(nextPerPage, nextPage) => {
            setPageSize(nextPerPage)
            setPage(nextPage)
          }}
          noDataComponent={
            <p className="py-10 text-center text-sm text-(--text-muted)">
              No recharge records found.
            </p>
          }
        />
      )}
    </section>
  )
}
