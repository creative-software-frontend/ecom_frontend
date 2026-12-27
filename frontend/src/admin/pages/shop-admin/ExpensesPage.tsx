import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  Download,
  Eye,
  FileText,
  MoreVertical,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Wallet,
} from "lucide-react"
import DataTable, { type TableColumn } from "react-data-table-component"
import { DashboardMetricCard } from "../../components/dashboard/DashboardMetricCard"
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog"
import { PortalActionMenu } from "../../components/common/PortalActionMenu"
import { DialogShell } from "../../components/common/DialogShell"
import { InlineNotice } from "../../components/common/InlineNotice"
import { EmptyState } from "../../components/common/EmptyState"
import { ErrorState } from "../../components/common/ErrorState"
import { LoadingState } from "../../components/common/LoadingState"
import { ImageUploadField } from "../../components/common/ImageUploadField"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { formatTaka, formatOrderDate } from "../../lib/orderStatus"
import { useAuth } from "../../auth/AuthProvider"
import { can } from "../../lib/permissions"
import { downloadCsv } from "../../lib/csvExport"
import { getErrorMessage } from "../../lib/errors"
import { ApiError } from "../../api/client"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import {
  useCreateExpenseHeadMutation,
  useCreateExpenseVoucherMutation,
  useDeleteExpenseHeadMutation,
  useDeleteExpenseVoucherMutation,
  useExpenseHeadsQuery,
  useExpenseVouchersQuery,
  useUpdateExpenseHeadMutation,
  useUpdateExpenseVoucherMutation,
} from "../../hooks/useExpensesQuery"
import type { ExpenseHead, ExpenseVoucher } from "../../types/expenses"

type Notice = { tone: "success" | "error"; message: string } | null
type TabKey = "vouchers" | "heads"

const todayIso = new Date().toISOString().slice(0, 10)

function formatDateOnly(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return "N/A"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)
}

