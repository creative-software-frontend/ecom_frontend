import { useMemo, useState, type FormEvent } from "react"
import DataTable, { type TableColumn } from "react-data-table-component"
import {
  CheckCircle2,
  Eye,
  MoreVertical,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog"
import { DashboardMetricCard } from "../../components/dashboard/DashboardMetricCard"
import { DialogShell } from "../../components/common/DialogShell"
import { EmptyState } from "../../components/common/EmptyState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { PortalActionMenu } from "../../components/common/PortalActionMenu"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../../components/common/StatusBadge"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { getInitials } from "../../lib/initials"
import { formatOrderDate } from "../../lib/orderStatus"
import {
  useOwnershipPreviewStore,
  type OwnershipStatus,
  type OwnershipSubmission,
} from "../../lib/ownershipPreviewStore"

type OwnershipStatusFilter = "all" | "pending" | "verified" | "rejected"

type Notice = { tone: "success" | "error"; message: string }

type ZoomTarget = { url: string; label: string }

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

const FLAT_DIALOG_PANEL =
  "flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"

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

function DetailItem({
  label,
  value,
  mono = false,
  full = false,
}: {
  label: string
  value: string
  mono?: boolean
  full?: boolean
}) {
  return (
    <div className={full ? "sm:col-span-2" : undefined}>
      <dt className="text-xs font-semibold text-(--text-muted)">{label}</dt>
      <dd
        className={`mt-0.5 text-sm wrap-break-word text-(--text-primary) ${
          mono ? "font-mono tabular-nums" : ""
        }`}
      >
        {value || "—"}
      </dd>
    </div>
  )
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

function ReviewImageCard({
  label,
  imageUrl,
  onZoom,
}: {
  label: string
  imageUrl: string | null
  onZoom: (target: ZoomTarget) => void
}) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-2">
      <p className="mb-2 text-xs font-semibold text-(--text-primary)">
        {label}
      </p>
      {imageUrl ? (
        <button
          type="button"
          onClick={() => onZoom({ url: imageUrl, label })}
          className="block h-24 w-full overflow-hidden rounded border border-(--border-light)"
          aria-label={`Zoom ${label}`}
        >
          <img
            src={imageUrl}
            alt={label}
            className="size-full object-cover"
          />
        </button>
      ) : (
        <div className="flex h-24 items-center justify-center rounded border border-dashed border-(--border-light) bg-(--bg-surface) text-xs text-(--text-muted)">
          Not provided
        </div>
      )}
    </div>
  )
}

