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
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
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
import { getErrorMessage } from "../../lib/errors"
import { useSuperOwnershipListQuery } from "../../hooks/useOwnershipQuery"
import type {
  OwnershipStatus,
  SuperOwnershipSubmission,
} from "../../types/ownership"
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

function formatDateOnly(value: string | null): string {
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
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] =
    useState<OwnershipStatusFilter>("all")
  const [notice, setNotice] = useState<Notice | null>(null)
  const [reviewTarget, setReviewTarget] = useState<OwnershipReviewTarget | null>(
    null
  )

  const debouncedSearch = useDebouncedValue(search, 300)

  const listQuery = useSuperOwnershipListQuery({
    q: debouncedSearch.trim() || undefined,
    status: statusFilter,
  })

  const items = listQuery.data?.items ?? []
  const counts = listQuery.data?.counts ?? {
    total: 0,
    pending: 0,
    verified: 0,
    rejected: 0,
  }

  function openReview(row: SuperOwnershipSubmission) {
    setReviewTarget({
      shop: { id: row.shop.id, name: row.shop.name },
      submission: row,
    })
  }

  const columns: TableColumn<SuperOwnershipSubmission>[] = useMemo(
    () => [
      {
        name: "SHOP",
        minWidth: "200px",
        grow: 1.4,
        cell: (row) => (
          <div className="min-w-0 py-2">
            <p className="truncate text-sm font-semibold text-(--text-primary)">
              {row.shop.name}
            </p>
            <p className="mt-0.5 truncate text-xs text-(--text-muted)">
              Shop #{row.shop.id}
            </p>
            <p className="mt-0.5 truncate text-xs text-(--text-muted)">
              {row.shop.slug}
              {row.shop.mobile ? ` · ${row.shop.mobile}` : ""}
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
                DOB: {formatDateOnly(row.dateOfBirth)}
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
            label={`Actions for ${row.shop.name} ownership`}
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
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setReviewTarget({
                        shop: { id: row.shop.id, name: row.shop.name },
                        submission: row,
                      })
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--status-delivered-text) hover:bg-(--status-delivered-bg)/50"
                  >
                    <CheckCircle2 className="size-3.5" /> Approve / Reject
                  </button>
                ) : null}
              </>
            )}
          </PortalActionMenu>
        ),
      },
    ],
    []
  )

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
              {counts.pending} pending
            </span>
          </div>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Review NID documents and owner details, then approve or reject shop
            ownership.
          </p>
        </div>
        <button
          type="button"
          disabled={items.length === 0}
          onClick={() =>
            downloadCsv(
              "ownership-verifications.csv",
              ["ID", "Shop", "Shop Slug", "Shop Mobile", "Owner", "NID", "Status", "Submitted"],
              items.map((item) => [
                item.id ?? "",
                item.shop.name,
                item.shop.slug,
                item.shop.mobile ?? "",
                item.fullName ?? "",
                item.nidNumber ?? "",
                item.status,
                item.submittedAt ?? "",
              ])
            )
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="size-4" /> Export
        </button>
      </header>

      <section
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Ownership verification summary"
      >
        <DashboardMetricCard
          label="Pending Review"
          value={counts.pending}
          subText="Awaiting your decision"
          variant="warning"
          icon={<ShieldCheck className="size-4" />}
        />
        <DashboardMetricCard
          label="Verified"
          value={counts.verified}
          subText="Ownership confirmed"
          variant="success"
          icon={<CheckCircle2 className="size-4" />}
        />
        <DashboardMetricCard
          label="Rejected"
          value={counts.rejected}
          subText="Needs resubmission"
          variant="danger"
          icon={<XCircle className="size-4" />}
        />
        <DashboardMetricCard
          label="Total Submissions"
          value={counts.total}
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
            {items.length} submission{items.length === 1 ? "" : "s"}
          </span>
        </div>

        {listQuery.isLoading ? (
          <LoadingState className="py-10 text-sm text-(--text-muted)">
            Loading ownership submissions...
          </LoadingState>
        ) : null}

        {!listQuery.isLoading && listQuery.isError ? (
          <div className="p-4">
            <ErrorState
              message={getErrorMessage(listQuery.error, "Could not load ownership submissions.")}
              onRetry={() => void listQuery.refetch()}
              retryLabel="Retry"
              className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 px-4 py-3"
              messageClassName="text-sm text-(--status-cancelled-text)"
              buttonClassName="mt-2 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
            />
          </div>
        ) : null}

        {!listQuery.isLoading && !listQuery.isError ? (
          <DataTable
            columns={columns}
            data={items}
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
        ) : null}
      </section>

      <OwnershipReviewDialogs
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onNotice={(message) => setNotice({ tone: "success", message })}
      />
    </div>
  )
}
