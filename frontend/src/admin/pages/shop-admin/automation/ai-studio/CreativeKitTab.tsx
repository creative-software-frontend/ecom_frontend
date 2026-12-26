import { useState } from "react"
import {
  Coffee,
  Download,
  Headphones,
  Package,
  Shirt,
  Tag,
  Truck,
  Wallet,
} from "lucide-react"
import { EmptyState } from "../../../../components/common/EmptyState"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import { formatAiBdt, type AiStudioProduct } from "../../../../types/aiStudio"

type CreativeSize = "1:1" | "9:16" | "1.91:1"

const PREVIEW_NOTICE =
  "Preview mode: PNG/ZIP export will be enabled once connected to the image generator."

const COUNT_OPTIONS = [2, 4, 6, 8, 10] as const
type PreviewCount = (typeof COUNT_OPTIONS)[number]

type PillOption<T> = { value: T; label: string }

const SIZE_OPTIONS: readonly PillOption<CreativeSize>[] = [
  { value: "1:1", label: "Feed 1:1" },
  { value: "9:16", label: "Story 9:16" },
  { value: "1.91:1", label: "Cover 1.91:1" },
]

const ASPECT_CLASS: Record<CreativeSize, string> = {
  "1:1": "aspect-square",
  "9:16": "aspect-[9/16]",
  "1.91:1": "aspect-[1.91/1]",
}

const TEMPLATES = [
  "Clean Minimal",
  "Offer Banner",
  "Split Spotlight",
  "Bold Price Tag",
  "Catalogue Card",
] as const

type SegmentedPillsProps<T> = {
  legend: string
  options: readonly PillOption<T>[]
  value: T
  onChange: (value: T) => void
}

