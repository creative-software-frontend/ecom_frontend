import { useState } from "react"
import { RefreshCw } from "lucide-react"
import { EmptyState } from "../../../common/EmptyState"
import { InlineNotice } from "../../../common/InlineNotice"
import { StatusBadge } from "../../../common/StatusBadge"
import type { LiveAiCallRow, LiveAiSettings } from "./callCenterMock"
import { formatBdtAmount, formatDuration } from "./callCenterMock"

type LiveAiSectionProps = {
  showSample: boolean
  settings: LiveAiSettings
  onSettingsChange: (settings: LiveAiSettings) => void
  calls: LiveAiCallRow[]
}

type NoticeState = { variant: "success" | "error"; message: string } | null

function outcomeVariant(outcome: LiveAiCallRow["outcome"]): "success" | "info" | "danger" {
  if (outcome === "completed") return "success"
  if (outcome === "active") return "info"
  return "danger"
}

function outcomeLabel(outcome: LiveAiCallRow["outcome"]): string {
  if (outcome === "completed") return "Completed"
  if (outcome === "active") return "Active"
  return "Failed"
}

export function LiveAiSection({ showSample, settings, onSettingsChange, calls }: LiveAiSectionProps) {
  const [draft, setDraft] = useState<LiveAiSettings>(settings)
  const [notice, setNotice] = useState<NoticeState>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const rows = showSample ? calls : []

  const handleSave = () => {
    const maxDiscountPct = Math.min(50, Math.max(0, Math.round(draft.maxDiscountPct)))
    const next: LiveAiSettings = {
      ...draft,
      maxDiscountPct,
      extraNotes: draft.extraNotes.trim(),
    }
    setDraft(next)
    onSettingsChange(next)
    setNotice({ variant: "success", message: "Live AI settings saved locally. No backend API was called." })
  }

  const handleRefresh = () => {
    setRefreshKey((value) => value + 1)
    setNotice({ variant: "success", message: "Preview refreshed. Showing current mock Live AI call data." })
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <InlineNotice
          variant={notice.variant}
          message={notice.message}
          onDismiss={() => setNotice(null)}
          dismissLabel="Dismiss notice"
          className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
            notice.variant === "success"
              ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 text-(--status-delivered-text)"
              : "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 text-(--status-cancelled-text)"
          }`}
          dismissClassName="shrink-0 text-xs font-medium underline underline-offset-2"
        />
      ) : null}

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-(--text-primary)">Live AI Call</h2>
              <StatusBadge
                variant={draft.enabled ? "success" : "inactive"}
                label={draft.enabled ? "Preview" : "Disabled"}
              />
            </div>
            <p className="mt-1 text-xs text-(--text-muted)">
              Let an AI agent handle live customer calls with a controlled discount limit. UI preview only.
            </p>
          </div>

          <div className="flex items-start gap-3">
            <label className={`flex items-start gap-3 ${!draft.adminUnlocked ? "opacity-70" : ""}`}>
              <button
                type="button"
                role="switch"
                aria-checked={draft.enabled}
                aria-label="Enable Live AI Call"
                disabled={!draft.adminUnlocked}
                onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  draft.enabled
                    ? "border-(--primary) bg-(--primary)"
                    : "border-(--border-light) bg-(--bg-surface-hover)"
                } ${!draft.adminUnlocked ? "cursor-not-allowed" : "cursor-pointer"}`}
              >
                <span
                  className={`inline-block size-4 rounded-full bg-(--bg-surface) transition-transform ${
                    draft.enabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-(--text-primary)">Enable Live AI Call</span>
                <span className="mt-0.5 block text-xs text-(--text-muted)">Turn on when the feature is unlocked for this store.</span>
              </span>
            </label>
          </div>
        </div>

        {!draft.adminUnlocked ? (
          <div className="mt-4 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg)/40 px-3 py-2 text-xs text-(--status-pending-text)">
            This feature is locked until enabled by Platform Super Admin.
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Max Discount (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              value={draft.maxDiscountPct}
              onChange={(e) => {
                const next = Number(e.target.value)
                if (Number.isNaN(next)) return
                setDraft((prev) => ({ ...prev, maxDiscountPct: Math.min(50, Math.max(0, next)) }))
              }}
              className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
            />
            <p className="mt-1.5 text-xs text-(--text-muted)">
              0 means no discount. The AI will never exceed this cap.
            </p>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Extra notes for the AI (optional)</span>
            <textarea
              value={draft.extraNotes}
              onChange={(e) => setDraft((prev) => ({ ...prev, extraNotes: e.target.value }))}
              rows={4}
              placeholder="Example: Delivery within 2-3 days in Dhaka. Confirm COD amount before closing."
              className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
            />
            <p className="mt-1.5 text-xs text-(--text-muted)">
              Add your delivery time, return policy, and COD rules. Product details come automatically from the order.
            </p>
          </label>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex h-10 items-center rounded-md bg-(--primary) px-5 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
          >
            Save
          </button>
        </div>
      </div>

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex flex-col gap-3 border-b border-(--border-light) px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-(--text-primary)">Live Calls</h3>
            <p className="mt-0.5 text-xs text-(--text-muted)">Recent Live AI call activity and outcomes.</p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            <RefreshCw className="size-4 text-(--text-muted)" />
            Refresh
          </button>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title="No live AI calls yet."
            description="When Live AI calls are enabled and connected, call summaries will appear here."
            className="flex flex-col items-center justify-center px-6 py-12 text-center"
            titleClassName="text-sm font-semibold text-(--text-primary)"
            descriptionClassName="mt-1 max-w-sm text-xs text-(--text-muted)"
          />
        ) : (
          <div className="overflow-x-auto" key={refreshKey}>
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-(--border-light) bg-(--bg-app) text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Discount Offered</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--border-light)">
                {rows.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium text-(--text-primary)">{row.orderNumber}</div>
                      <div className="mt-0.5 text-xs text-(--text-muted) tabular-nums">{row.createdAt}</div>
                    </td>
                    <td className="px-4 py-3 text-(--text-primary)">{row.customerName}</td>
                    <td className="px-4 py-3 text-(--text-muted) tabular-nums">{formatDuration(row.durationSec)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={outcomeVariant(row.outcome)} label={outcomeLabel(row.outcome)} />
                    </td>
                    <td className="px-4 py-3 text-(--text-muted) tabular-nums">{row.discountOfferedPct}%</td>
                    <td className="px-4 py-3 text-(--text-muted)">
                      <p className="max-w-md leading-relaxed">{row.summary}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-(--text-primary) tabular-nums">
                      {formatBdtAmount(row.costBdt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