function isImageAttachment(url: string | null): boolean {
  if (!url) return false
  return /\.webp(?:$|[?#])/i.test(url)
}

type HeadFormValues = {
  title: string
  description: string
}

type VoucherFormValues = {
  headId: string
  date: string
  amount: string
  details: string
  attachmentUrl: string | null
}

const EMPTY_HEAD_FORM: HeadFormValues = { title: "", description: "" }
const EMPTY_VOUCHER_FORM: VoucherFormValues = {
  headId: "",
  date: todayIso,
  amount: "",
  details: "",
  attachmentUrl: null,
}

function toFieldError(error: unknown, field: string): string | null {
  if (error instanceof ApiError && error.fieldErrors?.[field]) {
    return error.fieldErrors[field]
  }
  return null
}

export default function ExpensesPage() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canCreate = can(user, "expenses", "create")
  const canUpdate = can(user, "expenses", "update")
  const canDelete = can(user, "expenses", "delete")

  const [tab, setTab] = useState<TabKey>("vouchers")
  const [notice, setNotice] = useState<Notice>(null)

  // voucher filters
  const [voucherSearch, setVoucherSearch] = useState("")
  const debouncedVoucherSearch = useDebouncedValue(voucherSearch, 300)
  const [headFilter, setHeadFilter] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  // head filters
  const [headSearch, setHeadSearch] = useState("")
  const debouncedHeadSearch = useDebouncedValue(headSearch, 300)

  // head dialog
  const [headDialogOpen, setHeadDialogOpen] = useState(false)
  const [editingHead, setEditingHead] = useState<ExpenseHead | null>(null)
  const [headForm, setHeadForm] = useState<HeadFormValues>(EMPTY_HEAD_FORM)
  const [headFormError, setHeadFormError] = useState<string | null>(null)

  // voucher dialog
  const [voucherDialogOpen, setVoucherDialogOpen] = useState(false)
  const [editingVoucher, setEditingVoucher] = useState<ExpenseVoucher | null>(null)
  const [voucherForm, setVoucherForm] = useState<VoucherFormValues>(EMPTY_VOUCHER_FORM)
  const [voucherFormError, setVoucherFormError] = useState<string | null>(null)

  // delete/preview
  const [deletingHead, setDeletingHead] = useState<ExpenseHead | null>(null)
  const [deleteHeadError, setDeleteHeadError] = useState<string | null>(null)
  const [deletingVoucher, setDeletingVoucher] = useState<ExpenseVoucher | null>(null)
  const [deleteVoucherError, setDeleteVoucherError] = useState<string | null>(null)
  const [previewVoucher, setPreviewVoucher] = useState<ExpenseVoucher | null>(null)

  useEffect(() => {
    setPage(1)
  }, [debouncedVoucherSearch, headFilter, fromDate, toDate, pageSize])

  const voucherParams = useMemo(
    () => ({
      q: debouncedVoucherSearch.trim() || undefined,
      headId: headFilter ? Number(headFilter) : undefined,
      dateFrom: fromDate || undefined,
      dateTo: toDate || undefined,
      page,
      limit: pageSize,
    }),
    [debouncedVoucherSearch, headFilter, fromDate, toDate, page, pageSize],
  )

  const headsOptionsQuery = useExpenseHeadsQuery()
  const headsListQuery = useExpenseHeadsQuery({ q: debouncedHeadSearch })
  const vouchersQuery = useExpenseVouchersQuery(voucherParams)

  const createHead = useCreateExpenseHeadMutation()
  const updateHead = useUpdateExpenseHeadMutation()
  const deleteHead = useDeleteExpenseHeadMutation()
  const createVoucher = useCreateExpenseVoucherMutation()
  const updateVoucher = useUpdateExpenseVoucherMutation()
  const deleteVoucher = useDeleteExpenseVoucherMutation()

  const headOptions = headsOptionsQuery.data?.items ?? []
  const headRows = headsListQuery.data?.items ?? []
  const voucherRows = vouchersQuery.data?.items ?? []
  const summary = vouchersQuery.data?.summary

  const headById = useMemo(() => {
    const map = new Map<number, ExpenseHead>()
    for (const h of headOptions) map.set(h.id, h)
    return map
  }, [headOptions])

  function openCreateHead() {
    setEditingHead(null)
    setHeadForm(EMPTY_HEAD_FORM)
    setHeadFormError(null)
    setHeadDialogOpen(true)
  }

  function openEditHead(head: ExpenseHead) {
    setEditingHead(head)
    setHeadForm({ title: head.title, description: head.description ?? "" })
    setHeadFormError(null)
    setHeadDialogOpen(true)
  }

  async function submitHead() {
    const title = headForm.title.trim()
    const description = headForm.description.trim()
    if (!title) {
      setHeadFormError("Title is required.")
      return
    }
    if (title.length > 120) {
      setHeadFormError("Title must be 120 characters or fewer.")
      return
    }
    if (description.length > 500) {
      setHeadFormError("Description must be 500 characters or fewer.")
      return
    }

    const payload = { title, description: description || null }
    setHeadFormError(null)
    try {
      if (editingHead) {
        await updateHead.mutateAsync({ id: editingHead.id, payload })
        setNotice({ tone: "success", message: `"${title}" was updated.` })
      } else {
        await createHead.mutateAsync(payload)
        setNotice({ tone: "success", message: `"${title}" was added.` })
      }
      setHeadDialogOpen(false)
    } catch (error) {
      const fieldMessage = toFieldError(error, "title") ?? toFieldError(error, "description")
      setHeadFormError(fieldMessage ?? getErrorMessage(error, "Could not save expense head."))
    }
  }

  async function confirmDeleteHead() {
    if (!deletingHead) return
    setDeleteHeadError(null)
    try {
      await deleteHead.mutateAsync(deletingHead.id)
      setNotice({ tone: "success", message: `"${deletingHead.title}" was deleted.` })
      setDeletingHead(null)
    } catch (error) {
      setDeleteHeadError(getErrorMessage(error, "Could not delete expense head."))
    }
  }

  function openCreateVoucher() {
    setEditingVoucher(null)
    setVoucherForm({
      ...EMPTY_VOUCHER_FORM,
      headId: headOptions[0] ? String(headOptions[0].id) : "",
      date: todayIso,
    })
    setVoucherFormError(null)
    setVoucherDialogOpen(true)
  }

  function openEditVoucher(voucher: ExpenseVoucher) {
    setEditingVoucher(voucher)
    setVoucherForm({
      headId: String(voucher.headId),
      date: voucher.date,
      amount: String(voucher.amount),
      details: voucher.details,
      attachmentUrl: voucher.attachmentUrl,
    })
    setVoucherFormError(null)
    setVoucherDialogOpen(true)
  }

  function closeVoucherDialog() {
    if (createVoucher.isPending || updateVoucher.isPending) return
    setVoucherDialogOpen(false)
  }

  async function submitVoucher() {
    const headId = Number(voucherForm.headId)
    const amount = Number(voucherForm.amount)
    const details = voucherForm.details.trim()
    const date = voucherForm.date

    if (!Number.isInteger(headId) || headId <= 0) {
      setVoucherFormError("Select an expense head.")
      return
    }
    if (!date) {
      setVoucherFormError("Date is required.")
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setVoucherFormError("Amount must be greater than 0.")
      return
    }
    if (!details) {
      setVoucherFormError("Details are required.")
      return
    }
    if (details.length > 500) {
      setVoucherFormError("Details must be 500 characters or fewer.")
      return
    }

    const payload = {
      headId,
      date,
      amount,
      details,
      attachmentUrl: voucherForm.attachmentUrl ?? null,
    }
    setVoucherFormError(null)
    try {
      if (editingVoucher) {
        await updateVoucher.mutateAsync({ id: editingVoucher.id, payload })
        setNotice({ tone: "success", message: "Expense voucher was updated." })
      } else {
        await createVoucher.mutateAsync(payload)
        setNotice({ tone: "success", message: "Expense voucher was added." })
      }
      setVoucherDialogOpen(false)
    } catch (error) {
      const fieldMessage =
        toFieldError(error, "headId") ??
        toFieldError(error, "date") ??
        toFieldError(error, "amount") ??
        toFieldError(error, "details") ??
        toFieldError(error, "attachmentUrl")
      setVoucherFormError(fieldMessage ?? getErrorMessage(error, "Could not save expense voucher."))
    }
  }

  async function confirmDeleteVoucher() {
    if (!deletingVoucher) return
    setDeleteVoucherError(null)
    try {
      await deleteVoucher.mutateAsync(deletingVoucher.id)
      setNotice({ tone: "success", message: "Expense voucher was deleted." })
      setDeletingVoucher(null)
    } catch (error) {
      setDeleteVoucherError(getErrorMessage(error, "Could not delete expense voucher."))
    }
  }

  const voucherColumns: TableColumn<ExpenseVoucher>[] = [
    {
      name: "DATE",
      width: "140px",
      cell: (row) => (
        <span className="text-sm text-(--text-primary) tabular-nums">
          {formatDateOnly(row.date)}
        </span>
      ),
    },
    {
      name: "EXPENSE HEAD",
      minWidth: "160px",
      cell: (row) => (
        <span className="inline-flex rounded-md border border-(--border-light) bg-(--bg-surface-hover) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
          {row.headTitle || headById.get(row.headId)?.title || "Unknown"}
        </span>
      ),
    },
    {
      name: "DETAILS",
      minWidth: "260px",
      grow: 2,
      cell: (row) => (
        <p className="line-clamp-2 py-2 text-sm text-(--text-primary)">{row.details}</p>
      ),
    },
    {
      name: "ATTACHMENT",
      width: "124px",
      cell: (row) =>
        row.attachmentUrl ? (
          <button
            type="button"
            onClick={() => setPreviewVoucher(row)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            <Eye className="size-3.5" /> View
          </button>
        ) : (
          <span className="text-xs text-(--text-muted)">—</span>
        ),
    },
    {
      name: "AMOUNT",
      width: "140px",
      right: true,
      cell: (row) => (
        <span className="text-sm font-semibold text-(--text-primary) tabular-nums">
          {formatTaka(row.amount)}
        </span>
      ),
    },
    {
      name: "ACTIONS",
      width: "92px",
      right: true,
      cell: (row) => {
        if (!canUpdate && !canDelete) return null
        return (
          <PortalActionMenu
            label={`Actions for voucher ${row.id}`}
            trigger={<MoreVertical className="size-4" />}
            triggerClassName="rounded p-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
            menuClassName="w-40"
          >
            {(closeMenu) => (
              <>
                {row.attachmentUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setPreviewVoucher(row)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <Eye className="size-3.5" /> View Attachment
                  </button>
                ) : null}
                {canUpdate ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      openEditVoucher(row)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <Pencil className="size-3.5" /> Edit
                  </button>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setDeleteVoucherError(null)
                      setDeletingVoucher(row)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </button>
                ) : null}
              </>
            )}
          </PortalActionMenu>
        )
      },
    },
  ]

  const headColumns: TableColumn<ExpenseHead>[] = [
    {
      name: "TITLE",
      minWidth: "200px",
      cell: (row) => (
        <div className="py-2">
          <p className="text-sm font-semibold text-(--text-primary)">{row.title}</p>
          <p className="text-xs text-(--text-muted)">Created {formatOrderDate(row.createdAt)}</p>
        </div>
      ),
    },
    {
      name: "DESCRIPTION",
      minWidth: "280px",
      grow: 2,
      cell: (row) => (
        <p className="line-clamp-2 py-2 text-xs text-(--text-muted)">{row.description || "—"}</p>
      ),
    },
    {
      name: "VOUCHERS",
      width: "120px",
      cell: (row) => (
        <span className="text-sm font-medium text-(--text-primary) tabular-nums">
          {row.voucherCount}
        </span>
      ),
    },
    {
      name: "ACTIONS",
      width: "91px",
      right: true,
      cell: (row) => {
        if (!canUpdate && !canDelete) return null
        return (
          <PortalActionMenu
            label={`Actions for ${row.title}`}
            trigger={<MoreVertical className="size-4" />}
            triggerClassName="rounded p-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
            menuClassName="w-40"
          >
            {(closeMenu) => (
              <>
                {canUpdate ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      openEditHead(row)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <Pencil className="size-3.5" /> Edit
                  </button>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setDeleteHeadError(null)
                      setDeletingHead(row)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </button>
                ) : null}
              </>
            )}
          </PortalActionMenu>
        )
      },
    },
  ]

  const hasVoucherFilters = Boolean(voucherSearch || headFilter || fromDate || toDate)
  const headSaving = createHead.isPending || updateHead.isPending
  const voucherSaving = createVoucher.isPending || updateVoucher.isPending

  return (
    <div className="min-w-0 space-y-3 p-4 md:p-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-(--text-primary)">Expenses</h1>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Manage expense heads and record daily shop expense vouchers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={tab === "vouchers" ? voucherRows.length === 0 : headRows.length === 0}
            onClick={() =>
              tab === "vouchers"
                ? downloadCsv(
                    "expense-vouchers.csv",
                    ["ID", "Head", "Date", "Amount", "Details", "Attachment URL", "Created"],
                    voucherRows.map((voucher) => [
                      voucher.id,
                      voucher.headTitle,
                      voucher.date,
                      voucher.amount,
                      voucher.details,
                      voucher.attachmentUrl ?? "",
                      voucher.createdAt,
                    ]),
                  )
                : downloadCsv(
                    "expense-heads.csv",
                    ["ID", "Title", "Description", "Vouchers", "Created"],
                    headRows.map((head) => [
                      head.id,
                      head.title,
                      head.description ?? "",
                      head.voucherCount,
                      head.createdAt,
                    ]),
                  )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" /> Export
          </button>
          {canCreate ? (
            <button
              type="button"
              onClick={tab === "vouchers" ? openCreateVoucher : openCreateHead}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover)"
            >
              <Plus className="size-4" />
              {tab === "vouchers" ? "Add Voucher" : "Add Expense Head"}
            </button>
          ) : null}
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-3">
        <DashboardMetricCard
          label="Total Expenses"
          value={formatTaka(summary?.totalAmount ?? 0)}
          subText={hasVoucherFilters ? "Filtered voucher total" : "All recorded vouchers"}
          icon={<Wallet className="size-4" />}
        />
        <DashboardMetricCard
          label="Total Vouchers"
          value={String(summary?.totalVouchers ?? 0)}
          subText={hasVoucherFilters ? "Matching current filters" : "All expense vouchers"}
          icon={<ReceiptText className="size-4" />}
        />
        <DashboardMetricCard
          label="Expense Heads"
          value={String(summary?.headCount ?? headsOptionsQuery.data?.total ?? 0)}
          subText="Available categories"
          icon={<FileText className="size-4" />}
        />
      </div>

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
        />
      ) : null}

      <section className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex items-center gap-1 border-b border-(--border-light) px-3 py-2">
          {(["vouchers", "heads"] as const).map((key) => {
            const active = tab === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex h-8 items-center rounded-md px-3 text-xs font-medium transition-colors ${
                  active
                    ? "bg-(--primary-soft) text-(--primary)"
                    : "text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                }`}
              >
                {key === "vouchers" ? "Vouchers" : "Expense Heads"}
              </button>
            )
          })}
        </div>

        {tab === "vouchers" ? (
          <>
            <div className="flex flex-col gap-2 border-b border-(--border-light) p-3 lg:flex-row lg:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-(--text-muted)" />
                <input
                  type="text"
                  value={voucherSearch}
                  onChange={(e) => setVoucherSearch(e.target.value)}
                  placeholder="Search details or expense head..."
                  className="h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-8 text-xs text-(--text-primary) transition-colors outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
                />
              </div>
              <select
                value={headFilter}
                onChange={(e) => setHeadFilter(e.target.value)}
                className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs text-(--text-primary) outline-none focus:border-(--primary)"
              >
                <option value="">All expense heads</option>
                {headOptions.map((h) => (
                  <option key={h.id} value={String(h.id)}>
                    {h.title}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs text-(--text-primary) outline-none focus:border-(--primary)"
                aria-label="From date"
              />
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
                className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs text-(--text-primary) outline-none focus:border-(--primary)"
                aria-label="To date"
              />
              {hasVoucherFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setVoucherSearch("")
                    setHeadFilter("")
                    setFromDate("")
                    setToDate("")
                  }}
                  className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  Clear
                </button>
              ) : null}
            </div>

            {vouchersQuery.isLoading ? (
              <LoadingState className="px-4 py-10 text-center text-sm text-(--text-muted)">
                Loading expense vouchers...
              </LoadingState>
            ) : vouchersQuery.isError ? (
              <ErrorState
                className="space-y-2 px-4 py-10 text-center"
                messageClassName="text-sm text-red-600"
                buttonClassName="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                message={getErrorMessage(vouchersQuery.error, "Could not load expense vouchers.")}
                onRetry={() => void vouchersQuery.refetch()}
              />
            ) : (
              <DataTable
                columns={voucherColumns}
                data={voucherRows}
                customStyles={adminDataTableStyles}
                pagination
                paginationServer
                paginationTotalRows={vouchersQuery.data?.total ?? 0}
                paginationPerPage={pageSize}
                paginationRowsPerPageOptions={[10, 20, 50, 100]}
                paginationDefaultPage={page}
                onChangePage={(nextPage) => setPage(nextPage)}
                onChangeRowsPerPage={(nextRowsPerPage) => {
                  setPageSize(nextRowsPerPage)
                  setPage(1)
                }}
                progressPending={vouchersQuery.isFetching}
                noDataComponent={
                  <EmptyState
                    className="py-10 text-center"
                    title="No expense vouchers found."
                    description="Add a voucher to start tracking daily shop expenses."
                    titleClassName="text-sm font-semibold text-(--text-primary)"
                    descriptionClassName="mt-1 text-xs text-(--text-muted)"
                  />
                }
              />
            )}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2 border-b border-(--border-light) p-3 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-(--text-muted)" />
                <input
                  type="text"
                  value={headSearch}
                  onChange={(e) => setHeadSearch(e.target.value)}
                  placeholder="Search title or description..."
                  className="h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-8 text-xs text-(--text-primary) transition-colors outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
                />
              </div>
              {headSearch ? (
                <button
                  type="button"
                  onClick={() => setHeadSearch("")}
                  className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  Clear
                </button>
              ) : null}
            </div>

            {headsListQuery.isLoading ? (
              <LoadingState className="px-4 py-10 text-center text-sm text-(--text-muted)">
                Loading expense heads...
              </LoadingState>
            ) : headsListQuery.isError ? (
              <ErrorState
                className="space-y-2 px-4 py-10 text-center"
                messageClassName="text-sm text-red-600"
                buttonClassName="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                message={getErrorMessage(headsListQuery.error, "Could not load expense heads.")}
                onRetry={() => void headsListQuery.refetch()}
              />
            ) : (
              <DataTable
                columns={headColumns}
                data={headRows}
                customStyles={adminDataTableStyles}
                pagination
                progressPending={headsListQuery.isFetching}
                noDataComponent={
                  <EmptyState
                    className="py-10 text-center"
                    title="No expense heads found."
                    description="Create an expense head to categorize vouchers."
                    titleClassName="text-sm font-semibold text-(--text-primary)"
                    descriptionClassName="mt-1 text-xs text-(--text-muted)"
                  />
                }
              />
            )}
          </>
        )}
      </section>

      {/* Expense Head dialog (exactly 2 fields) */}
      {headDialogOpen ? (
        <DialogShell
          title={editingHead ? "Edit Expense Head" : "Add Expense Head"}
          icon={<FileText className="size-4" />}
          onClose={() => {
            if (headSaving) return
            setHeadDialogOpen(false)
          }}
          closeDisabled={headSaving}
        >
          <div className="space-y-3 px-5 py-4">
            {headFormError ? (
              <div className="flex items-start gap-2 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 p-2.5 text-xs text-(--status-cancelled-text)">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>{headFormError}</span>
              </div>
            ) : null}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={headForm.title}
                onChange={(e) => setHeadForm((p) => ({ ...p, title: e.target.value }))}
                maxLength={120}
                placeholder="e.g. Rent"
                disabled={headSaving}
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary) disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                Description
              </label>
              <textarea
                rows={3}
                value={headForm.description}
                onChange={(e) => setHeadForm((p) => ({ ...p, description: e.target.value }))}
                maxLength={500}
                placeholder="Short description (optional)"
                disabled={headSaving}
                className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm outline-none focus:border-(--primary) disabled:opacity-60"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
            <button
              type="button"
              onClick={() => setHeadDialogOpen(false)}
              disabled={headSaving}
              className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submitHead()}
              disabled={headSaving}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-60"
            >
              {headSaving ? "Saving..." : editingHead ? "Save Changes" : "Create Head"}
            </button>
          </div>
        </DialogShell>
      ) : null}

      {/* Voucher dialog */}
      {voucherDialogOpen ? (
        <DialogShell
          title={editingVoucher ? "Edit Expense Voucher" : "Add Expense Voucher"}
          icon={<ReceiptText className="size-4" />}
          onClose={closeVoucherDialog}
          closeDisabled={voucherSaving}
        >
          <div className="space-y-3 px-5 py-4">
            {voucherFormError ? (
              <div className="flex items-start gap-2 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 p-2.5 text-xs text-(--status-cancelled-text)">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>{voucherFormError}</span>
              </div>
            ) : null}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                Expense Head <span className="text-red-500">*</span>
              </label>
              <select
                value={voucherForm.headId}
                onChange={(e) => setVoucherForm((p) => ({ ...p, headId: e.target.value }))}
                disabled={voucherSaving}
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary) disabled:opacity-60"
              >
                <option value="">Select an expense head</option>
                {headOptions.map((h) => (
                  <option key={h.id} value={String(h.id)}>
                    {h.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={voucherForm.date}
                  onChange={(e) => setVoucherForm((p) => ({ ...p, date: e.target.value }))}
                  disabled={voucherSaving}
                  className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary) disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                  Amount (৳) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={voucherForm.amount}
                  onChange={(e) => setVoucherForm((p) => ({ ...p, amount: e.target.value }))}
                  placeholder="0.00"
                  disabled={voucherSaving}
                  className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary) disabled:opacity-60"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                Details <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={voucherForm.details}
                onChange={(e) => setVoucherForm((p) => ({ ...p, details: e.target.value }))}
                maxLength={500}
                placeholder="What was this expense for?"
                disabled={voucherSaving}
                className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm outline-none focus:border-(--primary) disabled:opacity-60"
              />
            </div>
            <ImageUploadField
              value={voucherForm.attachmentUrl}
              onChange={(url) => setVoucherForm((p) => ({ ...p, attachmentUrl: url }))}
              folder="expenses"
              label="Attachment (optional)"
              hint="PNG, JPG or WebP, maximum file size 5 MB."
              disabled={voucherSaving}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
            <button
              type="button"
              onClick={closeVoucherDialog}
              disabled={voucherSaving}
              className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submitVoucher()}
              disabled={voucherSaving}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-60"
            >
              {voucherSaving ? "Saving..." : editingVoucher ? "Save Changes" : "Create Voucher"}
            </button>
          </div>
        </DialogShell>
      ) : null}

      {/* Attachment preview */}
      {previewVoucher ? (
        <DialogShell
          title="Voucher Attachment"
          icon={<Eye className="size-4" />}
          onClose={() => setPreviewVoucher(null)}
        >
          <div className="space-y-3 px-5 py-4">
            <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <p className="text-xs font-semibold text-(--text-muted)">DETAILS</p>
              <p className="mt-1 text-sm text-(--text-primary)">{previewVoucher.details}</p>
              <p className="mt-2 text-xs text-(--text-muted) tabular-nums">
                {formatDateOnly(previewVoucher.date)} · {formatTaka(previewVoucher.amount)}
              </p>
            </div>
            {previewVoucher.attachmentUrl && isImageAttachment(previewVoucher.attachmentUrl) ? (
              <img
                src={previewVoucher.attachmentUrl}
                alt="Voucher attachment"
                className="max-h-96 w-full rounded-md border border-(--border-light) object-contain"
              />
            ) : previewVoucher.attachmentUrl ? (
              <div className="flex items-center gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-4">
                <FileText className="size-5 text-(--text-muted)" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-(--text-primary)">Attachment</p>
                  <a
                    href={previewVoucher.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-(--primary) underline"
                  >
                    Open attachment
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-4">
                <FileText className="size-5 text-(--text-muted)" />
                <p className="text-sm text-(--text-muted)">This voucher has no uploaded attachment.</p>
              </div>
            )}
          </div>
          <div className="flex justify-end border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
            <button
              type="button"
              onClick={() => setPreviewVoucher(null)}
              className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
            >
              Close
            </button>
          </div>
        </DialogShell>
      ) : null}

      <ConfirmationDialog
        open={deletingHead !== null}
        variant="danger"
        icon={Trash2}
        title="Delete Expense Head?"
        description={
          <>
            Are you sure you want to delete <strong>{deletingHead?.title}</strong>? This action cannot
            be undone.
          </>
        }
        notice={
          deletingHead && deletingHead.voucherCount > 0 ? (
            <div className="flex items-start gap-2 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg)/50 p-2.5 text-xs text-(--status-pending-text)">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                This head has {deletingHead.voucherCount} linked voucher
                {deletingHead.voucherCount === 1 ? "" : "s"}. Delete or reassign them first.
              </span>
            </div>
          ) : null
        }
        confirmLabel="Delete Head"
        isPending={deleteHead.isPending}
        errorMessage={deleteHeadError}
        onCancel={() => {
          if (deleteHead.isPending) return
          setDeletingHead(null)
          setDeleteHeadError(null)
        }}
        onConfirm={() => void confirmDeleteHead()}
      />

      <ConfirmationDialog
        open={deletingVoucher !== null}
        variant="danger"
        icon={Trash2}
        title="Delete Expense Voucher?"
        description="Are you sure you want to delete this expense voucher? This action cannot be undone."
        confirmLabel="Delete Voucher"
        isPending={deleteVoucher.isPending}
        errorMessage={deleteVoucherError}
        onCancel={() => {
          if (deleteVoucher.isPending) return
          setDeletingVoucher(null)
          setDeleteVoucherError(null)
        }}
        onConfirm={() => void confirmDeleteVoucher()}
      />
    </div>
  )
}
