import { Flame, Hourglass, Image, PenLine, Clapperboard, Sun, RotateCcw } from "lucide-react"
import { EmptyState } from "../../../../components/common/EmptyState"
import { InlineNotice } from "../../../../components/common/InlineNotice"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import {
  formatBdt,
  getProductById,
  type IdeaCard,
} from "./aiStudioMock"

type TodayTabProps = {
  ideas: IdeaCard[]
  onRefresh: () => void
  onDismiss: (id: string) => void
  onRestoreDismissed: () => void
  onOpenSettings: () => void
  onWriteAd: (idea: IdeaCard) => void
  onVideoScript: (idea: IdeaCard) => void
  onMakePictures: (idea: IdeaCard) => void
}

function kindBadge(kind: IdeaCard["kind"]): { label: string; variant: StatusBadgeVariant } {
  switch (kind) {
    case "best_seller":
      return { label: "Best seller", variant: "success" }
    case "low_stock":
      return { label: "Low stock", variant: "warning" }
    case "season":
      return { label: "Seasonal", variant: "info" }
    default:
      return { label: "Idea", variant: "info" }
  }
}

function KindIcon({ kind }: { kind: IdeaCard["kind"] }) {
  const className = "h-4 w-4 text-(--primary)"
  if (kind === "best_seller") return <Flame className={className} aria-hidden="true" />
  if (kind === "low_stock") return <Hourglass className={className} aria-hidden="true" />
  return <Sun className={className} aria-hidden="true" />
}

export function TodayTab({
  ideas,
  onRefresh,
  onDismiss,
  onRestoreDismissed,
  onOpenSettings,
  onWriteAd,
  onVideoScript,
  onMakePictures,
}: TodayTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-(--text-primary)">Today's ideas</h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Generated from your shop's top sellers, low stock, and seasonal trends.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex h-9 items-center gap-2 self-start rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Refresh ideas
        </button>
      </div>

      <InlineNotice
        variant="success"
        message="AI is not connected yet. Connect your API key or top up AI Balance in Settings to generate live content. Preview mode is active so you can test the flow."
        onDismiss={onOpenSettings}
        dismissLabel="Open AI Studio settings"
        dismissText="Open Settings"
        className="flex flex-col gap-3 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-4 py-3 text-sm text-(--status-pending-text) sm:flex-row sm:items-start sm:justify-between"
        dismissClassName="inline-flex h-8 shrink-0 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
        ariaLive="polite"
      />

      {ideas.length === 0 ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-6 py-10">
          <EmptyState
            title="No ideas right now"
            description="You dismissed all of today's ideas. Refresh to get a new batch or restore the ones you hid."
            titleClassName="text-sm font-medium text-(--text-primary)"
            descriptionClassName="mx-auto mt-1 max-w-md text-xs text-(--text-muted)"
            className="text-center"
            action={
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onRestoreDismissed}
                  className="inline-flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  Restore dismissed
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
                >
                  Refresh ideas
                </button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ideas.map((idea) => {
            const badge = kindBadge(idea.kind)
            const product = getProductById(idea.productId)
            return (
              <article
                key={idea.id}
                className="flex h-full flex-col rounded-md border border-(--border-light) bg-(--bg-surface) p-4"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app)">
                    <KindIcon kind={idea.kind} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge variant={badge.variant} label={badge.label} />
                      {product ? (
                        <span className="text-xs text-(--text-muted)">
                          <span className="tabular-nums">{formatBdt(product.priceBdt)}</span>
                          <span className="mx-1 text-(--border-hover)">·</span>
                          <span className="tabular-nums">{product.stock}</span> left
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-(--text-primary)">
                      {idea.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">
                      {idea.description}
                    </p>
                    {product ? (
                      <p className="mt-2 text-xs text-(--text-muted)">
                        Product: <span className="font-medium text-(--text-primary)">{product.name}</span>
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-(--border-light) pt-3">
                  <button
                    type="button"
                    onClick={() => onWriteAd(idea)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover)"
                  >
                    <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                    Write ad copy
                  </button>
                  <button
                    type="button"
                    onClick={() => onVideoScript(idea)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                    Video script
                  </button>
                  {idea.allowPictures ? (
                    <button
                      type="button"
                      onClick={() => onMakePictures(idea)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                    >
                      <Image className="h-3.5 w-3.5" aria-hidden="true" />
                      Make pictures
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onDismiss(idea.id)}
                    className="ml-auto inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                  >
                    Not now
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
