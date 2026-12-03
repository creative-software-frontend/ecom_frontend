import { useState } from "react"
import { Minus, PackagePlus, Plus } from "lucide-react"
import { ApiError } from "../../api/client"
import { productsApi } from "../../api/productsApi"
import { DialogShell } from "../common/DialogShell"
import { InlineNotice } from "../common/InlineNotice"
import { StatusBadge } from "../common/StatusBadge"
import { getErrorMessage } from "../../lib/errors"
import { useEscapeKey } from "../../hooks/useEscapeKey"
import type { Product } from "../../types/product"

const MIN_STOCK = 0
const MAX_STOCK = 1_000_000

type QuickStockModalProps = {
  product: Product
  onClose: () => void
  onSuccess: (updatedProduct: Product) => void
}

function clampStock(value: number): number {
  if (!Number.isFinite(value)) return MIN_STOCK
  return Math.min(MAX_STOCK, Math.max(MIN_STOCK, Math.trunc(value)))
}

export function QuickStockModal({
  product,
  onClose,
  onSuccess,
}: QuickStockModalProps) {
  const [stockQuantity, setStockQuantity] = useState(product.stockQuantity)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEscapeKey(onClose, !saving)

  const stockStatus =
    stockQuantity === 0
      ? { variant: "out-of-stock" as const, label: "Out of stock" }
      : stockQuantity <= 10
        ? { variant: "low-stock" as const, label: "Low stock" }
        : { variant: "in-stock" as const, label: "In stock" }

  function changeBy(delta: number) {
    setStockQuantity((current) => clampStock(current + delta))
  }

  async function submit() {
    if (saving) return
    setError(null)
    setSaving(true)
    try {
      const updated = await productsApi.updateStock(product.id, stockQuantity)
      onSuccess(updated)
      onClose()
    } catch (requestError: unknown) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : getErrorMessage(requestError, "Could not update stock. Try again.")
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <DialogShell
      title="Quick Stock Update"
      subtitle={
        <p className="mt-1 text-[11px] text-(--text-muted) tabular-nums">
          #{product.id} · {product.slug}
        </p>
      }
      icon={<PackagePlus className="size-4" />}
      closeDisabled={saving}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        className="flex min-h-0 flex-col"
      >
        <div className="space-y-4 px-5 py-4">
          <div>
            <p className="text-xs font-semibold text-(--text-primary)">
              {product.name}
            </p>
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Current stock:{" "}
              <span className="font-semibold tabular-nums">
                {product.stockQuantity} units
              </span>
            </p>
          </div>

          {error ? (
            <InlineNotice
              message={error}
              variant="error"
              onDismiss={() => setError(null)}
              dismissLabel="Dismiss error"
              className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
            />
          ) : null}

          <div>
            <label
              htmlFor="quick-stock-quantity"
              className="mb-1 block text-xs font-semibold text-(--text-primary)"
            >
              New stock quantity
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => changeBy(-1)}
                disabled={saving || stockQuantity <= MIN_STOCK}
                aria-label="Decrease stock by one"
                className="flex size-9 shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
              >
                <Minus className="size-4" />
              </button>
              <input
                id="quick-stock-quantity"
                type="number"
                inputMode="numeric"
                min={MIN_STOCK}
                max={MAX_STOCK}
                step={1}
                value={stockQuantity}
                disabled={saving}
                onChange={(event) =>
                  setStockQuantity(clampStock(event.target.valueAsNumber))
                }
                className="h-9 min-w-0 flex-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-semibold text-(--text-primary) tabular-nums focus:border-(--primary)"
              />
              <button
                type="button"
                onClick={() => changeBy(1)}
                disabled={saving || stockQuantity >= MAX_STOCK}
                aria-label="Increase stock by one"
                className="flex size-9 shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
              >
                <Plus className="size-4" />
              </button>
            </div>
            <p className="mt-1 text-[11px] text-(--text-muted) tabular-nums">
              Whole numbers from {MIN_STOCK} to {MAX_STOCK.toLocaleString("en-BD")}.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-(--text-muted)">New status:</span>
            <StatusBadge
              variant={stockStatus.variant}
              label={stockStatus.label}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-(--border-light) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-8 rounded-md bg-(--primary) px-3 text-xs font-semibold text-white transition-colors hover:bg-(--primary-hover) disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save Stock"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}
