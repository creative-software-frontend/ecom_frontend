import { useState, type FormEvent } from "react"
import { CheckCircle2, ShieldCheck, XCircle } from "lucide-react"
import { ConfirmationDialog } from "../common/ConfirmationDialog"
import { DialogShell } from "../common/DialogShell"
import { StatusBadge } from "../common/StatusBadge"
import { formatOrderDate } from "../../lib/orderStatus"
import {
  useOwnershipPreviewStore,
  type OwnershipStatus,
  type OwnershipSubmission,
} from "../../lib/ownershipPreviewStore"
import type { SuperAdminShopListItem } from "../../types/superAdmin"

type ZoomTarget = { url: string; label: string }

const STATUS_META: Record<
  OwnershipStatus,
  { label: string; variant: "info" | "warning" | "success" | "danger" }
> = {
  unverified: { label: "Unverified", variant: "info" },
  pending: { label: "Pending", variant: "warning" },
  verified: { label: "Verified", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
}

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
          <img src={imageUrl} alt={label} className="size-full object-cover" />
        </button>
      ) : (
        <div className="flex h-24 items-center justify-center rounded border border-dashed border-(--border-light) bg-(--bg-surface) text-xs text-(--text-muted)">
          Not provided
        </div>
      )}
    </div>
  )
}

export type OwnershipReviewTarget = {
  shop: Pick<SuperAdminShopListItem, "id" | "name">
  submission: OwnershipSubmission | null
}

type OwnershipReviewDialogsProps = {
  target: OwnershipReviewTarget | null
  onClose: () => void
  onNotice: (message: string) => void
}

