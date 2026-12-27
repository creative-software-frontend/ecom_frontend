import { useState, type FormEvent, type ReactNode } from "react"
import { Link } from "react-router"
import {
  ArrowUpRight,
  CheckCircle2,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react"
import { ConfirmationDialog } from "../../../../components/common/ConfirmationDialog"
import { DialogShell } from "../../../../components/common/DialogShell"
import { EmptyState } from "../../../../components/common/EmptyState"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import {
  formatBdt,
  formatIsoDate,
  formatUsd,
  formatUsdRate,
  usdToBdtRounded,
  type MetaAdCampaign,
  type MetaAdExpense,
  type MetaCreateExpenseInput,
  type MetaExpenseCategory,
  type MetaExpenseCounts,
  type MetaExpenseFilter,
  type MetaExpenseTotals,
} from "../../../../types/metaAds"

type ExpensesTabProps = {
  expenses: MetaAdExpense[]
  counts: MetaExpenseCounts
  totals: MetaExpenseTotals
  usdRate: string
  filter: MetaExpenseFilter
  onFilterChange: (value: MetaExpenseFilter) => void
  campaigns: MetaAdCampaign[]
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  canCreate: boolean
  canDelete: boolean
  canSyncExpenses: boolean
  isSyncing: boolean
  isCreating: boolean
  isDeleting: boolean
  createError: string | null
  actionError: string | null
  actionNotice: string | null
  onCreateExpense: (
    input: MetaCreateExpenseInput,
    onDone?: () => void,
  ) => void
  onSyncOne: (id: number) => void
  onSyncAllPending: () => void
  onDeleteConfirm: (id: number, onDone?: () => void) => void
  onClearDeleteError: () => void
  onOpenSettings: () => void
}

type CreateForm = {
  expenseDate: string
  campaignId: string
  campaignName: string
  description: string
  amountUsd: string
  category: MetaExpenseCategory
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10)
}

const CATEGORY_OPTIONS: { value: MetaExpenseCategory; label: string }[] = [
  { value: "ads_spend", label: "Ads spend" },
  { value: "boost", label: "Post boost" },
  { value: "creative", label: "Creative production" },
]

const FILTERS: { key: MetaExpenseFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending Sync" },
  { key: "synced", label: "Synced" },
]

const inputClassName =
  "h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"

const SYNC_PERMISSION_NOTE =
  "Requires both marketing update and expenses create permissions to sync vouchers."

type SummaryCardProps = {
  label: string
  primary: string
  secondary: string
  action?: ReactNode
}

function SummaryCard({ label, primary, secondary, action }: SummaryCardProps) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-(--text-muted)">{label}</p>
        {action}
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums text-(--text-primary)">
        {primary}
      </p>
      <p className="mt-1 text-xs tabular-nums text-(--text-muted)">{secondary}</p>
    </div>
  )
}

