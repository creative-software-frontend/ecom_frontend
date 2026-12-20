import { useMemo, useState } from "react"
import { Link } from "react-router"
import { ArrowUpRight, CheckCircle2, RefreshCw } from "lucide-react"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import {
  formatBdt,
  formatDate,
  formatUsd,
  usdToBdt,
  type MetaExpenseEntry,
} from "./metaAdsMock"

type ExpenseFilter = "all" | "pending" | "synced"

type ExpensesTabProps = {
  expenses: MetaExpenseEntry[]
  usdRate: number
  onSyncOne: (id: string) => void
  onSyncAllPending: () => void
  onOpenSettings: () => void
}

const FILTERS: { key: ExpenseFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending Sync" },
  { key: "synced", label: "Synced" },
]

type SummaryCardProps = {
  label: string
  primary: string
  secondary: string
  action?: React.ReactNode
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
  usdRate,
  onSyncOne,
  onSyncAllPending,
  onOpenSettings,
}: ExpensesTabProps) {
  const [filter, setFilter] = useState<ExpenseFilter>("all")
  const [notice, setNotice] = useState<string | null>(null)

  const totals = useMemo(() => {
    const totalUsd = expenses.reduce((sum, entry) => sum + entry.amountUsd, 0)
    const pending = expenses.filter((entry) => entry.status === "pending")
    const synced = expenses.filter((entry) => entry.status === "synced")
    const pendingBdt = pending.reduce(
      (sum, entry) => sum + usdToBdt(entry.amountUsd, usdRate),
      0,
    )
    const syncedBdt = synced.reduce(
      (sum, entry) => sum + usdToBdt(entry.amountUsd, usdRate),
      0,
    )
    return {
      totalUsd,
      totalBdt: usdToBdt(totalUsd, usdRate),
      pendingCount: pending.length,
      pendingBdt,
      syncedCount: synced.length,
      syncedBdt,
    }
  }, [expenses, usdRate])

  const counts = useMemo<Record<ExpenseFilter, number>>(
    () => ({
      all: expenses.length,
      pending: totals.pendingCount,
      synced: totals.syncedCount,
    }),
    [expenses.length, totals.pendingCount, totals.syncedCount],
  )

  const filteredExpenses = useMemo(() => {
    if (filter === "all") return expenses
    return expenses.filter((entry) => entry.status === filter)
  }, [expenses, filter])

  const handleSyncAll = () => {
    if (totals.pendingCount === 0) return
    onSyncAllPending()
    setNotice(
      `${totals.pendingCount} pending expense ${totals.pendingCount === 1 ? "entry was" : "entries were"} marked as synced to Shop Expenses for this preview session.`,
    )
  }

  const handleSyncOne = (id: string, campaignName: string) => {
    onSyncOne(id)
    setNotice(`"${campaignName}" expense was marked as synced for this preview session.`)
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
          primary={`1 USD = ৳${usdRate}`}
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
                  onClick={() => setFilter(item.key)}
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
              onClick={handleSyncAll}
              disabled={totals.pendingCount === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Sync pending to Shop Expenses
            </button>
          </div>
        </div>

        {notice ? (
          <div className="border-b border-(--border-light) bg-(--bg-app) px-3 py-2">
            <p
              className="inline-flex items-center gap-2 text-xs text-(--status-delivered-text)"
              role="status"
              aria-live="polite"
            >
              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{notice}</span>
            </p>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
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
              {filteredExpenses.map((entry) => {
                const bdtAmount = usdToBdt(entry.amountUsd, usdRate)
                return (
                  <tr key={entry.id} className="border-t border-(--border-light)">
                    <td className="px-3 py-2.5 tabular-nums text-(--text-primary)">
                      {formatDate(entry.date)}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="text-sm font-medium text-(--text-primary)">
                        {entry.campaignName}
                      </p>
                      <p className="mt-0.5 text-xs text-(--text-muted)">
                        {entry.description}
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
                      {entry.status === "pending" ? (
                        <button
                          type="button"
                          onClick={() => handleSyncOne(entry.id, entry.campaignName)}
                          className="inline-flex h-7 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                        >
                          Sync
                        </button>
                      ) : (
                        <span className="text-xs text-(--text-muted)">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-muted)">
          Showing <span className="font-medium tabular-nums text-(--text-primary)">{filteredExpenses.length}</span> of{" "}
          <span className="font-medium tabular-nums text-(--text-primary)">{expenses.length}</span> expense entries.
        </div>
      </div>
    </div>
  )
}
