import { useEffect, useMemo, useState, type FormEvent } from "react"
import DataTable, { type TableColumn } from "react-data-table-component"
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Lock,
  MoreVertical,
  Pencil,
  Search,
  Wallet,
  XCircle,
} from "lucide-react"
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog"
import { DialogShell } from "../../components/common/DialogShell"
import { DashboardMetricCard } from "../../components/dashboard/DashboardMetricCard"
import { EmptyState } from "../../components/common/EmptyState"
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
import { PortalActionMenu } from "../../components/common/PortalActionMenu"
import { StatusBadge } from "../../components/common/StatusBadge"
import {
  useApproveRechargeMutation,
  useRejectRechargeMutation,
  useSuperRechargesQuery,
  useUpdateRechargeAmountMutation,
} from "../../hooks/useRechargeQuery"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { getErrorMessage } from "../../lib/errors"
import { formatOrderDate, formatTaka } from "../../lib/orderStatus"
import { downloadCsv } from "../../lib/csvExport"
import type {
  RechargePurpose,
  RechargeStatus,
  RechargeStatusFilter,
  SuperRechargeRecord,
  SuperRechargeSummary,
} from "../../types/recharge"

type Notice = { tone: "success" | "error"; message: string }

const PURPOSE_LABEL: Record<RechargePurpose, string> = {
  sms: "SMS",
  general: "Account",
}

const STATUS_CONFIG: Record<
  RechargeStatus,
  { label: string; variant: "warning" | "success" | "danger" }