export function OwnershipReviewDialogs({
  target,
  onClose,
  onNotice,
}: OwnershipReviewDialogsProps) {
  const { approveRequest, rejectRequest } = useOwnershipPreviewStore()
  const [approveOpen, setApproveOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectNote, setRejectNote] = useState("")
  const [rejectError, setRejectError] = useState<string | null>(null)
  const [zoomImage, setZoomImage] = useState<ZoomTarget | null>(null)

  const submission = target?.submission ?? null
  const shopName = target?.shop.name ?? ""
  const shopId = target?.shop.id ?? 0
  const status: OwnershipStatus = submission?.status ?? "unverified"

  function closeAll() {
    setApproveOpen(false)
    setRejectOpen(false)
    setRejectNote("")
    setRejectError(null)
    setZoomImage(null)
    onClose()
  }

  function handleApprove() {
    if (!submission) return
    approveRequest(submission.id)
    onNotice(`Ownership verified for ${shopName}.`)
    closeAll()
  }

  function handleRejectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!submission) return
    const reason = rejectNote.trim()
    if (!reason) {
      setRejectError("Rejection reason is required.")
      return
    }
    rejectRequest(submission.id, reason)
    onNotice(`Ownership rejected for ${shopName}.`)
    closeAll()
  }

  if (!target) return null

  const showReview = !approveOpen && !rejectOpen && !zoomImage

  return (
    <>
      {showReview ? (
        <DialogShell
          title="Ownership Verification"
          titleId="ownership-review-title"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              {shopName} · Shop #{shopId}
            </p>
          }
          icon={<ShieldCheck className="size-4" />}
          panelClassName={FLAT_DIALOG_PANEL}
          onClose={closeAll}
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                variant={STATUS_META[status].variant}
                label={STATUS_META[status].label}
              />
              {submission?.submittedAt ? (
                <span className="text-xs text-(--text-muted) tabular-nums">
                  Submitted: {formatOrderDate(submission.submittedAt)}
                </span>
              ) : null}
              {submission?.reviewedAt ? (
                <span className="text-xs text-(--text-muted) tabular-nums">
                  Reviewed: {formatOrderDate(submission.reviewedAt)}
                </span>
              ) : null}
            </div>

            {!submission ? (
              <div className="rounded-md border border-(--border-light) bg-(--bg-app) px-4 py-6 text-center">
                <p className="text-sm font-medium text-(--text-primary)">
                  No ownership documents submitted
                </p>
                <p className="mt-1 text-xs text-(--text-muted)">
                  This shop has not submitted ownership verification documents yet.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <ReviewImageCard
                    label="Owner Photo"
                    imageUrl={submission.profilePhotoUrl}
                    onZoom={setZoomImage}
                  />
                  <ReviewImageCard
                    label="NID Front"
                    imageUrl={submission.nidFrontUrl}
                    onZoom={setZoomImage}
                  />
                  <ReviewImageCard
                    label="NID Back"
                    imageUrl={submission.nidBackUrl}
                    onZoom={setZoomImage}
                  />
                </div>

                <section aria-label="Submitted owner details">
                  <h3 className="text-sm font-semibold text-(--text-primary)">
                    Owner Details
                  </h3>
                  <dl className="mt-2 grid gap-3 sm:grid-cols-2">
                    <DetailItem label="Full Name" value={submission.fullName} />
                    <DetailItem
                      label="NID Number"
                      value={submission.nidNumber}
                      mono
                    />
                    <DetailItem
                      label="Date of Birth"
                      value={formatDateOnly(submission.dateOfBirth)}
                    />
                    <DetailItem
                      label="Father's / Husband's Name"
                      value={submission.fatherOrHusbandName}
                    />
                    <DetailItem
                      label="Mother's Name"
                      value={submission.motherName}
                    />
                    <DetailItem
                      label="Present / NID Address"
                      value={submission.address}
                      full
                    />
                  </dl>
                </section>

                {submission.adminNote ? (
                  <div
                    className={`rounded-md border px-3 py-2 ${
                      submission.status === "rejected"
                        ? "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 text-(--status-cancelled-text)"
                        : submission.status === "verified"
                          ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 text-(--status-delivered-text)"
                          : "border-(--status-pending-bg) bg-(--status-pending-bg)/50 text-(--status-pending-text)"
                    }`}
                  >
                    <p className="text-xs font-semibold">ADMIN NOTE</p>
                    <p className="mt-1 text-xs leading-relaxed">
                      {submission.adminNote}
                    </p>
                  </div>
                ) : null}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
            <p className="text-xs text-(--text-muted)">
              {submission?.status === "pending"
                ? "Approving locks the shop ownership. Rejecting requires a reason."
                : submission
                  ? `This request is already ${STATUS_META[submission.status].label.toLowerCase()}.`
                  : "No action available until documents are submitted."}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeAll}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                Close
              </button>
              {submission?.status === "pending" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRejectNote("")
                      setRejectError(null)
                      setRejectOpen(true)
                    }}
                    className="inline-flex h-8 items-center rounded-md bg-(--status-cancelled-text) px-3 text-xs font-medium text-white transition-opacity hover:opacity-90"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => setApproveOpen(true)}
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
        open={approveOpen && submission !== null}
        title="Approve ownership?"
        description={
          <>
            Approve ownership verification for <strong>{shopName}</strong>? The
            shop will be marked as verified and the owner details will be locked.
          </>
        }
        confirmLabel="Approve Ownership"
        variant="success"
        icon={CheckCircle2}
        onCancel={() => setApproveOpen(false)}
        onConfirm={handleApprove}
      />

      {rejectOpen && submission ? (
        <DialogShell
          title="Reject ownership verification"
          titleId="ownership-reject-title"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              {shopName} · {submission.fullName}
            </p>
          }
          icon={<XCircle className="size-4" />}
          onClose={() => {
            setRejectOpen(false)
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
            <div className="flex items-center justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
              <button
                type="button"
                onClick={() => {
                  setRejectOpen(false)
                  setRejectError(null)
                }}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex h-8 items-center rounded-md bg-(--status-cancelled-text) px-3 text-xs font-medium text-white transition-opacity hover:opacity-90"
              >
                Reject &amp; Notify
              </button>
            </div>
          </form>
        </DialogShell>
      ) : null}

      {zoomImage ? (
        <DialogShell
          title={zoomImage.label}
          titleId="ownership-zoom-title"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">{shopName}</p>
          }
          icon={<ShieldCheck className="size-4" />}
          panelClassName="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"
          onClose={() => setZoomImage(null)}
        >
          <div className="min-h-0 flex-1 overflow-auto bg-(--bg-app) p-4">
            <img
              src={zoomImage.url}
              alt={zoomImage.label}
              className="mx-auto max-h-[72vh] w-auto max-w-full rounded-md border border-(--border-light) bg-(--bg-surface) object-contain"
            />
          </div>
        </DialogShell>
      ) : null}
    </>
  )
}