function SegmentedPills<T extends string | number>({
  legend,
  options,
  value,
  onChange,
}: SegmentedPillsProps<T>) {
  return (
    <fieldset>
      <legend className="text-xs font-medium text-(--text-primary)">
        {legend}
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value === option.value
          return (
            <button
              key={String(option.value)}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={[
                "inline-flex h-8 min-w-9 items-center justify-center rounded-md border px-3 text-xs font-medium transition-colors",
                selected
                  ? "border-(--primary) bg-(--primary) text-white"
                  : "border-(--border-light) bg-(--bg-surface) text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)",
              ].join(" ")}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

function productIcon(product: AiStudioProduct) {
  if (product.category === "Electronics") return Headphones
  if (product.category === "Grocery") return Coffee
  if (product.category === "Accessories") return Wallet
  if (product.category.includes("Fashion")) return Shirt
  return Package
}

type CreativeCardProps = {
  product: AiStudioProduct
  index: number
  size: CreativeSize
  headline: string
  offerBadge: string
  showPrice: boolean
  freeDelivery: boolean
  onDownload: () => void
}

function CreativeCard({
  product,
  index,
  size,
  headline,
  offerBadge,
  showPrice,
  freeDelivery,
  onDownload,
}: CreativeCardProps) {
  const layout = index % TEMPLATES.length
  const templateLabel = TEMPLATES[layout]
  const Icon = productIcon(product)
  const centered = layout === 0
  const banner = layout === 1
  const split = layout === 2
  const priceFocus = layout === 3

  return (
    <figure
      className={`flex h-full flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) ${ASPECT_CLASS[size]}`}
    >
      <div
        className={[
          "flex items-center justify-between gap-2 border-b border-(--border-light) px-3 py-2",
          banner ? "bg-(--status-pending-bg)" : "bg-(--bg-app)",
        ].join(" ")}
      >
        <span
          className={[
            "inline-flex items-center gap-1.5 text-[10px] font-medium",
            banner ? "text-(--status-pending-text)" : "text-(--text-muted)",
          ].join(" ")}
        >
          <Tag className="h-3 w-3" aria-hidden="true" />
          {templateLabel}
        </span>
        <span className="text-[10px] text-(--text-muted) tabular-nums">
          #{index + 1}
        </span>
      </div>

      <div
        className={[
          "flex min-h-0 flex-1 flex-col gap-2 p-3",
          centered ? "items-center justify-center text-center" : "",
        ].join(" ")}
      >
        <div
          className={[
            "flex shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app)",
            split ? "h-16 w-16" : "h-11 w-11",
          ].join(" ")}
        >
          <Icon
            className={
              split ? "h-8 w-8 text-(--primary)" : "h-5 w-5 text-(--primary)"
            }
            aria-hidden="true"
          />
        </div>

        {offerBadge.trim() ? (
          <span className="inline-flex w-fit items-center rounded-md bg-(--primary) px-2 py-0.5 text-[10px] font-semibold text-white">
            {offerBadge.trim()}
          </span>
        ) : null}

        <figcaption
          className={[
            "text-xs leading-snug font-semibold text-(--text-primary)",
            priceFocus ? "text-sm" : "",
          ].join(" ")}
        >
          {headline.trim() || product.name}
        </figcaption>
        <p className="text-[10px] text-(--text-muted)">{product.category}</p>

        {showPrice ? (
          <p
            className={[
              "font-semibold text-(--text-primary) tabular-nums",
              priceFocus ? "text-lg" : "text-sm",
            ].join(" ")}
          >
            {formatAiBdt(product.priceBdt)}
          </p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-1.5">
          {freeDelivery ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-app) px-1.5 py-0.5 text-[10px] text-(--text-primary)">
              <Truck className="h-3 w-3" aria-hidden="true" />
              Free Delivery
            </span>
          ) : null}
          <span className="inline-flex items-center rounded-md border border-(--border-light) px-1.5 py-0.5 text-[10px] text-(--text-muted)">
            Cash on Delivery
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-(--border-light) px-3 py-2">
        <span className="truncate text-[10px] text-(--text-muted)">
          {product.name}
        </span>
        <button
          type="button"
          onClick={onDownload}
          aria-label={`Download preview for ${templateLabel}`}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </figure>
  )
}

type CreativeKitTabProps = {
  products: AiStudioProduct[]
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  selectedProductId: number | null
  onProductChange: (id: number | null) => void
}

export function CreativeKitTab({
  products,
  isLoading,
  errorMessage,
  onRetry,
  selectedProductId,
  onProductChange,
}: CreativeKitTabProps) {
  const [count, setCount] = useState<PreviewCount>(4)
  const [size, setSize] = useState<CreativeSize>("1:1")
  const [headline, setHeadline] = useState("")
  const [offerBadge, setOfferBadge] = useState("")
  const [showPrice, setShowPrice] = useState(true)
  const [freeDelivery, setFreeDelivery] = useState(false)
  const [previewNotice, setPreviewNotice] = useState("")

  const selectedProduct = products.find(
    (product) => product.id === selectedProductId
  )
  const countOptions: readonly PillOption<PreviewCount>[] = COUNT_OPTIONS.map(
    (value) => ({
      value,
      label: String(value),
    })
  )

  const showPreviewNotice = () => setPreviewNotice(PREVIEW_NOTICE)

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <h2 className="text-base font-semibold text-(--text-primary)">
          Creative Kit
        </h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          Free designs (no AI) — previewed instantly from your product data.
        </p>

        <div className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="creative-product"
              className="text-xs font-medium text-(--text-primary)"
            >
              Product
            </label>
            {errorMessage ? (
              <ErrorState
                message={errorMessage}
                onRetry={onRetry}
                role="alert"
                className="mt-2 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
                messageClassName="text-xs"
                buttonClassName="mt-2 inline-flex h-7 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary)"
                retryLabel="Retry"
              />
            ) : isLoading ? (
              <LoadingState className="mt-2 flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-xs text-(--text-muted)">
                Loading products...
              </LoadingState>
            ) : (
              <select
                id="creative-product"
                value={selectedProductId ?? ""}
                onChange={(event) => {
                  const value = event.target.value
                  onProductChange(value === "" ? null : Number(value))
                }}
                className="mt-2 h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-sm text-(--text-primary)"
              >
                <option value="">— Choose a product —</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <SegmentedPills
            legend="How many pictures?"
            options={countOptions}
            value={count}
            onChange={setCount}
          />

          <SegmentedPills
            legend="Size"
            options={SIZE_OPTIONS}
            value={size}
            onChange={setSize}
          />

          <div>
            <label
              htmlFor="creative-headline"
              className="text-xs font-medium text-(--text-primary)"
            >
              Headline (optional)
            </label>
            <input
              id="creative-headline"
              type="text"
              value={headline}
              onChange={(event) => setHeadline(event.target.value)}
              placeholder="e.g. Eid Special"
              className="mt-2 h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) placeholder:text-(--text-muted)"
            />
          </div>

          <div>
            <label
              htmlFor="creative-offer"
              className="text-xs font-medium text-(--text-primary)"
            >
              Offer badge (optional)
            </label>
            <input
              id="creative-offer"
              type="text"
              value={offerBadge}
              onChange={(event) => setOfferBadge(event.target.value)}
              placeholder="e.g. 20% OFF"
              className="mt-2 h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) placeholder:text-(--text-muted)"
            />
          </div>

          <div className="space-y-3 border-t border-(--border-light) pt-4">
            <label className="flex items-center gap-2 text-sm text-(--text-primary)">
              <input
                type="checkbox"
                checked={showPrice}
                onChange={(event) => setShowPrice(event.target.checked)}
                className="h-4 w-4 accent-(--primary)"
              />
              Show price
            </label>
            <label className="flex items-center gap-2 text-sm text-(--text-primary)">
              <input
                type="checkbox"
                checked={freeDelivery}
                onChange={(event) => setFreeDelivery(event.target.checked)}
                className="h-4 w-4 accent-(--primary)"
              />
              We offer free delivery
            </label>
          </div>

          <div>
            <button
              type="button"
              disabled={!selectedProduct}
              onClick={showPreviewNotice}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download all ({selectedProduct ? count : 0})
            </button>
            {previewNotice ? (
              <p
                role="status"
                className="mt-3 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-3 py-2 text-xs text-(--status-pending-text)"
              >
                {previewNotice}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-(--text-primary)">
              Live preview
            </h3>
            <p className="mt-1 text-xs text-(--text-muted)">
              Templates update instantly from your product and design choices.
            </p>
          </div>
          {selectedProduct ? (
            <span className="text-xs text-(--text-muted) tabular-nums">
              {count} designs
            </span>
          ) : null}
        </div>

        {isLoading ? (
          <LoadingState className="rounded-md border border-(--border-light) bg-(--bg-app) px-6 py-10 text-center text-sm text-(--text-muted)">
            Loading your products...
          </LoadingState>
        ) : errorMessage ? (
          <ErrorState
            message={errorMessage}
            onRetry={onRetry}
            role="alert"
            className="rounded-md border border-(--border-light) bg-(--bg-app) px-6 py-10 text-center"
            messageClassName="text-sm text-(--status-cancelled-text)"
            buttonClassName="mt-4 inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
          />
        ) : products.length === 0 ? (
          <div className="rounded-md border border-(--border-light) bg-(--bg-app) px-6 py-10">
            <EmptyState
              title="No active products found. Add products to your catalog to preview creatives."
              description="Your free, product-aware designs will appear here once you have active products."
              titleClassName="text-sm font-medium text-(--text-primary)"
              descriptionClassName="mx-auto mt-1 max-w-sm text-xs text-(--text-muted)"
              className="text-center"
              wrapper={false}
            />
          </div>
        ) : !selectedProduct ? (
          <div className="rounded-md border border-(--border-light) bg-(--bg-app) px-6 py-10">
            <EmptyState
              title="Choose a product to preview your creative templates instantly."
              description="Your free, product-aware designs will appear here in the selected size."
              titleClassName="text-sm font-medium text-(--text-primary)"
              descriptionClassName="mx-auto mt-1 max-w-sm text-xs text-(--text-muted)"
              className="text-center"
              wrapper={false}
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-3">
            {Array.from({ length: count }, (_, index) => (
              <CreativeCard
                key={`${selectedProduct.id}-${index}`}
                product={selectedProduct}
                index={index}
                size={size}
                headline={headline}
                offerBadge={offerBadge}
                showPrice={showPrice}
                freeDelivery={freeDelivery}
                onDownload={showPreviewNotice}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