> = {
  pending: { label: "Pending", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
}

const METHOD_LABEL: Record<string, string> = {
  bkash: "bKash",
  nagad: "Nagad",
  qr: "Bangla QR",
}

const STATUS_OPTIONS: { value: RechargeStatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
]

const EMPTY_SUMMARY: SuperRechargeSummary = {
  pendingCount: 0,
  approvedCount: 0,
  approvedTotal: 0,
}

const noticeClassName = (tone: Notice["tone"]) =>
  tone === "error"
    ? "flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-2.5 text-sm text-(--status-cancelled-text)"
    : "flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-4 py-2.5 text-sm text-(--status-delivered-text)"

function CopyableId({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard unavailable — silent fail.
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-xs tracking-wide text-(--text-primary)">
        {value}
      </span>
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="rounded p-0.5 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
        aria-label={label}
      >
        {copied ? (
          <Check className="size-3 text-(--status-delivered-text)" />
        ) : (
          <Copy className="size-3" />
        )}
      </button>
    </span>
  )
}

export default function RechargesPage() {
  const [purpose, setPurpose] = useState<RechargePurpose>("general")
  const [statusFilter, setStatusFilter] = useState<RechargeStatusFilter>("all")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const debouncedSearch = useDebouncedValue(search, 300)

  const [notice, setNotice] = useState<Notice | null>(null)
  const [proofTarget, setProofTarget] = useState<SuperRechargeRecord | null>(
    null
  )
  const [editTarget, setEditTarget] = useState<SuperRechargeRecord | null>(null)
  const [editAmount, setEditAmount] = useState("")
  const [editNote, setEditNote] = useState("")
  const [editError, setEditError] = useState<string | null>(null)
  const [approveTarget, setApproveTarget] =
    useState<SuperRechargeRecord | null>(null)
  const [approveAmount, setApproveAmount] = useState("")
  const [approveNote, setApproveNote] = useState("")
  const [approveError, setApproveError] = useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = useState<SuperRechargeRecord | null>(
    null
  )
  const [rejectNote, setRejectNote] = useState("")
  const [rejectError, setRejectError] = useState<string | null>(null)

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

  const query = useSuperRechargesQuery(listParams)
  const items = query.data?.items ?? []
  const smsSummary = query.data?.summary.sms ?? EMPTY_SUMMARY
  const generalSummary = query.data?.summary.general ?? EMPTY_SUMMARY
  const activeSummary = purpose === "sms" ? smsSummary : generalSummary

  const updateAmountMutation = useUpdateRechargeAmountMutation()
  const approveMutation = useApproveRechargeMutation()
  const rejectMutation = useRejectRechargeMutation()

  useEffect(() => {
    setPage(1)
  }, [purpose, statusFilter, debouncedSearch])

  function openEdit(row: SuperRechargeRecord) {
    setEditTarget(row)
    setEditAmount(String(row.amount))
    setEditNote(row.adminNote ?? "")
    setEditError(null)
  }

  function openApprove(row: SuperRechargeRecord) {
    setApproveTarget(row)
    setApproveAmount(String(row.amount))
    setApproveNote(row.adminNote ?? "")
    setApproveError(null)
  }

  function openReject(row: SuperRechargeRecord) {
    setRejectTarget(row)
    setRejectNote("")
    setRejectError(null)
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editTarget) return

    const amount = Number(editAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setEditError("Enter a valid amount greater than 0.")
      return
    }

    setEditError(null)
    try {
      const result = await updateAmountMutation.mutateAsync({
        id: editTarget.id,
        payload: { amount, adminNote: editNote.trim() || null },
      })
      setEditTarget(null)
      setNotice({
        tone: "success",
        message: `Amount updated to ${formatTaka(result.amount)}.`,
      })
    } catch (error) {
      setEditError(getErrorMessage(error, "Could not update the amount."))
    }
  }

  async function handleApproveConfirm() {
    if (!approveTarget) return

    const amount = Number(approveAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setApproveError("Enter a valid final amount greater than 0.")
      return
    }

    setApproveError(null)
    try {
      const result = await approveMutation.mutateAsync({
        id: approveTarget.id,
        payload: { amount, adminNote: approveNote.trim() || null },
      })
      setApproveTarget(null)
      setNotice({
        tone: "success",
        message: `Recharge approved and locked. Server TrxID ${result.internalTrxId} generated.`,
      })
    } catch (error) {
      setApproveError(getErrorMessage(error, "Could not approve the recharge."))
    }
  }

  async function handleRejectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rejectTarget) return

    const adminNote = rejectNote.trim()
    if (!adminNote) {
      setRejectError("Rejection reason is required.")
      return
    }

    setRejectError(null)
    try {
      await rejectMutation.mutateAsync({
        id: rejectTarget.id,
        payload: { adminNote },
      })
      setRejectTarget(null)
      setNotice({
        tone: "success",
        message: "Recharge rejected. The request is permanently locked.",
      })
    } catch (error) {
      setRejectError(getErrorMessage(error, "Could not reject the recharge."))
    }
  }

  const columns: TableColumn<SuperRechargeRecord>[] = [
    {
      name: "SHOP",
      minWidth: "210px",
      grow: 1.5,
      cell: (row) => (
        <div className="min-w-0 py-2">
          <p className="truncate text-sm font-semibold text-(--text-primary)">
            {row.shop.name}
          </p>
          <p className="mt-0.5 truncate text-xs text-(--text-muted)">
            Shop Id: {row.shop.id}
          </p>
          <p className="mt-1 text-xs text-(--text-muted)">
            {PURPOSE_LABEL[row.purpose]} balance:{" "}
            <span className="font-semibold text-(--primary) tabular-nums">
              {formatTaka(
                row.purpose === "sms"
                  ? row.shop.smsBalance
                  : row.shop.accountBalance
              )}
            </span>
          </p>
        </div>
      ),
    },
    {
      name: "SUBMITTER",
      minWidth: "150px",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-(--text-primary)">
            {row.submittedBy.name}
          </p>
          <p className="mt-0.5 truncate text-xs text-(--text-muted)">
            {row.submittedBy.email}
          </p>
        </div>
      ),
    },
    {
      name: "TRANSACTION",
      minWidth: "220px",
      grow: 1.5,
      cell: (row) => (
        <div className="space-y-1 py-1">
          <CopyableId value={row.userTrxId} label="Copy user TrxID" />
          <p className="text-xs text-(--text-muted)">
            {METHOD_LABEL[row.method] ?? row.method} · {row.accountNumber}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {row.proofImageUrl ? (
              <button
                type="button"
                onClick={() => setProofTarget(row)}
                className="inline-flex items-center gap-1 rounded border border-(--border-light) px-1.5 py-0.5 text-xs font-medium text-(--primary) transition-colors hover:bg-(--primary-soft)"
              >
                <Eye className="size-3" /> View Proof
              </button>
            ) : (
              <span className="text-xs text-(--text-muted)">
                No proof image
              </span>
            )}
            <span className="text-xs text-(--text-muted) tabular-nums">
              {formatOrderDate(row.createdAt)}
            </span>
          </div>
        </div>
      ),
    },
    {
      name: "SERVER TRXID",
      minWidth: "160px",
      cell: (row) =>
        row.internalTrxId ? (
          <CopyableId value={row.internalTrxId} label="Copy server TrxID" />
        ) : (
          <span className="text-xs text-(--text-muted) italic opacity-60">
            —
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
      width: "115px",
      cell: (row) => {
        const config = STATUS_CONFIG[row.status]
        return <StatusBadge variant={config.variant} label={config.label} />
      },
    },
    {
      name: "ADMIN NOTE",
      minWidth: "170px",
      cell: (row) =>
        row.adminNote ? (
          <span className="line-clamp-2 text-xs text-(--text-muted)">
            {row.adminNote}
          </span>
        ) : (
          <span className="text-xs text-(--text-muted) italic opacity-60">
            —
          </span>
        ),
    },
    {
      name: "ACTIONS",
      width: "92px",
      right: true,
      cell: (row) => {
        if (row.status !== "pending") {
          return (
            <span className="inline-flex items-center gap-1 rounded-md bg-(--bg-app) px-2 py-1 text-xs font-medium whitespace-nowrap text-(--text-muted)">
              <Lock className="size-3" /> Locked
            </span>
          )
        }

        return (
          <PortalActionMenu
            label={`Actions for recharge ${row.id}`}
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
                    openEdit(row)
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) hover:bg-(--bg-surface-hover)"
                >
                  <Pencil className="size-3.5" /> Edit Amount
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeMenu()
                    openApprove(row)
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  <CheckCircle2 className="size-3.5" /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeMenu()
                    openReject(row)
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-red-600 transition-colors hover:bg-red-50"
                >
                  <XCircle className="size-3.5" /> Reject
                </button>
              </>
            )}
          </PortalActionMenu>
        )
      },
    },
  ]

  return (
    <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-(--text-primary)">
            Recharge Approvals
          </h1>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Verify payment proofs, adjust amounts before approval, and credit
            shop balances.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() =>
              downloadCsv(
                "recharges.csv",
                [
                  "ID",
                  "Shop",
                  "Purpose",
                  "Amount",
                  "Status",
                  "User TrxID",
                  "Server TrxID",
                  "Created",
                ],
                items.map((item) => [
                  item.id,
                  item.shop.name,
                  item.purpose,
                  item.amount,
                  item.status,
                  item.userTrxId,
                  item.internalTrxId ?? "",
                  item.createdAt,
                ])
              )
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" /> Export CSV
          </button>
          <div className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2">
            <Wallet className="size-4 text-(--primary)" />
            <span className="text-xs font-medium text-(--text-muted)">
              Pending review
            </span>
            <span className="text-sm font-bold text-(--text-primary) tabular-nums">
              {smsSummary.pendingCount + generalSummary.pendingCount}
            </span>
          </div>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Recharge purpose"
        className="inline-flex rounded-md border border-(--border-light) bg-(--bg-surface) p-1"
      >
        {(["general", "sms"] as const).map((tabPurpose) => {
          const isActive = purpose === tabPurpose
          const pendingCount =
            tabPurpose === "sms"
              ? smsSummary.pendingCount
              : generalSummary.pendingCount
          return (
            <button
              key={tabPurpose}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setPurpose(tabPurpose)}
              className={`inline-flex items-center gap-2 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-(--primary) text-white"
                  : "text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
              }`}
            >
              {tabPurpose === "sms" ? "SMS Recharge" : "Account Recharge"}
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-(--status-pending-bg) text-(--status-pending-text)"
                }`}
              >
                {pendingCount}
              </span>
            </button>
          )
        })}
      </div>

      <section
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        aria-label="Recharge summary"
      >
        <DashboardMetricCard
          label={`${PURPOSE_LABEL[purpose]} Pending`}
          value={activeSummary.pendingCount}
          subText="Awaiting verification"
          variant="warning"
          icon={<AlertTriangle className="size-4" />}
        />
        <DashboardMetricCard
          label={`${PURPOSE_LABEL[purpose]} Approved`}
          value={activeSummary.approvedCount}
          subText="Permanently locked"
          variant="success"
          icon={<CheckCircle2 className="size-4" />}
        />
        <DashboardMetricCard
          label={`${PURPOSE_LABEL[purpose]} Approved Total`}
          value={formatTaka(activeSummary.approvedTotal)}
          subText="Credited to shops"
          icon={<Wallet className="size-4" />}
        />
      </section>

      {notice && (
        <InlineNotice
          message={notice.message}
          variant={notice.tone}
          ariaLive={notice.tone === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => setNotice(null)}
          className={noticeClassName(notice.tone)}
          dismissClassName="text-xs font-medium hover:underline"
        />
      )}

      <section className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex flex-col gap-2 border-b border-(--border-light) p-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-80">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-(--text-muted)" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search shop, user TrxID, server TrxID..."
              className="h-8 w-full rounded-md border border-(--border-light) bg-(--bg-app) pr-3 pl-8 text-xs text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as RechargeStatusFilter)
            }
            aria-label="Filter by status"
            className="h-8 rounded-md border border-(--border-light) bg-(--bg-app) px-2 text-xs text-(--text-primary) outline-none focus:border-(--primary)"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-(--text-muted) sm:ml-auto">
            {query.data?.total ?? 0} request
            {(query.data?.total ?? 0) === 1 ? "" : "s"}
          </span>
        </div>

        {query.isLoading ? (
          <LoadingState
            className="flex min-h-64 items-center justify-center text-sm text-(--text-muted)"
            ariaLabel="Loading recharge requests"
          >
            Loading recharge requests…
          </LoadingState>
        ) : query.isError && !query.data ? (
          <ErrorState
            className="space-y-3 px-6 py-16 text-center"
            messageClassName="text-sm text-(--text-muted)"
            buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-sm font-medium text-white hover:bg-(--primary-hover)"
            message={getErrorMessage(
              query.error,
              "Could not load recharge requests."
            )}
            onRetry={() => void query.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="No recharge requests found"
            description="Try switching the purpose tab, status filter, or search query."
            className="flex flex-col items-center justify-center gap-2 py-16 text-center"
            titleClassName="text-sm font-medium text-(--text-primary)"
            descriptionClassName="text-xs text-(--text-muted)"
          />
        ) : (
          <DataTable
            key={`${purpose}-${statusFilter}-${debouncedSearch}`}
            columns={columns}
            data={items}
            customStyles={adminDataTableStyles}
            progressPending={query.isFetching}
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
                No recharge requests found.
              </p>
            }
          />
        )}
      </section>

      {proofTarget?.proofImageUrl && (
        <DialogShell
          title="Payment proof"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              {proofTarget.shop.name} · {proofTarget.userTrxId}
            </p>
          }
          icon={<Eye className="size-4" />}
          onClose={() => setProofTarget(null)}
        >
          <div className="overflow-y-auto bg-(--bg-app) p-4">
            <img
              src={proofTarget.proofImageUrl}
              alt={`Payment proof for ${proofTarget.userTrxId}`}
              className="mx-auto max-h-[70vh] w-auto rounded-md border border-(--border-light) object-contain"
            />
          </div>
          <div className="flex justify-end border-t border-(--border-light) bg-(--bg-surface) px-5 py-3">
            <button
              type="button"
              onClick={() => setProofTarget(null)}
              className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              Close
            </button>
          </div>
        </DialogShell>
      )}

      {editTarget && (
        <DialogShell
          title="Edit recharge amount"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              {editTarget.shop.name} · {editTarget.userTrxId}
            </p>
          }
          icon={<Pencil className="size-4" />}
          onClose={() => setEditTarget(null)}
          closeDisabled={updateAmountMutation.isPending}
        >
          <form onSubmit={(event) => void handleEditSubmit(event)}>
            <div className="space-y-3 px-5 py-4">
              <p className="text-xs leading-relaxed text-(--text-muted)">
                Adjust the amount before approval. This does not credit the shop
                balance yet.
              </p>
              <div>
                <label
                  htmlFor="recharge-edit-amount"
                  className="mb-1 block text-xs font-semibold text-(--text-primary)"
                >
                  Amount (৳) *
                </label>
                <input
                  id="recharge-edit-amount"
                  type="number"
                  min="1"
                  step="0.01"
                  value={editAmount}
                  onChange={(event) => setEditAmount(event.target.value)}
                  disabled={updateAmountMutation.isPending}
                  className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm text-(--text-primary) tabular-nums outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="recharge-edit-note"
                  className="mb-1 block text-xs font-semibold text-(--text-primary)"
                >
                  Admin note (optional)
                </label>
                <textarea
                  id="recharge-edit-note"
                  rows={2}
                  maxLength={500}
                  value={editNote}
                  onChange={(event) => setEditNote(event.target.value)}
                  disabled={updateAmountMutation.isPending}
                  className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:opacity-60"
                />
              </div>
              {editError && (
                <InlineNotice
                  message={editError}
                  variant="error"
                  onDismiss={() => setEditError(null)}
                  dismissLabel="Dismiss amount error"
                  ariaLive="assertive"
                  className="flex items-start justify-between gap-2 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
                  dismissClassName="shrink-0 text-xs font-medium hover:underline"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                disabled={updateAmountMutation.isPending}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateAmountMutation.isPending}
                className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                {updateAmountMutation.isPending ? "Saving…" : "Save amount"}
              </button>
            </div>
          </form>
        </DialogShell>
      )}

      <ConfirmationDialog
        open={approveTarget !== null}
        title="Approve recharge?"
        description={
          <>
            Approve this{" "}
            {approveTarget ? PURPOSE_LABEL[approveTarget.purpose] : ""} recharge
            for <strong>{approveTarget?.shop.name ?? "the shop"}</strong>? The
            final amount will be credited and a server TrxID generated. This
            request will be permanently locked.
          </>
        }
        confirmLabel="Approve & credit"
        variant="success"
        icon={CheckCircle2}
        isPending={approveMutation.isPending}
        errorMessage={approveError}
        notice={
          <div className="space-y-3">
            <div>
              <label
                htmlFor="recharge-approve-amount"
                className="mb-1 block text-xs font-semibold text-(--text-primary)"
              >
                Final amount (৳) *
              </label>
              <input
                id="recharge-approve-amount"
                type="number"
                min="1"
                step="0.01"
                value={approveAmount}
                onChange={(event) => setApproveAmount(event.target.value)}
                disabled={approveMutation.isPending}
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm text-(--text-primary) tabular-nums outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:opacity-60"
              />
            </div>
            <div>
              <label
                htmlFor="recharge-approve-note"
                className="mb-1 block text-xs font-semibold text-(--text-primary)"
              >
                Admin note (optional)
              </label>
              <textarea
                id="recharge-approve-note"
                rows={2}
                maxLength={500}
                value={approveNote}
                onChange={(event) => setApproveNote(event.target.value)}
                disabled={approveMutation.isPending}
                className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:opacity-60"
              />
            </div>
          </div>
        }
        onCancel={() => {
          setApproveTarget(null)
          setApproveError(null)
        }}
        onConfirm={() => void handleApproveConfirm()}
      />

      {rejectTarget && (
        <DialogShell
          title="Reject recharge"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              {rejectTarget.shop.name} · {rejectTarget.userTrxId}
            </p>
          }
          icon={<XCircle className="size-4" />}
          onClose={() => setRejectTarget(null)}
          closeDisabled={rejectMutation.isPending}
        >
          <form onSubmit={(event) => void handleRejectSubmit(event)}>
            <div className="space-y-3 px-5 py-4">
              <p className="text-xs leading-relaxed text-(--text-muted)">
                Rejecting will not change the shop balance. The request will be
                permanently locked and the shop will see your reason.
              </p>
              <div>
                <label
                  htmlFor="recharge-reject-note"
                  className="mb-1 block text-xs font-semibold text-(--text-primary)"
                >
                  Rejection reason *
                </label>
                <textarea
                  id="recharge-reject-note"
                  rows={3}
                  maxLength={500}
                  value={rejectNote}
                  onChange={(event) => setRejectNote(event.target.value)}
                  disabled={rejectMutation.isPending}
                  className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:opacity-60"
                />
              </div>
              {rejectError && (
                <InlineNotice
                  message={rejectError}
                  variant="error"
                  onDismiss={() => setRejectError(null)}
                  dismissLabel="Dismiss rejection error"
                  ariaLive="assertive"
                  className="flex items-start justify-between gap-2 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
                  dismissClassName="shrink-0 text-xs font-medium hover:underline"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                disabled={rejectMutation.isPending}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={rejectMutation.isPending || !rejectNote.trim()}
                className="inline-flex h-8 items-center rounded-md bg-(--status-cancelled-text) px-3 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {rejectMutation.isPending ? "Rejecting…" : "Reject recharge"}
              </button>
            </div>
          </form>
        </DialogShell>
      )}
    </div>
  )
}
