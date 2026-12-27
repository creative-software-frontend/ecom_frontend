import { useMemo, useState } from "react"
import type { FieldErrors, UseFormRegister } from "react-hook-form"
import {
  ArrowDown,
  ArrowUp,
  Plus,
  Search,
  Trash2,
} from "lucide-react"
import { ErrorState } from "../../common/ErrorState"
import { LoadingState } from "../../common/LoadingState"
import { StatusBadge } from "../../common/StatusBadge"
import { FormToggle } from "../../settings/SettingsField"
import { getErrorMessage } from "../../../lib/errors"
import { formatTaka } from "../../../lib/orderStatus"
import type { LandingPageFormValues } from "../../../schemas/landingPageSchema"
import type { LandingStatus } from "../../../types/landingPages"
import type { Product } from "../../../types/product"
import {
  BuilderField,
  cardClass,
  inputClass,
  type LandingPreviewProduct,
} from "./builderUtils"

export type LandingProductPanelProps = {
  products: Product[]
  isPending: boolean
  error: unknown
  onRetry: () => void
  productIds: number[]
  productLookup: Map<number, LandingPreviewProduct>
  status: LandingStatus
  isPrimary: boolean
  errors: FieldErrors<LandingPageFormValues>
  register: UseFormRegister<LandingPageFormValues>
  onChangeProductIds: (ids: number[]) => void
  onChangeStatus: (status: LandingStatus) => void
  onChangeIsPrimary: (next: boolean) => void
}

export function LandingProductPanel({
  products,
  isPending,
  error,
  onRetry,
  productIds,
  productLookup,
  status,
  isPrimary,
  errors,
  register,
  onChangeProductIds,
  onChangeStatus,
  onChangeIsPrimary,
}: LandingProductPanelProps) {
  const [search, setSearch] = useState("")

  const availableProducts = useMemo(() => {
    const selected = new Set(productIds)
    const q = search.trim().toLowerCase()
    return products.filter((product) => {
      if (selected.has(product.id)) return false
      if (!product.isActive || product.isBlocked) return false
      if (!q) return true
      return `${product.name} ${product.slug}`.toLowerCase().includes(q)
    })
  }, [products, productIds, search])

  function moveProduct(index: number, direction: -1 | 1) {
    const next = [...productIds]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onChangeProductIds(next)
  }

  function removeProduct(index: number) {
    onChangeProductIds(productIds.filter((_, itemIndex) => itemIndex !== index))
  }

  return (
    <div className="space-y-4">
      <div className={`${cardClass} p-4`}>
        <h2 className="text-sm font-semibold text-(--text-primary)">
          Page Details
        </h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          Set the page name, publish status, and primary behavior.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <BuilderField
            label="Title"
            htmlFor="landing-title"
            required
            error={errors.title?.message}
          >
            <input
              id="landing-title"
              className={inputClass}
              {...register("title")}
              placeholder="Summer sale landing page"
            />
          </BuilderField>
          <BuilderField label="Status" error={errors.status?.message}>
            <div className="inline-flex h-9 rounded-md border border-(--border-light) bg-(--bg-app) p-0.5">
              {(["draft", "published"] as const).map((value) => {
                const active = status === value
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      onChangeStatus(value)
                      if (value === "draft") onChangeIsPrimary(false)
                    }}
                    className={`h-8 rounded px-3 text-xs font-medium ${
                      active
                        ? "bg-(--bg-surface) text-(--text-primary) shadow-sm"
                        : "text-(--text-muted) hover:text-(--text-primary)"
                    }`}
                  >
                    {value === "published" ? "Published" : "Draft"}
                  </button>
                )
              })}
            </div>
          </BuilderField>
        </div>
        <div className="mt-4 flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-3">
          <div>
            <p className="text-xs font-semibold text-(--text-primary)">
              Set as primary landing page
            </p>
            <p className="mt-1 text-xs text-(--text-muted)">
              Primary published landing pages resolve at /s/&lt;shopSlug&gt;/landing.
            </p>
          </div>
          <FormToggle
            aria-label="Set as primary landing page"
            checked={isPrimary}
            disabled={status !== "published"}
            onChange={onChangeIsPrimary}
          />
        </div>
        {status !== "published" ? (
          <p className="mt-2 text-xs text-(--text-muted)">
            Publish the page to make it eligible as primary.
          </p>
        ) : null}
      </div>

      <div className={`${cardClass} p-4`}>
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-(--text-primary)">
            Multi-Product Binding
          </h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Up to 20 active products. The first product is the primary product
            and sets the hero price. Publishing requires at least one product.
          </p>
        </div>

        {isPending ? (
          <LoadingState className="py-4 text-xs text-(--text-muted)">
            Loading active products...
          </LoadingState>
        ) : error ? (
          <ErrorState
            className="space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3"
            message={getErrorMessage(error, "Failed to load products.")}
            messageClassName="text-xs text-(--status-cancelled-text)"
            buttonClassName="inline-flex h-7 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs"
            onRetry={onRetry}
          />
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-(--text-muted)" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search active products to add"
              aria-label="Search active products to add"
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-8 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
            />
            {search.trim() ? (
              <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-md border border-(--border-light) bg-(--bg-surface) p-1.5">
                {availableProducts.slice(0, 30).map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      if (productIds.length >= 20) return
                      onChangeProductIds([...productIds, product.id])
                      setSearch("")
                    }}
                    disabled={productIds.length >= 20}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-(--bg-surface-hover) disabled:opacity-50"
                  >
                    <Plus className="size-3.5 shrink-0 text-(--primary)" />
                    <span className="min-w-0 flex-1 truncate text-(--text-primary)">
                      {product.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-(--text-muted)">
                      {formatTaka(product.currentPrice)}
                    </span>
                  </button>
                ))}
                {availableProducts.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-(--text-muted)">
                    No matching active products.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        )}

        {errors.productIds?.message || errors.productId?.message ? (
          <p className="mt-2 text-xs font-medium text-(--status-cancelled-text)">
            {errors.productIds?.message ?? errors.productId?.message}
          </p>
        ) : null}

        <div className="mt-4 space-y-2">
          {productIds.map((id, index) => {
            const product = productLookup.get(id)
            return (
              <div
                key={`${id}-${index}`}
                className="flex items-center gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-2.5"
              >
                <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
                  {product?.images[0] ? (
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] text-(--text-muted)">No img</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium text-(--text-primary)">
                      {product?.name ?? `Product #${id}`}
                    </p>
                    {index === 0 ? (
                      <StatusBadge variant="info" label="Primary" />
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="text-xs tabular-nums text-(--text-muted)">
                      {product ? formatTaka(product.currentPrice) : "—"}
                    </span>
                    {product ? (
                      <StatusBadge
                        variant={product.inStock ? "in-stock" : "out-of-stock"}
                        label={product.inStock ? "In Stock" : "Out of Stock"}
                      />
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveProduct(index, -1)}
                    aria-label={`Move ${product?.name ?? id} up`}
                    title="Move Up"
                    className="inline-flex size-7 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-40"
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === productIds.length - 1}
                    onClick={() => moveProduct(index, 1)}
                    aria-label={`Move ${product?.name ?? id} down`}
                    title="Move Down"
                    className="inline-flex size-7 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-40"
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeProduct(index)}
                    aria-label={`Remove ${product?.name ?? id}`}
                    title="Remove product"
                    className="inline-flex size-7 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
          {productIds.length === 0 ? (
            <p className="rounded-md border border-dashed border-(--border-light) bg-(--bg-app) px-3 py-4 text-center text-xs text-(--text-muted)">
              No products bound yet. Search above to add one or more products.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
