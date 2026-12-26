import { useState, type KeyboardEvent, type ReactNode } from "react"
import {
  Check,
  MessageCircle,
  Minus,
  Monitor,
  Phone,
  Plus,
  ShoppingBag,
  Smartphone,
} from "lucide-react"
import { formatTaka } from "../../../lib/orderStatus"
import type {
  LandingPageConfig,
  LandingSectionItem,
} from "../../../types/landingPages"
import {
  DEFAULT_PREVIEW_ACCENT,
  SECTION_META,
  isHexColor,
  type LandingPreviewProduct,
} from "./builderUtils"

export type LandingPreviewPaneProps = {
  title: string
  config: LandingPageConfig
  sections: LandingSectionItem[]
  products: LandingPreviewProduct[]
  selectedSectionId: string | null
  onSelectSection: (sectionId: string) => void
}

type ViewMode = "mobile" | "desktop"

const INSIDE_DHAKA_DELIVERY = 60
const OUTSIDE_DHAKA_DELIVERY = 120

function softAccent(accent: string, percent = 10): string {
  return `color-mix(in srgb, ${accent} ${percent}%, var(--bg-surface))`
}

function PreviewSection({
  section,
  active,
  onSelect,
  children,
}: {
  section: LandingSectionItem
  active: boolean
  onSelect: (sectionId: string) => void
  children: ReactNode
}) {
  const label = section.label?.trim() || SECTION_META[section.type].label
  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      onSelect(section.id)
    }
  }
  return (
    <section
      tabIndex={0}
      onClick={() => onSelect(section.id)}
      onKeyDown={handleKeyDown}
      aria-label={`${label} section — click to edit`}
      className={`relative cursor-pointer border-b border-(--border-light) bg-(--bg-surface) transition-shadow ${
        active
          ? "z-10 ring-2 ring-(--primary)/20 outline-2 -outline-offset-2 outline-(--primary)"
          : "hover:outline-1 hover:-outline-offset-1 hover:outline-(--primary)/40"
      }`}
    >
      <span
        className={`pointer-events-none absolute top-2 right-2 z-20 rounded bg-(--primary) px-2 py-0.5 text-xs font-medium text-(--primary-foreground) transition-opacity ${
          active ? "opacity-100" : "opacity-0"
        }`}
      >
        {label}
      </span>
      {children}
    </section>
  )
}

