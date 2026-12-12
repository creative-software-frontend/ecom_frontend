import { useMemo, useState } from "react"
import DataTable, { type TableColumn } from "react-data-table-component"
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  MoreVertical,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import { Link } from "react-router"
import { DashboardMetricCard } from "../../components/dashboard/DashboardMetricCard"
import { EmptyState } from "../../components/common/EmptyState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { PortalActionMenu } from "../../components/common/PortalActionMenu"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../../components/common/StatusBadge"
import {
  OwnershipReviewDialogs,
  type OwnershipReviewTarget,
} from "../../components/super-admin/OwnershipReviewDialogs"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { getInitials } from "../../lib/initials"
import { formatOrderDate } from "../../lib/orderStatus"
import {
  useOwnershipPreviewStore,
  type OwnershipStatus,
  type OwnershipSubmission,
} from "../../lib/ownershipPreviewStore"
import { downloadCsv } from "../../lib/csvExport"

type OwnershipStatusFilter = "all" | "pending" | "verified" | "rejected"
type Notice = { tone: "success" | "error"; message: string }

const STATUS_META: Record<
  OwnershipStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  unverified: { label: "Unverified", variant: "info" },
  pending: { label: "Pending", variant: "warning" },
  verified: { label: "Verified", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
}

const STATUS_OPTIONS: { value: OwnershipStatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
]

function formatDateOnly(value: string): string {
  if (!value) return "—"
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)
}

function DocumentPill({
  label,
  available,
  onClick,
}: {
  label: string
  available: boolean
  onClick: () => void
}) {
  if (!available) {
    return (
      <span className="inline-flex h-6 items-center rounded border border-dashed border-(--border-light) px-2 text-xs text-(--text-muted)">
        {label}
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-6 items-center rounded border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--primary) transition-colors hover:bg-(--primary-soft)"
    >
      {label}
    </button>
  )
}

