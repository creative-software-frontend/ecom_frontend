import { CalendarDays, Search, X } from "lucide-react"
import type {
  AuditDatePreset,
  AuditFilterShop,
  AuditFilterUser,
} from "../../types/superAdmin"

type AuditToolbarProps = {
  search: string
  onSearchChange: (value: string) => void
  action: string
  onActionChange: (value: string) => void
  actions: string[]
  user: number | null
  onUserChange: (value: number | null) => void
  users: AuditFilterUser[]
  shop: number | null
  onShopChange: (value: number | null) => void
  shops: AuditFilterShop[]
  datePreset: AuditDatePreset
  onDatePresetChange: (value: AuditDatePreset) => void
  customFrom: string
  customTo: string
  onCustomFromChange: (value: string) => void
  onCustomToChange: (value: string) => void
  totalCount: number
  optionsLoading: boolean
  onClearFilters: () => void
  hasActiveFilters: boolean
}

const selectClassName =
  "h-9 max-w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-primary"

function formatAction(action: string): string {
  return action
    .replaceAll(".", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

const dateOptions: { value: AuditDatePreset; label: string }[] = [
  { value: "24h", label: "Last 24 Hours" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "365d", label: "Last 365 Days" },
  { value: "all", label: "All Time" },
  { value: "custom", label: "Custom Range" },
]

export function AuditToolbar({
  search,
  onSearchChange,
  action,
  onActionChange,
  actions,
  user,
  onUserChange,
  users,
  shop,
  onShopChange,
  shops,
  datePreset,
  onDatePresetChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  totalCount,
  optionsLoading,
  onClearFilters,
  hasActiveFilters,
}: AuditToolbarProps) {
  return (
    <div className="space-y-3 border-b border-(--border-light) px-4 py-3">
      {/* Top Row: Search & Main Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-80">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-(--text-muted)" />
          <input
            type="search"
            placeholder="Search events, entity IDs, IP addresses"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-9 text-sm text-(--text-primary) transition-all outline-none focus:border-primary focus:ring-2 focus:ring-(--primary)/20"
          />
        </div>
        <select
          value={action}
          onChange={(e) => onActionChange(e.target.value)}
          className={selectClassName}
          aria-label="Filter by action"
        >
          <option value="all">All Actions</option>
          {actions.map((item) => (
            <option key={item} value={item}>
              {formatAction(item)}
            </option>
          ))}
        </select>
        <select
          value={user ?? "all"}
          onChange={(e) =>
            onUserChange(e.target.value === "all" ? null : Number(e.target.value))
          }
          className={selectClassName}
          aria-label="Filter by user"
          disabled={optionsLoading && users.length === 0}
        >
          <option value="all">All Users</option>
          {users.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.shopName ?? "Platform"})
            </option>
          ))}
        </select>
        <select
          value={shop ?? "all"}
          onChange={(e) =>
            onShopChange(e.target.value === "all" ? null : Number(e.target.value))
          }
          className={selectClassName}
          aria-label="Filter by shop"
          disabled={optionsLoading && shops.length === 0}
        >
          <option value="all">All Shops</option>
          {shops.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select
          value={datePreset}
          onChange={(e) => onDatePresetChange(e.target.value as AuditDatePreset)}
          className={selectClassName}
          aria-label="Filter by date range"
        >
          {dateOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {/* Custom date range */}
      {datePreset === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-8 items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs text-(--text-primary)">
            <CalendarDays
              className="size-3.5 shrink-0 text-(--text-muted)"
              aria-hidden="true"
            />
            <label className="flex items-center gap-1">
              <span className="text-(--text-muted)">From</span>
              <input
                type="date"
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => onCustomFromChange(e.target.value)}
                className="h-8 bg-transparent text-xs outline-none"
              />
            </label>
            <span className="text-(--text-muted)" aria-hidden="true">
              –
            </span>
            <label className="flex items-center gap-1">
              <span className="text-(--text-muted)">To</span>
              <input
                type="date"
                value={customTo}
                min={customFrom || undefined}
                onChange={(e) => onCustomToChange(e.target.value)}
                className="h-8 bg-transparent text-xs outline-none"
              />
            </label>
          </div>
        </div>
      )}

      {/* Bottom Row: Count & Clear */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs text-(--text-muted)">
          <span>
            Showing{" "}
            <strong className="text-(--text-primary) tabular-nums">
              {totalCount.toLocaleString()}
            </strong>{" "}
            logs recorded
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <X className="size-3" /> Clear Filters
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