export function ExpensesTab({
  expenses,
  counts,
  totals,
  usdRate,
  filter,
  onFilterChange,
  campaigns,
  isLoading,
  errorMessage,
  onRetry,
  canCreate,
  canDelete,
  canSyncExpenses,
  isSyncing,
  isCreating,
  isDeleting,
  createError,
  actionError,
  actionNotice,
  onCreateExpense,
  onSyncOne,
  onSyncAllPending,
  onDeleteConfirm,
  onClearDeleteError,
  onOpenSettings,
}: ExpensesTabProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [form, setForm] = useState<CreateForm>({
    expenseDate: todayUtc(),
    campaignId: "",
    campaignName: "",
    description: "",
    amountUsd: "0.00",
    category: "ads_spend",
  })
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [deleteExpenseId, setDeleteExpenseId] = useState<number | null>(null)

  const pendingDeleteExpense =
    expenses.find((entry) => entry.id === deleteExpenseId) ?? null

  const openCreate = () => {
    setForm({
      expenseDate: todayUtc(),
      campaignId: "",
      campaignName: "",
      description: "",
      amountUsd: "0.00",
      category: "ads_spend",
    })
    setFormErrors({})
    setIsCreateOpen(true)
  }

  const closeCreate = () => {
    setIsCreateOpen(false)
    setFormErrors({})
  }

  const handleCampaignChange = (value: string) => {
    const selected = campaigns.find((campaign) => String(campaign.id) === value)
    setForm((current) => ({
      ...current,
      campaignId: value,
      campaignName: selected ? selected.name : current.campaignName,
    }))
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors: Record<string, string> = {}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.expenseDate)) {
      errors.expenseDate = "Use YYYY-MM-DD date format."
    }
    const campaignName = form.campaignName.trim()
    if (!campaignName) errors.campaignName = "Campaign name is required."
    else if (campaignName.length > 200)
      errors.campaignName = "Campaign name must be 200 characters or fewer."

    const description = form.description.trim()
    if (description.length > 300)
      errors.description = "Description must be 300 characters or fewer."

    const amountRaw = form.amountUsd.trim()
    let amountUsd = ""
    if (!/^\d+(\.\d{1,2})?$/.test(amountRaw)) {
      errors.amountUsd =
        "Enter a positive amount with up to 2 decimal places."
    } else {
      const [whole, fraction = ""] = amountRaw.split(".")
      const scaled = BigInt(whole + fraction.padEnd(2, "0").slice(0, 2))
      if (scaled < 1n) {
        errors.amountUsd = "Amount must be at least 0.01."
      } else if (scaled > 1000000000n) {
        errors.amountUsd = "Amount is above the allowed maximum."
      } else {
        amountUsd = `${whole}.${fraction.padEnd(2, "0").slice(0, 2)}`
      }
    }

    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    const input: MetaCreateExpenseInput = {
      expenseDate: form.expenseDate,
      campaignName,
      amountUsd,
      category: form.category,
    }
    if (form.campaignId) input.campaignId = Number(form.campaignId)
    if (description) input.description = description

    onCreateExpense(input, closeCreate)
  }

  return (
    <div className="space-y-4">
      <section
        aria-label="Expense summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <SummaryCard
          label="Total Ad Spend"
          primary={formatUsd(totals.totalUsd)}
          secondary={formatBdt(totals.totalBdt)}
        />
        <SummaryCard
          label="Pending Expense Sync"
          primary={formatBdt(totals.pendingBdt)}
          secondary={`${totals.pendingCount} pending ${totals.pendingCount === 1 ? "entry" : "entries"}`}
        />
        <SummaryCard
          label="Synced to Shop Expenses"
          primary={formatBdt(totals.syncedBdt)}
          secondary={`${totals.syncedCount} synced ${totals.syncedCount === 1 ? "entry" : "entries"}`}
        />
        <SummaryCard
          label="Exchange Rate"
          primary={`1 USD = ৳${formatUsdRate(usdRate)}`}
          secondary="Used for all BDT conversions"
          action={
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-xs font-medium text-(--primary) hover:underline"
            >
              Edit in Settings
            </button>
          }
        />
      </section>

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--border-light) p-3">
          <div className="flex flex-wrap items-center gap-2" aria-label="Expense status filter">
            {FILTERS.map((item) => {
              const active = filter === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onFilterChange(item.key)}
                  className={[
                    "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                    active
                      ? "bg-(--primary) text-(--primary-foreground)"
                      : "border border-(--border-light) bg-(--bg-surface) text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)",
                  ].join(" ")}
                >
                  {item.label}
                  <span className="tabular-nums">({counts[item.key]})</span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/shop/expenses"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              Open Shop Expenses
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              disabled={!canSyncExpenses || isSyncing || totals.pendingCount === 0}
              onClick={() => {
                onClearDeleteError()
                onSyncAllPending()
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              {isSyncing ? "Syncing..." : "Sync pending to Shop Expenses"}
            </button>
            {canCreate ? (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add Expense
              </button>
            ) : null}
          </div>
        </div>

        {!canSyncExpenses ? (
          <div className="border-b border-(--border-light) bg-(--status-pending-bg)/40 px-3 py-2 text-xs text-(--status-pending-text)">
            {SYNC_PERMISSION_NOTE}
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="border-b border-(--border-light) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
          >
            {actionError}
          </div>
        ) : null}

        {actionNotice ? (
          <div className="border-b border-(--border-light) bg-(--bg-app) px-3 py-2">
            <p
              className="inline-flex items-center gap-2 text-xs text-(--status-delivered-text)"
              role="status"
              aria-live="polite"
            >
              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{actionNotice}</span>
            </p>
          </div>
        ) : null}

        {isLoading ? (
          <LoadingState className="p-10">
            <p className="text-sm text-(--text-muted)">Loading expenses...</p>
          </LoadingState>
        ) : errorMessage ? (
          <ErrorState
            className="p-10"
            message={errorMessage}
            onRetry={onRetry}
            messageClassName="text-sm text-(--status-cancelled-text)"
            buttonClassName="mt-3 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            role="alert"
          />
        ) : expenses.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title="No expenses found"
              description="No expense entries match this status filter."
              action={
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onFilterChange("all")}
                    className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    Show all
                  </button>
                  {canCreate ? (
                    <button
                      type="button"
                      onClick={openCreate}
                      className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
                    >
                      Add Expense
                    </button>
                  ) : null}
                </div>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] text-left text-xs">
              <thead className="bg-(--bg-table-header) text-(--text-muted)">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-medium">Date</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Campaign</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">USD Spend</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">BDT Amount</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((entry) => {
                  const bdtAmount =
                    entry.amountBdt ??
                    String(usdToBdtRounded(entry.amountUsd, usdRate))
                  return (
                    <tr key={entry.id} className="border-t border-(--border-light)">
                      <td className="px-3 py-2.5 tabular-nums text-(--text-primary)">
                        {formatIsoDate(entry.expenseDate)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="text-sm font-medium text-(--text-primary)">
                          {entry.campaignName}
                        </p>
                        <p className="mt-0.5 text-xs text-(--text-muted)">
                          {entry.description || entry.category}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 font-medium tabular-nums text-(--text-primary)">
                        {formatUsd(entry.amountUsd)}
                      </td>
                      <td className="px-3 py-2.5 font-medium tabular-nums text-(--text-primary)">
                        {formatBdt(bdtAmount)}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge
                          variant={entry.status === "synced" ? "success" : "warning"}
                          label={entry.status === "synced" ? "Synced" : "Pending Sync"}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {entry.status === "pending" ? (
                            <button
                              type="button"
                              disabled={!canSyncExpenses || isSyncing}
                              title={
                                canSyncExpenses
                                  ? "Sync this expense to Shop Expenses"
                                  : SYNC_PERMISSION_NOTE
                              }
                              onClick={() => {
                                onClearDeleteError()
                                onSyncOne(entry.id)
                              }}
                              className="inline-flex h-7 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Sync
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              disabled={entry.status === "synced" || isDeleting}
                              title={
                                entry.status === "synced"
                                  ? "Synced expenses cannot be deleted."
                                  : "Delete pending expense"
                              }
                              onClick={() => {
                                onClearDeleteError()
                                setDeleteExpenseId(entry.id)
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Trash2 className="size-3" aria-hidden="true" />
                              Delete
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-muted)">
          Showing{" "}
          <span className="font-medium tabular-nums text-(--text-primary)">
            {expenses.length}
          </span>{" "}
          expense entries.
        </div>
      </div>

      <ConfirmationDialog
        open={deleteExpenseId !== null}
        title="Delete this expense?"
        description={
          pendingDeleteExpense
            ? `Delete the "${pendingDeleteExpense.campaignName}" expense (${formatUsd(pendingDeleteExpense.amountUsd)})? This cannot be undone.`
            : "This expense will be deleted."
        }
        confirmLabel="Delete expense"
        cancelLabel="Cancel"
        variant="danger"
        icon={Trash2}
        isPending={isDeleting}
        errorMessage={actionError}
        onCancel={() => {
          onClearDeleteError()
          setDeleteExpenseId(null)
        }}
        onConfirm={() => {
          if (deleteExpenseId !== null) {
            onClearDeleteError()
            onDeleteConfirm(deleteExpenseId, () => setDeleteExpenseId(null))
          }
        }}
      />

      {isCreateOpen ? (
        <DialogShell
          title="Add Expense"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Record a Meta ad expense pending sync to Shop Expenses.
            </p>
          }
          titleId="meta-create-expense-title"
          onClose={closeCreate}
        >
          <form onSubmit={handleSubmit} noValidate>
            <div className="max-h-[70vh] space-y-3 overflow-y-auto px-5 py-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Expense Date *
                  </span>
                  <input
                    type="date"
                    value={form.expenseDate}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        expenseDate: event.target.value,
                      }))
                    }
                    className={inputClassName}
                  />
                  {formErrors.expenseDate ? (
                    <span className="text-xs text-(--status-cancelled-text)">
                      {formErrors.expenseDate}
                    </span>
                  ) : null}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Category
                  </span>
                  <select
                    value={form.category}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        category: event.target.value as MetaExpenseCategory,
                      }))
                    }
                    className={inputClassName}
                  >
                    {CATEGORY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Linked Campaign
                </span>
                <select
                  value={form.campaignId}
                  onChange={(event) => handleCampaignChange(event.target.value)}
                  className={inputClassName}
                >
                  <option value="">None</option>
                  {campaigns.map((campaign) => (
                    <option key={campaign.id} value={String(campaign.id)}>
                      {campaign.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Campaign Name *
                </span>
                <input
                  type="text"
                  value={form.campaignName}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      campaignName: event.target.value,
                    }))
                  }
                  maxLength={200}
                  className={inputClassName}
                />
                {formErrors.campaignName ? (
                  <span className="text-xs text-(--status-cancelled-text)">
                    {formErrors.campaignName}
                  </span>
                ) : null}
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Amount (USD) *
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={form.amountUsd}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      amountUsd: event.target.value,
                    }))
                  }
                  className={inputClassName}
                />
                {formErrors.amountUsd ? (
                  <span className="text-xs text-(--status-cancelled-text)">
                    {formErrors.amountUsd}
                  </span>
                ) : null}
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Description
                </span>
                <textarea
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  maxLength={300}
                  rows={2}
                  className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-2 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"
                />
                {formErrors.description ? (
                  <span className="text-xs text-(--status-cancelled-text)">
                    {formErrors.description}
                  </span>
                ) : null}
              </label>

              {createError ? (
                <p
                  role="alert"
                  className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 p-2 text-xs text-(--status-cancelled-text)"
                >
                  {createError}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
              <button
                type="button"
                onClick={closeCreate}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:opacity-50"
              >
                {isCreating ? "Saving..." : "Add expense"}
              </button>
            </div>
          </form>
        </DialogShell>
      ) : null}
    </div>
  )
}
