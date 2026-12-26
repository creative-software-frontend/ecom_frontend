import { useEffect, useState } from "react"
import { Check, Copy, Trash2 } from "lucide-react"
import { ConfirmationDialog } from "../../../../components/common/ConfirmationDialog"
import { EmptyState } from "../../../../components/common/EmptyState"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import {
  angleLabel,
  languageLabel,
  modeLabel,
  toneLabel,
  type AiContentItem,
  type AiLibraryCounts,
  type AiLibraryFilter,
} from "../../../../types/aiStudio"

type LibraryTabProps = {
  filter: AiLibraryFilter
  onFilterChange: (filter: AiLibraryFilter) => void
  items: AiContentItem[]
  counts: AiLibraryCounts
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  canDelete: boolean
  isDeleting: boolean
  deleteError: string | null
  onDeleteConfirm: (id: number, onSuccess: () => void) => void
  onGoToWrite: () => void
}

const FILTERS: { key: AiLibraryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "ad_copy", label: "Ad copy" },
  { key: "video_script", label: "Scripts" },
  { key: "hooks", label: "Hooks" },
]

function filterLabel(key: AiLibraryFilter): string {
  const match = FILTERS.find((filter) => filter.key === key)
  return match ? match.label : "All"
}

export function LibraryTab({
  filter,
  onFilterChange,
  items,
  counts,
  isLoading,
  errorMessage,
  onRetry,
  canDelete,
  isDeleting,
  deleteError,
  onDeleteConfirm,
  onGoToWrite,
}: LibraryTabProps) {
  const [pendingDelete, setPendingDelete] = useState<AiContentItem | null>(null)
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [copyErrorId, setCopyErrorId] = useState<number | null>(null)

  useEffect(() => {
    if (!copiedId) return
    const timer = window.setTimeout(() => setCopiedId(null), 1600)
    return () => window.clearTimeout(timer)
  }, [copiedId])

  const handleCopy = async (item: AiContentItem) => {
    const text = `${item.title}\n\n${item.body}`
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(item.id)
      setCopyErrorId(null)
    } catch {
      setCopyErrorId(item.id)
      setCopiedId(null)
    }
  }

  const handleConfirmDelete = () => {
    if (!pendingDelete) return
    onDeleteConfirm(pendingDelete.id, () => setPendingDelete(null))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-(--text-primary)">Saved library</h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Keep your best ad copy, scripts, and hooks in one place.
          </p>
        </div>
        <div className="text-xs text-(--text-muted)">
          <span className="font-medium text-(--text-primary) tabular-nums">{counts.all}</span>{" "}
          saved {counts.all === 1 ? "item" : "items"}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-(--border-light) pb-3">
        {FILTERS.map((item) => {
          const active = filter === item.key
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => onFilterChange(item.key)}
              className={[
                "inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-medium transition-colors",
                active
                  ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
                  : "border-(--border-light) bg-(--bg-surface) text-(--text-primary) hover:bg-(--bg-surface-hover)",
              ].join(" ")}
            >
              <span>{item.label}</span>
              <span className="tabular-nums text-[11px] opacity-80">{counts[item.key]}</span>
            </button>
          )
        })}
      </div>

      {isLoading ? (
        <LoadingState className="rounded-md border border-(--border-light) bg-(--bg-surface) px-6 py-10 text-center text-sm text-(--text-muted)">
          Loading saved library...
        </LoadingState>
      ) : errorMessage ? (
        <ErrorState
          message={errorMessage}
          onRetry={onRetry}
          role="alert"
          className="rounded-md border border-(--border-light) bg-(--bg-surface) px-6 py-10 text-center"
          messageClassName="text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-4 inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
        />
      ) : items.length === 0 ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-6 py-10">
          <EmptyState
            title={filter === "all" ? "Nothing saved yet" : `No ${filterLabel(filter).toLowerCase()} saved`}
            description={
              filter === "all"
                ? 'Press "Save" on any generated result in Write to keep it here.'
                : "Save a result from the Write tab and it will appear in this filter."
            }
            titleClassName="text-sm font-medium text-(--text-primary)"
            descriptionClassName="mx-auto mt-1 max-w-md text-xs text-(--text-muted)"
            className="text-center"
            action={
              <button
                type="button"
                onClick={onGoToWrite}
                className="mt-4 inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
              >
                Go to Write
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((item) => {
            const isCopied = copiedId === item.id
            const copyFailed = copyErrorId === item.id
            return (
              <article
                key={item.id}
                className="flex h-full flex-col rounded-md border border-(--border-light) bg-(--bg-surface) p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-app) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
                        {modeLabel(item.mode)}
                      </span>
                      <span className="text-xs text-(--text-muted)">{item.productName}</span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-(--text-primary)">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs text-(--text-muted)">
                      {angleLabel(item.angle)}
                      <span className="mx-1 text-(--border-hover)">·</span>
                      {toneLabel(item.tone)}
                      <span className="mx-1 text-(--border-hover)">·</span>
                      {languageLabel(item.language)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(item)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                      aria-label={`Copy ${item.title}`}
                    >
                      {isCopied ? (
                        <Check className="h-3.5 w-3.5 text-(--status-delivered-text)" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isCopied ? "Copied" : copyFailed ? "Copy failed" : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(item)}
                      disabled={!canDelete}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-60"
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex-1 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-3">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-(--text-primary)">
                    {item.body}
                  </p>
                </div>
                {copyFailed ? (
                  <p className="mt-2 text-xs text-(--status-cancelled-text)">
                    Could not copy to clipboard. Please select and copy manually.
                  </p>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      <ConfirmationDialog
        open={pendingDelete !== null}
        title="Delete saved item?"
        description={
          pendingDelete ? (
            <span>
              <span className="font-medium">{pendingDelete.title}</span> will be permanently removed
              from your saved library. This action cannot be undone.
            </span>
          ) : (
            "This item will be permanently removed from your saved library."
          )
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        icon={Trash2}
        isPending={isDeleting}
        errorMessage={deleteError}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
