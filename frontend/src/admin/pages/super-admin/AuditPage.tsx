import { useMemo, useState } from "react"
import { Download, Settings2 } from "lucide-react"
import {
  useAdminAuditLogs,
  useAdminAuditOptions,
} from "../../hooks/useAdminUsers"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { AuditMetricsCards } from "../../components/super-admin/AuditMetricsCards"
import { AuditToolbar } from "../../components/super-admin/AuditToolbar"
import { AuditTable } from "../../components/super-admin/AuditTable"
import type { AuditCategory, AuditDatePreset } from "../../types/superAdmin"
import { downloadCsv } from "../../lib/csvExport"

const TABS: { value: AuditCategory; label: string }[] = [
  { value: "shop", label: "Shop Activities" },
  { value: "user", label: "User Activities" },
  { value: "all", label: "All Activities" },
]

const PRESET_DURATION_MS: Record<"24h" | "7d" | "30d" | "365d", number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
  "365d": 365 * 24 * 60 * 60 * 1000,
}

export default function AuditPage() {
  const [tab, setTab] = useState<AuditCategory>("all")
  const [search, setSearch] = useState("")
  const [action, setAction] = useState("all")
  const [userId, setUserId] = useState<number | null>(null)
  const [shopId, setShopId] = useState<number | null>(null)
  const [datePreset, setDatePreset] = useState<AuditDatePreset>("all")
  const [customFrom, setCustomFrom] = useState("")
  const [customTo, setCustomTo] = useState("")
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [paginationReset, setPaginationReset] = useState(false)

  function resetAuditPage() {
    setPage(1)
    setPaginationReset((reset) => !reset)
  }

  // ফ্লিকার এড়াতে debounce
  const debouncedSearch = useDebouncedValue(search, 300)

  const { data: filterOptions, isLoading: optionsLoading } =
    useAdminAuditOptions()

  // Preset timestamps are computed only when the preset (or custom dates)
  // change and floored to the minute, so re-renders never produce a new
  // query key / refetch loop.
  const { dateFrom, dateTo } = useMemo(() => {
    if (datePreset === "custom") {
      return {
        dateFrom: customFrom || undefined,
        dateTo: customTo || undefined,
      }
    }
    if (datePreset === "all") {
      return { dateFrom: undefined, dateTo: undefined }
    }
    const now = new Date()
    now.setSeconds(0, 0)
    return {
      dateFrom: new Date(
        now.getTime() - PRESET_DURATION_MS[datePreset],
      ).toISOString(),
      dateTo: undefined,
    }
  }, [datePreset, customFrom, customTo])

  const { data, isLoading } = useAdminAuditLogs({
    page,
    limit,
    category: tab,
    q: debouncedSearch.trim() || undefined,
    action: action !== "all" ? action : undefined,
    userId: userId ?? undefined,
    shopId: shopId ?? undefined,
    dateFrom,
    dateTo,
  })

  const hasActiveFilters =
    search.trim() !== "" ||
    action !== "all" ||
    userId !== null ||
    shopId !== null ||
    datePreset !== "all" ||
    customFrom !== "" ||
    customTo !== ""

  function clearFilters() {
    setSearch("")
    setAction("all")
    setUserId(null)
    setShopId(null)
    setDatePreset("all")
    setCustomFrom("")
    setCustomTo("")
    resetAuditPage()
  }

  return (
    <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">
              Audit Logs
            </h1>
            <span className="rounded bg-(--bg-table-header) px-2 py-0.5 text-xs font-medium text-(--text-muted) tabular-nums">
              {(data?.total ?? 0).toLocaleString()} matching events
            </span>
          </div>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Track all user actions, mutations, system operations, and security
            assertions across the platform.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)">
            <Settings2 className="size-4" /> Log Settings
          </button>
          <button
            type="button"
            disabled={(data?.items.length ?? 0) === 0}
            onClick={() =>
              downloadCsv(
                "audit-logs.csv",
                ["ID", "Action", "Entity Type", "Entity ID", "User", "User Email", "Shop", "Created"],
                (data?.items ?? []).map((log) => [
                  log.id,
                  log.action,
                  log.entityType ?? "",
                  log.entityId ?? "",
                  log.user.name,
                  log.user.email,
                  log.shop?.name ?? "",
                  log.createdAt,
                ]),
              )
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-medium text-white hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* Metrics */}
      <AuditMetricsCards counts={data?.tabCounts} total={data?.total ?? 0} />

      {/* Main Content */}
      <section className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
        {/* Activity tabs */}
        <div className="border-b border-(--border-light) px-4 py-3">
          <div
            role="tablist"
            aria-label="Audit activity type"
            className="inline-flex rounded-md border border-(--border-light) bg-(--bg-surface) p-1"
          >
            {TABS.map((item) => {
              const isActive = tab === item.value
              const count = data?.tabCounts?.[item.value] ?? 0
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setTab(item.value)
                    resetAuditPage()
                  }}
                  className={`inline-flex items-center gap-2 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-(--primary) text-white"
                      : "text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                  }`}
                >
                  {item.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-(--bg-table-header) text-(--text-muted)"
                    }`}
                  >
                    {count.toLocaleString()}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <AuditToolbar
          search={search}
          onSearchChange={(v) => {
            setSearch(v)
            resetAuditPage()
          }}
          action={action}
          onActionChange={(v) => {
            setAction(v)
            resetAuditPage()
          }}
          actions={filterOptions?.actions ?? []}
          user={userId}
          onUserChange={(v) => {
            setUserId(v)
            resetAuditPage()
          }}
          users={filterOptions?.users ?? []}
          shop={shopId}
          onShopChange={(v) => {
            setShopId(v)
            resetAuditPage()
          }}
          shops={filterOptions?.shops ?? []}
          datePreset={datePreset}
          onDatePresetChange={(v) => {
            setDatePreset(v)
            resetAuditPage()
          }}
          customFrom={customFrom}
          customTo={customTo}
          onCustomFromChange={(v) => {
            setCustomFrom(v)
            resetAuditPage()
          }}
          onCustomToChange={(v) => {
            setCustomTo(v)
            resetAuditPage()
          }}
          totalCount={data?.total || 0}
          optionsLoading={optionsLoading}
          onClearFilters={clearFilters}
          hasActiveFilters={hasActiveFilters}
        />
        <AuditTable
          items={data?.items || []}
          isLoading={isLoading}
          limit={limit}
          total={data?.total || 0}
          paginationReset={paginationReset}
          onChangePage={setPage}
          onChangeRowsPerPage={(l) => {
            setLimit(l)
            resetAuditPage()
          }}
        />
      </section>
    </div>
  )
}