export default function OwnershipPage() {
  const { submissions, approveRequest, rejectRequest } =
    useOwnershipPreviewStore()

  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] =
    useState<OwnershipStatusFilter>("all")
  const [notice, setNotice] = useState<Notice | null>(null)
  const [reviewId, setReviewId] = useState<number | null>(null)
  const [approveId, setApproveId] = useState<number | null>(null)
  const [rejectId, setRejectId] = useState<number | null>(null)
  const [rejectNote, setRejectNote] = useState("")
  const [rejectError, setRejectError] = useState<string | null>(null)
  const [zoomImage, setZoomImage] = useState<ZoomTarget | null>(null)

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

  const reviewTarget =
    reviewId === null
      ? null
      : (queue.find((item) => item.id === reviewId) ?? null)
  const approveTarget =
    approveId === null
      ? null
      : (queue.find((item) => item.id === approveId) ?? null)
  const rejectTarget =
    rejectId === null
      ? null
      : (queue.find((item) => item.id === rejectId) ?? null)

  function openReview(row: OwnershipSubmission) {
    setReviewId(row.id)
  }

  function handleApprove() {
    if (!approveTarget) return
    approveRequest(approveTarget.id)
    setApproveId(null)
    setReviewId(null)
    setNotice({
      tone: "success",
      message: `Ownership verified for ${approveTarget.shopName}.`,
    })
  }

  function handleRejectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rejectTarget) return

    const reason = rejectNote.trim()
    if (!reason) {
      setRejectError("Rejection reason is required.")
      return
    }

    rejectRequest(rejectTarget.id, reason)
    setRejectId(null)
    setReviewId(null)
    setRejectNote("")
    setRejectError(null)
    setNotice({
      tone: "success",
      message: `Ownership rejected for ${rejectTarget.shopName}.`,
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
            label="Front"
            available={Boolean(row.nidFrontUrl)}
            onClick={() => openReview(row)}
          />
          <DocumentPill
            label="Back"
            available={Boolean(row.nidBackUrl)}
            onClick={() => openReview(row)}
          />
          <DocumentPill
            label="Photo"
            available={Boolean(row.profilePhotoUrl)}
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
                      setApproveId(row.id)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--status-delivered-text) hover:bg-(--status-delivered-bg)/50"
                  >
                    <CheckCircle2 className="size-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setRejectNote("")
                      setRejectError(null)
                      setRejectId(row.id)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/50"
                  >
                    <XCircle className="size-3.5" /> Reject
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
          dismissClassName="rounded p-1 text-xs font-medium transition-colors hover:bg-black/5"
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

      {/* Nested dialogs replace the review modal so only one aria-modal is
          ever mounted; dismissing them restores the review view. */}
      {reviewTarget && !approveTarget && !rejectTarget && !zoomImage ? (
        <DialogShell
          title="Ownership Verification"
          titleId="ownership-review-title"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              {reviewTarget.shopName} · Shop #{reviewTarget.shopId}
            </p>
          }
          icon={<ShieldCheck className="size-4" />}
          panelClassName={FLAT_DIALOG_PANEL}
          onClose={() => setReviewId(null)}
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                variant={STATUS_META[reviewTarget.status].variant}
                label={STATUS_META[reviewTarget.status].label}
              />
              <span className="text-xs text-(--text-muted) tabular-nums">
                Submitted:{" "}
                {reviewTarget.submittedAt
                  ? formatOrderDate(reviewTarget.submittedAt)
                  : "—"}
              </span>
              {reviewTarget.reviewedAt ? (
                <span className="text-xs text-(--text-muted) tabular-nums">
                  Reviewed: {formatOrderDate(reviewTarget.reviewedAt)}
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <ReviewImageCard
                label="Owner Photo"
                imageUrl={reviewTarget.profilePhotoUrl}
                onZoom={setZoomImage}
              />
              <ReviewImageCard
                label="NID Front"
                imageUrl={reviewTarget.nidFrontUrl}
                onZoom={setZoomImage}
              />
              <ReviewImageCard
                label="NID Back"
                imageUrl={reviewTarget.nidBackUrl}
                onZoom={setZoomImage}
              />
            </div>

            <section aria-label="Submitted owner details">
              <h3 className="text-sm font-semibold text-(--text-primary)">
                Owner Details
              </h3>
              <dl className="mt-2 grid gap-3 sm:grid-cols-2">
                <DetailItem label="Full Name" value={reviewTarget.fullName} />
                <DetailItem
                  label="NID Number"
                  value={reviewTarget.nidNumber}
                  mono
                />
                <DetailItem
                  label="Date of Birth"
                  value={formatDateOnly(reviewTarget.dateOfBirth)}
                />
                <DetailItem
                  label="Father's / Husband's Name"
                  value={reviewTarget.fatherOrHusbandName}
                />
                <DetailItem
                  label="Mother's Name"
                  value={reviewTarget.motherName}
                />
                <DetailItem
                  label="Present / NID Address"
                  value={reviewTarget.address}
                  full
                />
              </dl>
            </section>

            {reviewTarget.adminNote ? (
              <div
                className={`rounded-md border px-3 py-2 ${
                  reviewTarget.status === "rejected"
                    ? "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 text-(--status-cancelled-text)"
                    : reviewTarget.status === "verified"
                      ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 text-(--status-delivered-text)"
                      : "border-(--status-pending-bg) bg-(--status-pending-bg)/50 text-(--status-pending-text)"
                }`}
              >
                <p className="text-xs font-semibold">ADMIN NOTE</p>
                <p className="mt-1 text-xs leading-relaxed">
                  {reviewTarget.adminNote}
                </p>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
            <p className="text-xs text-(--text-muted)">
              {reviewTarget.status === "pending"
                ? "Approving locks the shop ownership. Rejecting requires a reason."
                : `This request is already ${STATUS_META[reviewTarget.status].label.toLowerCase()}.`}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReviewId(null)}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                Close
              </button>
              {reviewTarget.status === "pending" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRejectNote("")
                      setRejectError(null)
                      setRejectId(reviewTarget.id)
                    }}
                    className="inline-flex h-8 items-center rounded-md bg-(--status-cancelled-text) px-3 text-xs font-medium text-white transition-opacity hover:opacity-90"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => setApproveId(reviewTarget.id)}
                    className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover)"
                  >
                    Approve Ownership
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </DialogShell>
      ) : null}

      <ConfirmationDialog
        open={approveTarget !== null}
        title="Approve ownership?"
        description={
          <>
            Approve ownership verification for{" "}
            <strong>{approveTarget?.shopName ?? "this shop"}</strong>? The shop
            will be marked as verified and the owner details will be locked.
          </>
        }
        confirmLabel="Approve Ownership"
        variant="success"
        icon={CheckCircle2}
        onCancel={() => setApproveId(null)}
        onConfirm={handleApprove}
      />

      {rejectTarget ? (
        <DialogShell
          title="Reject ownership verification"
          titleId="ownership-reject-title"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              {rejectTarget.shopName} · {rejectTarget.fullName}
            </p>
          }
          icon={<XCircle className="size-4" />}
          onClose={() => {
            setRejectId(null)
            setRejectError(null)
          }}
        >
          <form onSubmit={handleRejectSubmit} noValidate>
            <div className="space-y-3 px-5 py-4">
              <p className="text-xs leading-relaxed text-(--text-muted)">
                Rejecting unlocks the shop form so the owner can update the
                documents and resubmit. The reason below is shown to the shop
                owner.
              </p>
              <div>
                <label
                  htmlFor="ownership-reject-note"
                  className="mb-1 block text-xs font-semibold text-(--text-primary)"
                >
                  Rejection reason *
                </label>
                <textarea
                  id="ownership-reject-note"
                  rows={3}
                  maxLength={500}
                  value={rejectNote}
                  onChange={(event) => {
                    setRejectNote(event.target.value)
                    if (rejectError) setRejectError(null)
                  }}
                  aria-invalid={Boolean(rejectError)}
                  aria-describedby={
                    rejectError ? "ownership-reject-note-error" : undefined
                  }
                  placeholder="e.g. NID back side is blurred and unreadable."
                  className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20"
                />
                {rejectError ? (
                  <p
                    id="ownership-reject-note-error"
                    className="mt-1 text-xs font-medium text-(--status-cancelled-text)"
                  >
                    {rejectError}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
              <button
                type="button"
                onClick={() => {
                  setRejectId(null)
                  setRejectError(null)
                }}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!rejectNote.trim()}
                className="inline-flex h-8 items-center rounded-md bg-(--status-cancelled-text) px-3 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Reject Ownership
              </button>
            </div>
          </form>
        </DialogShell>
      ) : null}

      {zoomImage ? (
        <DialogShell
          title={zoomImage.label}
          titleId="ownership-zoom-title"
          icon={<Eye className="size-4" />}
          panelClassName="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"
          onClose={() => setZoomImage(null)}
        >
          <div className="overflow-y-auto bg-(--bg-app) p-4">
            <img
              src={zoomImage.url}
              alt={zoomImage.label}
              className="mx-auto max-h-[70vh] w-auto rounded-md border border-(--border-light) object-contain"
            />
          </div>
          <div className="flex justify-end border-t border-(--border-light) bg-(--bg-surface) px-5 py-3">
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              Close
            </button>
          </div>
        </DialogShell>
      ) : null}
    </div>
  )
}
