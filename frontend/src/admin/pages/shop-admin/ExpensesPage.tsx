import { useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle,
  Eye,
  FileText,
  MoreVertical,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Wallet,
  Download,
} from "lucide-react"
import DataTable, { type TableColumn } from "react-data-table-component"
import { DashboardMetricCard } from "../../components/dashboard/DashboardMetricCard"
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog"
import { PortalActionMenu } from "../../components/common/PortalActionMenu"
import { DialogShell } from "../../components/common/DialogShell"
import { InlineNotice } from "../../components/common/InlineNotice"
import { EmptyState } from "../../components/common/EmptyState"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { formatTaka, formatOrderDate } from "../../lib/orderStatus"
import {
  IMAGE_ACCEPT_ATTRIBUTE,
  validateImageFile,
} from "../../lib/imageUpload"
import { useAuth } from "../../auth/AuthProvider"
import { can } from "../../lib/permissions"
import { downloadCsv } from "../../lib/csvExport"

type ExpenseHead = {
  id: number
  title: string
  description: string
  createdAt: string
}

type ExpenseVoucher = {
  id: number
  headId: number
  date: string
  amount: number
  details: string
  attachmentName: string | null
  attachmentUrl: string | null
  createdAt: string
}

type Notice = { tone: "success" | "error"; message: string } | null
type TabKey = "vouchers" | "heads"

const todayIso = new Date().toISOString().slice(0, 10)

const INITIAL_HEADS: ExpenseHead[] = [
  {
    id: 1,
    title: "Rent",
    description: "Shop rent and related facility charges.",
    createdAt: "2026-12-01T09:00:00.000Z",
  },
  {
    id: 2,
    title: "Utilities",
    description: "Electricity, internet, and utility bills.",
    createdAt: "2026-12-01T09:10:00.000Z",
  },
  {
    id: 3,
    title: "Marketing",
    description: "Ad spend and promotional campaign costs.",
    createdAt: "2026-12-02T09:10:00.000Z",
  },
]

const INITIAL_VOUCHERS: ExpenseVoucher[] = [
  {
    id: 101,
    headId: 1,
    date: todayIso,
    amount: 25000,
    details: "December shop rent payment.",
    attachmentName: null,
    attachmentUrl: null,
    createdAt: "2026-12-03T10:00:00.000Z",
  },
  {
    id: 102,
    headId: 2,
    date: "2026-12-05",
    amount: 3200,
    details: "Internet and electricity bill for December.",
    attachmentName: "utility-bill.jpg",
    attachmentUrl: null,
    createdAt: "2026-12-05T10:30:00.000Z",
  },
  {
    id: 103,
    headId: 3,
    date: "2026-12-07",
    amount: 4500,
    details: "Facebook campaign boost for winter sale.",
    attachmentName: null,
    attachmentUrl: null,
    createdAt: "2026-12-07T11:30:00.000Z",
  },
]

let nextHeadId = 4
let nextVoucherId = 104

function formatDateOnly(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return "N/A"
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date)
}

function isImageAttachment(name: string | null, url: string | null): boolean {
  if (url && url.startsWith("blob:")) return true
  if (!name) return false
  return /\.(png|jpe?g|webp|gif)$/i.test(name)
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
  attachmentName: string | null
  attachmentUrl: string | null
}

const EMPTY_HEAD_FORM: HeadFormValues = { title: "", description: "" }
const EMPTY_VOUCHER_FORM: VoucherFormValues = {
  headId: "",
  date: todayIso,
  amount: "",
  details: "",
  attachmentName: null,
  attachmentUrl: null,
}