export function LandingPreviewPane({
  title,
  config,
  sections,
  products,
  selectedSectionId,
  onSelectSection,
}: LandingPreviewPaneProps) {
  const [view, setView] = useState<ViewMode>("mobile")
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [galleryIndex, setGalleryIndex] = useState(0)
  const [codForm, setCodForm] = useState({
    name: "",
    phone: "",
    address: "",
    note: "",
  })

  const accent = isHexColor(config.accentColor)
    ? config.accentColor
    : DEFAULT_PREVIEW_ACCENT
  const buttonRadius =
    config.design.buttonStyle === "pill" ? "rounded-full" : "rounded-md"
  const primaryProduct = products[0] ?? null
  const visibleSections = sections.filter((section) => section.visible)
  const configuredImages = (config.gallery.images ?? []).filter(
    (image): image is string =>
      typeof image === "string" && image.trim().length > 0
  )
  const galleryImages =
    configuredImages.length > 0
      ? configuredImages
      : products.flatMap((product) => product.images).slice(0, 8)
  const heroImage =
    (typeof config.hero.heroImageUrl === "string" &&
      config.hero.heroImageUrl) ||
    galleryImages[0] ||
    null
  const activeImageIndex =
    galleryImages.length > 0 ? galleryIndex % galleryImages.length : 0

  function quantityFor(product: LandingPreviewProduct): number {
    const saved = quantities[product.id]
    if (typeof saved === "number") return saved
    return product.inStock ? 1 : 0
  }

  function updateQuantity(product: LandingPreviewProduct, delta: number) {
    const max =
      product.stockQuantity && product.stockQuantity > 0
        ? Math.min(product.stockQuantity, 20)
        : 20
    setQuantities((prev) => {
      const current = prev[product.id] ?? (product.inStock ? 1 : 0)
      return {
        ...prev,
        [product.id]: Math.max(0, Math.min(max, current + delta)),
      }
    })
  }

  const subtotal = products.reduce(
    (sum, product) => sum + product.currentPrice * quantityFor(product),
    0
  )
  const hasItems = subtotal > 0
  const delivery = hasItems ? INSIDE_DHAKA_DELIVERY : 0
  const total = subtotal + delivery

  function renderSectionContent(section: LandingSectionItem): ReactNode {
    switch (section.type) {
      case "hero":
        return (
          <div className="mx-auto grid max-w-5xl gap-5 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-2 lg:items-center">
            <div>
              {config.hero.badge.trim() ? (
                <span
                  className="inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    color: accent,
                    borderColor: softAccent(accent, 30),
                    backgroundColor: softAccent(accent, 8),
                  }}
                >
                  {config.hero.badge}
                </span>
              ) : null}
              <h2 className="mt-3 text-2xl font-bold text-(--text-primary) sm:text-3xl">
                {config.hero.headline.trim() ||
                  primaryProduct?.name ||
                  title ||
                  "Your product headline"}
              </h2>
              {config.hero.subheadline.trim() ||
              primaryProduct?.shortDescription ? (
                <p className="mt-2 text-sm leading-6 text-(--text-muted)">
                  {config.hero.subheadline.trim() ||
                    primaryProduct?.shortDescription}
                </p>
              ) : null}
              {primaryProduct ? (
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <span
                    className="text-xl font-bold tabular-nums"
                    style={{ color: accent }}
                  >
                    {formatTaka(primaryProduct.currentPrice)}
                  </span>
                  {primaryProduct.regularPrice > primaryProduct.currentPrice ? (
                    <span className="text-xs text-(--text-muted) tabular-nums line-through">
                      {formatTaka(primaryProduct.regularPrice)}
                    </span>
                  ) : null}
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      primaryProduct.inStock
                        ? "bg-(--status-delivered-bg) text-(--status-delivered-text)"
                        : "bg-(--status-cancelled-bg) text-(--status-cancelled-text)"
                    }`}
                  >
                    {primaryProduct.inStock ? "In Stock" : "Out of Stock"}
                  </span>
                </div>
              ) : (
                <p className="mt-4 text-xs text-(--text-muted)">
                  Bind products in the Page & Products tab to display live
                  prices.
                </p>
              )}
              <button
                type="button"
                className={`mt-5 inline-flex h-10 items-center gap-2 px-5 text-sm font-semibold text-(--primary-foreground) ${buttonRadius}`}
                style={{ backgroundColor: accent }}
              >
                <ShoppingBag className="size-4" />
                {config.hero.ctaText.trim() || "অর্ডার করুন"}
              </button>
            </div>
            <div className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-app)">
              <div className="flex aspect-4/4.5 items-center justify-center">
                {heroImage ? (
                  <img
                    src={heroImage}
                    alt="Hero"
                    className="size-full object-cover"
                  />
                ) : (
                  <span className="text-xs text-(--text-muted)">
                    Hero image
                  </span>
                )}
              </div>
            </div>
          </div>
        )

      case "benefits":
        return (
          <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
            <h3 className="text-lg font-bold text-(--text-primary)">
              {config.benefits.title}
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {config.benefits.items.map((item, index) => (
                <div
                  key={`${item.title}-${index}`}
                  className="rounded-md border border-(--border-light) bg-(--bg-app) p-3"
                >
                  <p className="text-sm font-semibold text-(--text-primary)">
                    {item.title}
                  </p>
                  {item.description ? (
                    <p className="mt-1 text-xs leading-5 text-(--text-muted)">
                      {item.description}
                    </p>
                  ) : null}
                </div>
              ))}
              {config.benefits.items.length === 0 ? (
                <p className="text-xs text-(--text-muted)">
                  Add benefits in the left editor.
                </p>
              ) : null}
            </div>
          </div>
        )

      case "why_us":
        return (
          <div
            className="mx-auto max-w-5xl px-4 py-6 sm:px-6"
            style={{ backgroundColor: softAccent(accent, 5) }}
          >
            <h3 className="text-lg font-bold text-(--text-primary)">
              {config.whyUs.title}
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {config.whyUs.items.map((item, index) => (
                <div
                  key={`${item.title}-${index}`}
                  className="flex items-start gap-2.5"
                >
                  <span
                    className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-(--primary-foreground)"
                    style={{ backgroundColor: accent }}
                  >
                    <Check className="size-3" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-(--text-primary)">
                      {item.title}
                    </p>
                    {item.description ? (
                      <p className="mt-0.5 text-xs leading-5 text-(--text-muted)">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
              {config.whyUs.items.length === 0 ? (
                <p className="text-xs text-(--text-muted)">
                  Add why-us points in the left editor.
                </p>
              ) : null}
            </div>
          </div>
        )

      case "gallery":
        return (
          <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
            <h3 className="text-lg font-bold text-(--text-primary)">
              {config.gallery.title}
            </h3>
            {galleryImages.length > 0 ? (
              <div className="mt-4 space-y-2">
                <div className="aspect-video overflow-hidden rounded-md border border-(--border-light) bg-(--bg-app)">
                  <img
                    src={galleryImages[activeImageIndex]}
                    alt={`Gallery ${activeImageIndex + 1}`}
                    className="size-full object-cover"
                  />
                </div>
                {galleryImages.length > 1 ? (
                  <div className="flex flex-wrap gap-2">
                    {galleryImages.map((image, index) => (
                      <button
                        key={`${image}-${index}`}
                        type="button"
                        onClick={() => setGalleryIndex(index)}
                        className={`size-12 overflow-hidden rounded-md border ${
                          index === activeImageIndex
                            ? "outline-2 outline-(--primary)"
                            : "border-(--border-light)"
                        }`}
                        aria-label={`Show gallery image ${index + 1}`}
                      >
                        <img
                          src={image}
                          alt=""
                          className="size-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 text-xs text-(--text-muted)">
                Upload gallery images or bind products to show photos.
              </p>
            )}
          </div>
        )

      case "reviews":
        return (
          <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
            <h3 className="text-lg font-bold text-(--text-primary)">
              {config.reviews.title}
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {config.reviews.items.map((review, index) => (
                <div
                  key={`${review.name}-${index}`}
                  className="rounded-md border border-(--border-light) bg-(--bg-app) p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-(--text-primary)">
                        {review.name}
                      </p>
                      {review.location ? (
                        <p className="text-xs text-(--text-muted)">
                          {review.location}
                        </p>
                      ) : null}
                    </div>
                    <span
                      aria-label={`${review.rating} / 5`}
                      className="text-xs"
                    >
                      <span style={{ color: accent }}>
                        {"★".repeat(Math.max(1, Math.min(5, review.rating)))}
                      </span>
                      <span className="text-(--text-muted)">
                        {"☆".repeat(
                          5 - Math.max(1, Math.min(5, review.rating))
                        )}
                      </span>
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-(--text-muted)">
                    {review.comment}
                  </p>
                </div>
              ))}
              {config.reviews.items.length === 0 ? (
                <p className="text-xs text-(--text-muted)">
                  Add customer reviews in the left editor.
                </p>
              ) : null}
            </div>
          </div>
        )

      case "faq":
        return (
          <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
            <h3 className="text-lg font-bold text-(--text-primary)">
              {config.faq.title}
            </h3>
            <div className="mt-4 space-y-2">
              {config.faq.items.map((item, index) => (
                <details
                  key={`${item.question}-${index}`}
                  className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2"
                >
                  <summary className="cursor-pointer text-sm font-semibold text-(--text-primary)">
                    {item.question}
                  </summary>
                  <p className="mt-2 text-xs leading-5 text-(--text-muted)">
                    {item.answer}
                  </p>
                </details>
              ))}
              {config.faq.items.length === 0 ? (
                <p className="text-xs text-(--text-muted)">
                  Add FAQ items in the left editor.
                </p>
              ) : null}
            </div>
          </div>
        )

      case "order_form":
        return (
          <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
            <p
              className="text-xs font-semibold tracking-wide uppercase"
              style={{ color: accent }}
            >
              Cash on Delivery
            </p>
            <h3 className="mt-1 text-lg font-bold text-(--text-primary)">
              {config.orderSection.title.trim() || "অর্ডার নিশ্চিত করুন"}
            </h3>
            {config.orderSection.subtitle.trim() ? (
              <p className="mt-1 text-xs leading-5 text-(--text-muted)">
                {config.orderSection.subtitle}
              </p>
            ) : null}

            <div className="mt-4 space-y-2">
              {products.map((product) => {
                const qty = quantityFor(product)
                return (
                  <div
                    key={product.id}
                    className="flex items-center gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-2.5"
                  >
                    <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
                      {product.images[0] ? (
                        <img
                          src={product.images[0]}
                          alt={product.name}
                          className="size-full object-cover"
                        />
                      ) : (
                        <ShoppingBag className="size-4 text-(--text-muted)" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-(--text-primary)">
                        {product.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <span
                          className="text-xs font-semibold tabular-nums"
                          style={{ color: accent }}
                        >
                          {formatTaka(product.currentPrice)}
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-xs font-medium ${
                            product.inStock
                              ? "bg-(--status-delivered-bg) text-(--status-delivered-text)"
                              : "bg-(--status-cancelled-bg) text-(--status-cancelled-text)"
                          }`}
                        >
                          {product.inStock ? "In Stock" : "Out of Stock"}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) p-0.5">
                      <button
                        type="button"
                        onClick={() => updateQuantity(product, -1)}
                        disabled={qty === 0}
                        aria-label={`Decrease quantity of ${product.name}`}
                        className="inline-flex size-6 items-center justify-center rounded text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-40"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-5 text-center text-xs font-semibold text-(--text-primary) tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(product, 1)}
                        disabled={
                          !product.inStock ||
                          (product.stockQuantity !== undefined &&
                            qty >= product.stockQuantity)
                        }
                        aria-label={`Increase quantity of ${product.name}`}
                        className="inline-flex size-6 items-center justify-center rounded text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-40"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
              {products.length === 0 ? (
                <p className="text-xs text-(--text-muted)">
                  Select products in the Page & Products tab to populate the
                  order form.
                </p>
              ) : null}
            </div>

            <div
              className="mt-4 rounded-md border p-3 text-xs"
              style={{
                borderColor: softAccent(accent, 30),
                backgroundColor: softAccent(accent, 6),
              }}
            >
              <div className="flex items-center justify-between text-(--text-primary)">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums">
                  {formatTaka(subtotal)}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-(--text-muted)">
                <span>Delivery (Inside Dhaka / Outside Dhaka)</span>
                <span className="tabular-nums">
                  {formatTaka(delivery)} / {formatTaka(OUTSIDE_DHAKA_DELIVERY)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-(--border-light) pt-2 text-sm font-bold text-(--text-primary)">
                <span>Total payable</span>
                <span className="tabular-nums">{formatTaka(total)}</span>
              </div>
            </div>

            {config.orderSection.orderNote.trim() ? (
              <p className="mt-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-2.5 text-xs text-(--text-muted)">
                {config.orderSection.orderNote}
              </p>
            ) : null}

            <form
              className="mt-4 space-y-2.5"
              onSubmit={(event) => event.preventDefault()}
            >
              <p className="text-xs font-semibold text-(--text-primary)">
                COD Checkout Preview
              </p>
              {[
                {
                  key: "name" as const,
                  label: "Name",
                  placeholder: "Full name",
                },
                {
                  key: "phone" as const,
                  label: "Phone",
                  placeholder: "01XXXXXXXXX",
                },
                {
                  key: "address" as const,
                  label: "Address",
                  placeholder: "Full delivery address",
                },
                {
                  key: "note" as const,
                  label: "Note",
                  placeholder: "Optional order note",
                },
              ].map((field) => (
                <label key={field.key} className="block">
                  <span className="mb-1 block text-xs font-medium text-(--text-primary)">
                    {field.label}
                  </span>
                  <input
                    value={codForm[field.key]}
                    onChange={(event) =>
                      setCodForm((prev) => ({
                        ...prev,
                        [field.key]: event.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
                  />
                </label>
              ))}
              <button
                type="submit"
                className={`inline-flex h-10 w-full items-center justify-center gap-2 text-sm font-semibold text-(--primary-foreground) ${buttonRadius}`}
                style={{ backgroundColor: accent }}
              >
                <ShoppingBag className="size-4" />
                {config.orderSection.ctaLabel.trim() || "অর্ডার নিশ্চিত করুন"}
              </button>
              {config.contactBar.showCallButton ||
              config.contactBar.showWhatsappButton ? (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs text-(--text-muted)">
                  {config.contactBar.showCallButton ? (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3" /> Call button
                    </span>
                  ) : null}
                  {config.contactBar.showWhatsappButton ? (
                    <span
                      className="inline-flex items-center gap-1"
                      style={{ color: accent }}
                    >
                      <MessageCircle className="size-3" /> WhatsApp button
                    </span>
                  ) : null}
                </div>
              ) : null}
            </form>
          </div>
        )
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2">
        <div>
          <p className="text-xs font-semibold text-(--text-primary)">
            Live Preview
          </p>
          <p className="text-xs text-(--text-muted)">
            Click any section to edit it.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-(--border-light) bg-(--bg-app) p-0.5">
          {[
            { value: "mobile" as const, label: "Mobile", Icon: Smartphone },
            { value: "desktop" as const, label: "Desktop", Icon: Monitor },
          ].map(({ value, label, Icon }) => {
            const active = view === value
            return (
              <button
                key={value}
                type="button"
                onClick={() => setView(value)}
                className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium ${
                  active
                    ? "bg-(--bg-surface) text-(--text-primary) shadow-sm"
                    : "text-(--text-muted) hover:text-(--text-primary)"
                }`}
              >
                <Icon className="size-3.5" />
                {label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3 sm:p-5">
        <div
          className={
            view === "mobile"
              ? "mx-auto w-97.5 max-w-full overflow-hidden rounded-[28px] border-4 border-(--border-hover) bg-(--bg-surface) shadow-sm"
              : "mx-auto w-full overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) shadow-sm"
          }
        >
          {view === "desktop" ? (
            <div className="flex items-center gap-2 border-b border-(--border-light) bg-(--bg-table-header) px-3 py-2">
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full border border-(--border-hover) bg-(--bg-surface)" />
                <span className="size-2 rounded-full border border-(--border-hover) bg-(--bg-surface)" />
                <span className="size-2 rounded-full border border-(--border-hover) bg-(--bg-surface)" />
              </div>
              <span className="mx-auto rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-0.5 text-xs text-(--text-muted)">
                {title || "Landing Page Preview"}
              </span>
            </div>
          ) : null}

          <div className="max-h-190 overflow-y-auto bg-(--bg-surface) text-(--text-primary)">
            {config.design.showHeader ? (
              <header className="flex items-center gap-2 border-b border-(--border-light) bg-(--bg-surface) px-4 py-3">
                <span
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-bold text-primary-foreground"
                  style={{ backgroundColor: accent }}
                >
                  {(title || "D").trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-(--text-primary)">
                  {title || "Your Shop"}
                </span>
                {config.contactBar.showCallButton ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-(--border-light) px-2 py-1 text-xs text-(--text-primary)">
                    <Phone className="size-3" /> Call
                  </span>
                ) : null}
                {config.contactBar.showWhatsappButton ? (
                  <span
                    className="inline-flex rounded-md px-2 py-1 text-xs font-semibold text-primary-foreground"
                    style={{ backgroundColor: accent }}
                  >
                    WhatsApp
                  </span>
                ) : null}
              </header>
            ) : null}

            {visibleSections.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-(--text-muted)">
                All sections are hidden. Toggle them in the Layers panel.
              </div>
            ) : (
              visibleSections.map((section) => (
                <PreviewSection
                  key={section.id}
                  section={section}
                  active={selectedSectionId === section.id}
                  onSelect={onSelectSection}
                >
                  {renderSectionContent(section)}
                </PreviewSection>
              ))
            )}

            {config.design.showFooter ? (
              <footer className="border-t border-(--border-light) bg-(--bg-table-header) px-4 py-4 text-center text-xs text-(--text-muted)">
                {title || "Landing Page"} • Cash on Delivery • All Bangladesh
              </footer>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