export default function OwnershipPage() {
  const { submissions } = useOwnershipPreviewStore()

  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] =
    useState<OwnershipStatusFilter>("all")
  const [notice, setNotice] = useState<Notice | null>(null)
  const [reviewTarget, setReviewTarget] = useState<OwnershipReviewTarget | null>(
    null
  )

  const debouncedSearch = useDebouncedValue(search, 300)

  const queue = useMemo(
    () =>
      submissions
        .filter((item) => item.status !== "unverified")
        .slice()
        .sort(
          (a, b) =>
            new Date(b.submittedAt ?? 0).getTime() -
            new Date(a.submittedAt ?? 0).getTime()
        ),
    [submissions]
  )

  const metrics = useMemo(
    () => ({
      pending: queue.filter((item) => item.status === "pending").length,
      verified: queue.filter((item) => item.status === "verified").length,
      rejected: queue.filter((item) => item.status === "rejected").length,
      total: queue.length,
    }),
    [queue]
  )

  const filtered = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase()
    return queue.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false
      if (!query) return true
      return `${item.shopName} ${item.fullName} ${item.nidNumber}`
        .toLowerCase()
        .includes(query)
    })
  }, [queue, statusFilter, debouncedSearch])

  function openReview(row: OwnershipSubmission) {
    setReviewTarget({
      shop: { id: row.shopId, name: row.shopName },
      submission: row,
    })
  }

  const columns: TableColumn<OwnershipSubmission>[] = [
    {
      name: "SHOP",
      minWidth: "200px",
      grow: 1.4,
      cell: (row) => (
        <div className="min-w-0 py-2">
          <p className="truncate text-sm font-semibold text-(--text-primary)">
            {row.shopName}
          </p>
          <p className="mt-0.5 truncate text-xs text-(--text-muted)">
            Shop #{row.shopId}
          </p>
          <p className="mt-0.5 truncate text-xs text-(--text-muted)">
            {row.shopEmail}
          </p>
        </div>
      ),
    },
    {
      name: "OWNER",
      minWidth: "190px",
      cell: (row) => (
        <div className="flex items-center gap-2 py-2">
          {row.profilePhotoUrl ? (
            <img
              src={row.profilePhotoUrl}
              alt=""
              className="size-8 shrink-0 rounded-full border border-(--border-light) object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--primary-soft) text-xs font-semibold text-(--primary)"
            >
              {getInitials(row.fullName || "Shop Owner")}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-(--text-primary)">
              {row.fullName || "—"}
            </p>
            <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">
              DOB: {row.dateOfBirth ? formatDateOnly(row.dateOfBirth) : "—"}
            </p>
          </div>
        </div>
      ),
    },
    {
      name: "NID NUMBER",
      minWidth: "150px",
      cell: (row) => (
        <span className="font-mono text-xs text-(--text-primary) tabular-nums">
          {row.nidNumber || "—"}
        </span>
      ),
    },
    {
      name: "DOCUMENTS",
      minWidth: "190px",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1 py-1">
          <DocumentPill
            label={
              row.nidFrontUrl || row.nidBackUrl || row.profilePhotoUrl
                ? "View documents"
                : "No documents"
            }
            available={Boolean(
              row.nidFrontUrl || row.nidBackUrl || row.profilePhotoUrl
            )}
            onClick={() => openReview(row)}
          />
        </div>
      ),
    },
    {
      name: "STATUS",
      width: "115px",
      cell: (row) => {
        const meta = STATUS_META[row.status]
        return <StatusBadge variant={meta.variant} label={meta.label} />
      },
    },
    {
      name: "SUBMITTED",
      minWidth: "150px",
      cell: (row) => (
        <span className="text-xs text-(--text-muted) tabular-nums">
          {row.submittedAt ? formatOrderDate(row.submittedAt) : "—"}
        </span>
      ),
    },
    {
      name: "ACTIONS",
      width: "92px",
      right: true,
      cell: (row) => (
        <PortalActionMenu
          label={`Actions for ${row.shopName} ownership`}
          trigger={<MoreVertical className="size-4" />}
          triggerClassName="rounded p-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
          menuClassName="w-48"
        >
          {(closeMenu) => (
            <>
              <button
                type="button"
                onClick={() => {
                  closeMenu()
                  openReview(row)
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) hover:bg-(--bg-surface-hover)"
              >
                <Eye className="size-3.5" /> Review Details
              </button>
              {row.status === "pending" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setReviewTarget({
                        shop: { id: row.shopId, name: row.shopName },
                        submission: row,
                      })
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--status-delivered-text) hover:bg-(--status-delivered-bg)/50"
                  >
                    <CheckCircle2 className="size-3.5" /> Approve / Reject
                  </button>
                </>
              ) : null}
            </>
          )}
        </PortalActionMenu>
      ),
    },
  ]

  return (
    <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
      <Link
        to="/admin/shops/all"
        className="inline-flex items-center gap-2 text-sm font-medium text-(--text-muted) transition-colors hover:text-(--primary)"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to All Shops
      </Link>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">
              Ownership Verifications
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-(--status-pending-bg) px-2 py-0.5 text-xs font-semibold text-(--status-pending-text) tabular-nums">
              {metrics.pending} pending
            </span>
          </div>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Review NID documents and owner details, then approve or reject shop
            ownership.
          </p>
        </div>
        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() =>
            downloadCsv(
              "ownership-verifications.csv",
              ["ID", "Shop", "Shop Email", "Owner", "NID", "Status", "Created"],
              filtered.map((item) => [
                item.id,
                item.shopName,
                item.shopEmail,
                item.fullName,
                item.nidNumber,
                item.status,
                item.submittedAt ?? "",
              ])
            )
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="size-4" /> Export CSV
        </button>
      </header>

      <section
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Ownership verification summary"
      >
        <DashboardMetricCard
          label="Pending Review"
          value={metrics.pending}
          subText="Awaiting your decision"
          variant="warning"
          icon={<ShieldCheck className="size-4" />}
        />
        <DashboardMetricCard
          label="Verified"
          value={metrics.verified}
          subText="Ownership confirmed"
          variant="success"
          icon={<CheckCircle2 className="size-4" />}
        />
        <DashboardMetricCard
          label="Rejected"
          value={metrics.rejected}
          subText="Needs resubmission"
          variant="danger"
          icon={<XCircle className="size-4" />}
        />
        <DashboardMetricCard
          label="Total Submissions"
          value={metrics.total}
          subText="All review requests"
          icon={<Eye className="size-4" />}
        />
      </section>

      {notice ? (
        <InlineNotice
          message={notice.message}
          variant={notice.tone}
          ariaLive={notice.tone === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => setNotice(null)}
          className={
            notice.tone === "error"
              ? "flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-2.5 text-sm text-(--status-cancelled-text)"
              : "flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-4 py-2.5 text-sm text-(--status-delivered-text)"
          }
          dismissClassName="rounded p-1 text-xs font-medium transition-colors hover:bg-(--bg-surface-hover)"
        />
      ) : null}

      <section className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex flex-col gap-2 border-b border-(--border-light) p-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-80">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-(--text-muted)" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search shop, owner name, NID number..."
              aria-label="Search ownership submissions"
              className="h-8 w-full rounded-md border border-(--border-light) bg-(--bg-app) pr-3 pl-8 text-xs text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as OwnershipStatusFilter)
            }
            aria-label="Filter by verification status"
            className="h-8 rounded-md border border-(--border-light) bg-(--bg-app) px-2 text-xs text-(--text-primary) outline-none focus:border-(--primary)"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-(--text-muted) sm:ml-auto">
            {filtered.length} submission{filtered.length === 1 ? "" : "s"}
          </span>
        </div>

        <DataTable
          columns={columns}
          data={filtered}
          customStyles={adminDataTableStyles}
          pagination
          paginationPerPage={10}
          paginationRowsPerPageOptions={[10, 20, 50]}
          noDataComponent={
            <EmptyState
              title="No ownership submissions found"
              description="Try a different status filter or search query."
              className="flex flex-col items-center justify-center gap-1 py-12 text-center"
              titleClassName="text-sm font-semibold text-(--text-primary)"
              descriptionClassName="text-xs text-(--text-muted)"
            />
          }
        />
      </section>

      <OwnershipReviewDialogs
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onNotice={(message) => setNotice({ tone: "success", message })}
      />
    </div>
  )
}