export default function ExpensesPage() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canCreate = can(user, "expenses", "create")
  const canUpdate = can(user, "expenses", "update")
  const canDelete = can(user, "expenses", "delete")

  const [tab, setTab] = useState<TabKey>("vouchers")
  const [heads, setHeads] = useState<ExpenseHead[]>(INITIAL_HEADS)
  const [vouchers, setVouchers] = useState<ExpenseVoucher[]>(INITIAL_VOUCHERS)
  const [notice, setNotice] = useState<Notice>(null)

  // voucher filters
  const [voucherSearch, setVoucherSearch] = useState("")
  const [headFilter, setHeadFilter] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")

  // head filters
  const [headSearch, setHeadSearch] = useState("")

  // head dialog
  const [headDialogOpen, setHeadDialogOpen] = useState(false)
  const [editingHead, setEditingHead] = useState<ExpenseHead | null>(null)
  const [headForm, setHeadForm] = useState<HeadFormValues>(EMPTY_HEAD_FORM)
  const [headFormError, setHeadFormError] = useState<string | null>(null)

  // voucher dialog
  const [voucherDialogOpen, setVoucherDialogOpen] = useState(false)
  const [editingVoucher, setEditingVoucher] = useState<ExpenseVoucher | null>(
    null
  )
  const [voucherForm, setVoucherForm] =
    useState<VoucherFormValues>(EMPTY_VOUCHER_FORM)
  const [voucherFormError, setVoucherFormError] = useState<string | null>(null)
  const [voucherFileError, setVoucherFileError] = useState<string | null>(null)

  // delete/preview
  const [deletingHead, setDeletingHead] = useState<ExpenseHead | null>(null)
  const [deleteHeadError, setDeleteHeadError] = useState<string | null>(null)
  const [deletingVoucher, setDeletingVoucher] = useState<ExpenseVoucher | null>(
    null
  )
  const [previewVoucher, setPreviewVoucher] = useState<ExpenseVoucher | null>(
    null
  )

  const vouchersRef = useRef(vouchers)
  useEffect(() => {
    vouchersRef.current = vouchers
  }, [vouchers])

  // revoke blob URLs on unmount
  useEffect(() => {
    return () => {
      for (const v of vouchersRef.current) {
        if (v.attachmentUrl?.startsWith("blob:"))
          URL.revokeObjectURL(v.attachmentUrl)
      }
    }
  }, [])

  const headById = useMemo(() => {
    const map = new Map<number, ExpenseHead>()
    for (const h of heads) map.set(h.id, h)
    return map
  }, [heads])

  const voucherCountByHead = useMemo(() => {
    const counts = new Map<number, number>()
    for (const v of vouchers)
      counts.set(v.headId, (counts.get(v.headId) ?? 0) + 1)
    return counts
  }, [vouchers])

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase()
    return vouchers.filter((v) => {
      const headTitle = headById.get(v.headId)?.title ?? ""
      if (headFilter && String(v.headId) !== headFilter) return false
      if (fromDate && v.date < fromDate) return false
      if (toDate && v.date > toDate) return false
      if (q) {
        const hay = `${v.details} ${headTitle}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [vouchers, voucherSearch, headFilter, fromDate, toDate, headById])

  const filteredHeads = useMemo(() => {
    const q = headSearch.trim().toLowerCase()
    if (!q) return heads
    return heads.filter((h) =>
      `${h.title} ${h.description}`.toLowerCase().includes(q)
    )
  }, [heads, headSearch])

  const totalAmount = useMemo(
    () => filteredVouchers.reduce((sum, v) => sum + v.amount, 0),
    [filteredVouchers]
  )

  function openCreateHead() {
    setEditingHead(null)
    setHeadForm(EMPTY_HEAD_FORM)
    setHeadFormError(null)
    setHeadDialogOpen(true)
  }

  function openEditHead(head: ExpenseHead) {
    setEditingHead(head)
    setHeadForm({ title: head.title, description: head.description })
    setHeadFormError(null)
    setHeadDialogOpen(true)
  }

  function submitHead() {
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
    const duplicate = heads.some(
      (h) =>
        h.title.trim().toLowerCase() === title.toLowerCase() &&
        h.id !== editingHead?.id
    )
    if (duplicate) {
      setHeadFormError("An expense head with this title already exists.")
      return
    }

    if (editingHead) {
      setHeads((prev) =>
        prev.map((h) =>
          h.id === editingHead.id ? { ...h, title, description } : h
        )
      )
      setNotice({ tone: "success", message: `"${title}" was updated.` })
    } else {
      setHeads((prev) => [
        {
          id: nextHeadId++,
          title,
          description,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ])
      setNotice({ tone: "success", message: `"${title}" was added.` })
    }
    setHeadDialogOpen(false)
  }

  function confirmDeleteHead() {
    if (!deletingHead) return
    const linked = voucherCountByHead.get(deletingHead.id) ?? 0
    if (linked > 0) {
      setDeleteHeadError(
        `This expense head has ${linked} voucher${linked === 1 ? "" : "s"} linked. Delete or reassign those vouchers first.`
      )
      return
    }
    setHeads((prev) => prev.filter((h) => h.id !== deletingHead.id))
    setNotice({
      tone: "success",
      message: `"${deletingHead.title}" was deleted.`,
    })
    setDeletingHead(null)
    setDeleteHeadError(null)
  }

  function openCreateVoucher() {
    setEditingVoucher(null)
    setVoucherForm({
      ...EMPTY_VOUCHER_FORM,
      headId: heads[0] ? String(heads[0].id) : "",
      date: todayIso,
    })
    setVoucherFormError(null)
    setVoucherFileError(null)
    setVoucherDialogOpen(true)
  }

  function openEditVoucher(voucher: ExpenseVoucher) {
    setEditingVoucher(voucher)
    setVoucherForm({
      headId: String(voucher.headId),
      date: voucher.date,
      amount: String(voucher.amount),
      details: voucher.details,
      attachmentName: voucher.attachmentName,
      attachmentUrl: voucher.attachmentUrl,
    })
    setVoucherFormError(null)
    setVoucherFileError(null)
    setVoucherDialogOpen(true)
  }

  function handleVoucherFile(file: File | null) {
    setVoucherFileError(null)
    if (!file) return
    const validation = validateImageFile(file)
    if (validation) {
      setVoucherFileError(validation)
      return
    }
    const nextUrl = URL.createObjectURL(file)
    setVoucherForm((prev) => {
      if (prev.attachmentUrl?.startsWith("blob:"))
        URL.revokeObjectURL(prev.attachmentUrl)
      return { ...prev, attachmentName: file.name, attachmentUrl: nextUrl }
    })
  }

  function removeVoucherAttachment() {
    setVoucherForm((prev) => {
      if (prev.attachmentUrl?.startsWith("blob:"))
        URL.revokeObjectURL(prev.attachmentUrl)
      return { ...prev, attachmentName: null, attachmentUrl: null }
    })
    setVoucherFileError(null)
  }

  function closeVoucherDialog() {
    // if we created a blob for a new/edited form and cancel, revoke it when it isn't the saved one
    setVoucherDialogOpen(false)
    setVoucherForm((prev) => {
      const savedUrl = editingVoucher?.attachmentUrl ?? null
      if (
        prev.attachmentUrl?.startsWith("blob:") &&
        prev.attachmentUrl !== savedUrl
      ) {
        URL.revokeObjectURL(prev.attachmentUrl)
      }
      return prev
    })
  }

  function submitVoucher() {
    const headId = Number(voucherForm.headId)
    const amount = Number(voucherForm.amount)
    const details = voucherForm.details.trim()
    const date = voucherForm.date

    if (!Number.isInteger(headId) || !headById.has(headId)) {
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

    if (editingVoucher) {
      // revoke old blob if replaced
      if (
        editingVoucher.attachmentUrl?.startsWith("blob:") &&
        editingVoucher.attachmentUrl !== voucherForm.attachmentUrl
      ) {
        URL.revokeObjectURL(editingVoucher.attachmentUrl)
      }
      setVouchers((prev) =>
        prev.map((v) =>
          v.id === editingVoucher.id
            ? {
                ...v,
                headId,
                date,
                amount: Math.round(amount),
                details,
                attachmentName: voucherForm.attachmentName,
                attachmentUrl: voucherForm.attachmentUrl,
              }
            : v
        )
      )
      setNotice({ tone: "success", message: "Expense voucher was updated." })
    } else {
      setVouchers((prev) => [
        {
          id: nextVoucherId++,
          headId,
          date,
          amount: Math.round(amount),
          details,
          attachmentName: voucherForm.attachmentName,
          attachmentUrl: voucherForm.attachmentUrl,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ])
      setNotice({ tone: "success", message: "Expense voucher was added." })
    }
    setVoucherDialogOpen(false)
  }

  function confirmDeleteVoucher() {
    if (!deletingVoucher) return
    if (deletingVoucher.attachmentUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(deletingVoucher.attachmentUrl)
    }
    setVouchers((prev) => prev.filter((v) => v.id !== deletingVoucher.id))
    setNotice({ tone: "success", message: "Expense voucher was deleted." })
    setDeletingVoucher(null)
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
          {headById.get(row.headId)?.title ?? "Unknown"}
        </span>
      ),
    },
    {
      name: "DETAILS",
      minWidth: "260px",
      grow: 2,
      cell: (row) => (
        <p className="line-clamp-2 py-2 text-sm text-(--text-primary)">
          {row.details}
        </p>
      ),
    },
    {
      name: "ATTACHMENT",
      width: "124px",
      cell: (row) =>
        row.attachmentName || row.attachmentUrl ? (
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
                {row.attachmentName || row.attachmentUrl ? (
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
          <p className="text-sm font-semibold text-(--text-primary)">
            {row.title}
          </p>
          <p className="text-xs text-(--text-muted)">
            Created {formatOrderDate(row.createdAt)}
          </p>
        </div>
      ),
    },
    {
      name: "DESCRIPTION",
      minWidth: "280px",
      grow: 2,
      cell: (row) => (
        <p className="line-clamp-2 py-2 text-xs text-(--text-muted)">
          {row.description || "—"}
        </p>
      ),
    },
    {
      name: "VOUCHERS",
      width: "120px",
      cell: (row) => (
        <span className="text-sm font-medium text-(--text-primary) tabular-nums">
          {voucherCountByHead.get(row.id) ?? 0}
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

  const hasVoucherFilters = Boolean(
    voucherSearch || headFilter || fromDate || toDate
  )

  return (
    <div className="min-w-0 space-y-3 p-4 md:p-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">
              Expenses
            </h1>
            <span className="inline-flex items-center rounded-full border border-(--border-light) bg-(--bg-surface-hover) px-2 py-0.5 text-xs font-semibold text-(--text-muted)">
              Preview UI
            </span>
          </div>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Manage expense heads and record daily shop expense vouchers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={
              tab === "vouchers"
                ? filteredVouchers.length === 0
                : filteredHeads.length === 0
            }
            onClick={() =>
              tab === "vouchers"
                ? downloadCsv(
                    "expense-vouchers.csv",
                    ["ID", "Head", "Date", "Amount", "Details", "Attachment", "Created"],
                    filteredVouchers.map((voucher) => [
                      voucher.id,
                      heads.find((head) => head.id === voucher.headId)?.title ?? "",
                      voucher.date,
                      voucher.amount,
                      voucher.details,
                      voucher.attachmentName ?? "",
                      voucher.createdAt,
                    ]),
                  )
                : downloadCsv(
                    "expense-heads.csv",
                    ["ID", "Title", "Description", "Created"],
                    filteredHeads.map((head) => [
                      head.id,
                      head.title,
                      head.description,
                      head.createdAt,
                    ]),
                  )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" /> Export CSV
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
          value={formatTaka(totalAmount)}
          subText={
            hasVoucherFilters
              ? "Filtered voucher total"
              : "All recorded vouchers"
          }
          icon={<Wallet className="size-4" />}
        />
        <DashboardMetricCard
          label="Total Vouchers"
          value={String(filteredVouchers.length)}
          subText={
            hasVoucherFilters
              ? "Matching current filters"
              : "All expense vouchers"
          }
          icon={<ReceiptText className="size-4" />}
        />
        <DashboardMetricCard
          label="Expense Heads"
          value={String(heads.length)}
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
                {heads.map((h) => (
                  <option key={h.id} value={String(h.id)}>
                    {h.title}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs text-(--text-primary) outline-none focus:border-(--primary)"
                aria-label="From date"
              />
              <input
                type="date"
                value={toDate}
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

            <DataTable
              columns={voucherColumns}
              data={filteredVouchers}
              customStyles={adminDataTableStyles}
              pagination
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

            <DataTable
              columns={headColumns}
              data={filteredHeads}
              customStyles={adminDataTableStyles}
              pagination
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
          </>
        )}
      </section>

      {/* Expense Head dialog (exactly 2 fields) */}
      {headDialogOpen ? (
        <DialogShell
          title={editingHead ? "Edit Expense Head" : "Add Expense Head"}
          icon={<FileText className="size-4" />}
          onClose={() => setHeadDialogOpen(false)}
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
                onChange={(e) =>
                  setHeadForm((p) => ({ ...p, title: e.target.value }))
                }
                maxLength={120}
                placeholder="e.g. Rent"
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                Description
              </label>
              <textarea
                rows={3}
                value={headForm.description}
                onChange={(e) =>
                  setHeadForm((p) => ({ ...p, description: e.target.value }))
                }
                maxLength={500}
                placeholder="Short description (optional)"
                className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm outline-none focus:border-(--primary)"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
            <button
              type="button"
              onClick={() => setHeadDialogOpen(false)}
              className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitHead}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white hover:bg-(--primary-hover)"
            >
              {editingHead ? "Save Changes" : "Create Head"}
            </button>
          </div>
        </DialogShell>
      ) : null}

      {/* Voucher dialog */}
      {voucherDialogOpen ? (
        <DialogShell
          title={
            editingVoucher ? "Edit Expense Voucher" : "Add Expense Voucher"
          }
          icon={<ReceiptText className="size-4" />}
          onClose={closeVoucherDialog}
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
                onChange={(e) =>
                  setVoucherForm((p) => ({ ...p, headId: e.target.value }))
                }
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
              >
                <option value="">Select an expense head</option>
                {heads.map((h) => (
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
                  onChange={(e) =>
                    setVoucherForm((p) => ({ ...p, date: e.target.value }))
                  }
                  className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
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
                  onChange={(e) =>
                    setVoucherForm((p) => ({ ...p, amount: e.target.value }))
                  }
                  placeholder="0.00"
                  className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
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
                onChange={(e) =>
                  setVoucherForm((p) => ({ ...p, details: e.target.value }))
                }
                maxLength={500}
                placeholder="What was this expense for?"
                className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm outline-none focus:border-(--primary)"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                Attachment{" "}
                <span className="text-xs font-normal text-(--text-muted)">
                  (optional)
                </span>
              </label>
              <input
                type="file"
                accept={IMAGE_ACCEPT_ATTRIBUTE}
                onChange={(e) => {
                  handleVoucherFile(e.target.files?.[0] ?? null)
                  e.currentTarget.value = ""
                }}
                className="block w-full text-xs text-(--text-muted) file:mr-3 file:h-8 file:rounded-md file:border file:border-(--border-light) file:bg-(--bg-surface) file:px-3 file:text-xs file:font-medium file:text-(--text-primary) hover:file:bg-(--bg-surface-hover)"
              />
              {voucherFileError ? (
                <p className="mt-1 text-xs text-red-600">{voucherFileError}</p>
              ) : null}
              {voucherForm.attachmentName || voucherForm.attachmentUrl ? (
                <div className="mt-2 flex items-center gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-2">
                  {isImageAttachment(
                    voucherForm.attachmentName,
                    voucherForm.attachmentUrl
                  ) && voucherForm.attachmentUrl ? (
                    <img
                      src={voucherForm.attachmentUrl}
                      alt={voucherForm.attachmentName ?? "Attachment preview"}
                      className="size-12 rounded border border-(--border-light) object-cover"
                    />
                  ) : (
                    <span className="flex size-12 items-center justify-center rounded border border-(--border-light) bg-(--bg-surface)">
                      <FileText className="size-5 text-(--text-muted)" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-(--text-primary)">
                      {voucherForm.attachmentName ?? "Attachment"}
                    </p>
                    <p className="text-xs text-(--text-muted)">
                      Local preview (not uploaded)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={removeVoucherAttachment}
                    className="h-7 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  >
                    Remove
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
            <button
              type="button"
              onClick={closeVoucherDialog}
              className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitVoucher}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white hover:bg-(--primary-hover)"
            >
              {editingVoucher ? "Save Changes" : "Create Voucher"}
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
              <p className="text-xs font-semibold text-(--text-muted)">
                DETAILS
              </p>
              <p className="mt-1 text-sm text-(--text-primary)">
                {previewVoucher.details}
              </p>
              <p className="mt-2 text-xs text-(--text-muted) tabular-nums">
                {formatDateOnly(previewVoucher.date)} ·{" "}
                {formatTaka(previewVoucher.amount)}
              </p>
            </div>
            {previewVoucher.attachmentUrl &&
            isImageAttachment(
              previewVoucher.attachmentName,
              previewVoucher.attachmentUrl
            ) ? (
              <img
                src={previewVoucher.attachmentUrl}
                alt={previewVoucher.attachmentName ?? "Voucher attachment"}
                className="max-h-96 w-full rounded-md border border-(--border-light) object-contain"
              />
            ) : (
              <div className="flex items-center gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-4">
                <FileText className="size-5 text-(--text-muted)" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-(--text-primary)">
                    {previewVoucher.attachmentName ?? "No attachment file"}
                  </p>
                  <p className="text-xs text-(--text-muted)">
                    {previewVoucher.attachmentUrl
                      ? "Preview not available for this file type."
                      : "This voucher has no uploaded attachment."}
                  </p>
                </div>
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
            Are you sure you want to delete{" "}
            <strong>{deletingHead?.title}</strong>? This action cannot be
            undone.
          </>
        }
        notice={
          deletingHead && (voucherCountByHead.get(deletingHead.id) ?? 0) > 0 ? (
            <div className="flex items-start gap-2 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg)/50 p-2.5 text-xs text-(--status-pending-text)">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                This head has {voucherCountByHead.get(deletingHead.id) ?? 0}{" "}
                linked voucher
                {(voucherCountByHead.get(deletingHead.id) ?? 0) === 1
                  ? ""
                  : "s"}
                . Delete or reassign them first.
              </span>
            </div>
          ) : null
        }
        confirmLabel="Delete Head"
        errorMessage={deleteHeadError}
        onCancel={() => {
          setDeletingHead(null)
          setDeleteHeadError(null)
        }}
        onConfirm={confirmDeleteHead}
      />

      <ConfirmationDialog
        open={deletingVoucher !== null}
        variant="danger"
        icon={Trash2}
        title="Delete Expense Voucher?"
        description="Are you sure you want to delete this expense voucher? This action cannot be undone."
        confirmLabel="Delete Voucher"
        onCancel={() => setDeletingVoucher(null)}
        onConfirm={confirmDeleteVoucher}
      />
    </div>
  )
}
