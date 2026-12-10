import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router"
import { ArrowRight, MessageCircle, Phone, ShoppingBag, Star } from "lucide-react"
import OrderForm from "@/components/shared/OrderForm"
import { formatBdt } from "@/lib/formatPrice"
import { initStorefrontTracking, trackProductView } from "@/lib/tracking"
import NotFound from "@/pages/NotFound"
import type { Product, ProductTheme } from "@/types/product"
import {
  getStorefrontLanding,
  getStorefrontLandingById,
  productImages,
  productSpecifications,
  StorefrontApiError,
  type PublicProductDetail,
  type StorefrontLandingResponse,
} from "@/lib/storefrontApi"
import {
  DEFAULT_LANDING_PAGE_CONFIG,
  normalizeLandingPageConfig,
  type LandingPageConfig,
} from "@/admin/schemas/landingPageSchema"
import { useStorefrontResource, StorefrontError, StorefrontLoading } from "./ShopStorefrontPage"

function brandColor(value: string | null | undefined, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "")
}

function toOrderFormProduct(product: PublicProductDetail): Product {
  return {
    id: String(product.id),
    slug: product.slug,
    name: product.name,
    brand_name: product.brandName ?? "",
    page_title: product.name,
    category: product.category ?? "",
    form: "order",
    price: {
      currency: "BDT",
      current: product.currentPrice,
      regular: product.regularPrice,
      discount_percent: product.discountPercent,
      display: formatBdt(product.currentPrice),
    },
    badge: product.badge ?? "",
    tagline: "",
    short_description: product.shortDescription ?? "",
    highlights: [],
    specs: productSpecifications(product.specifications).map((row) => ({
      label: `${row.key}: ${row.value}`,
    })),
    images: productImages(product.images),
    benefits: [],
    in_stock: product.inStock,
    order_form: { enabled: true },
    cta: {
      order_label: "অর্ডার করুন",
      call_label: "কল করুন",
      whatsapp_url: "",
    },
  }
}

function Rating({ value }: { value: number }) {
  const rounded = Math.max(0, Math.min(5, Math.round(value)))
  return (
    <span aria-label={`${rounded} / 5`} className="text-sm">
      <span style={{ color: "var(--lp-accent)" }}>{"★".repeat(rounded)}</span>
      <span className="text-black/25">{"☆".repeat(5 - rounded)}</span>
    </span>
  )
}

function pickConfig(raw: unknown): LandingPageConfig {
  try {
    return normalizeLandingPageConfig(raw)
  } catch {
    return DEFAULT_LANDING_PAGE_CONFIG
  }
}

export default function ShopLandingPage() {
  const { shopId, landingId } = useParams<{ shopId: string; landingId?: string }>()
  const numericShopId = shopId && /^[1-9]\d*$/.test(shopId) ? Number(shopId) : null
  const numericLandingId =
    landingId === undefined
      ? undefined
      : /^[1-9]\d*$/.test(landingId)
        ? Number(landingId)
        : null

  const load = useCallback(
    (signal: AbortSignal): Promise<StorefrontLandingResponse> => {
      if (numericShopId === null) {
        return Promise.reject(new StorefrontApiError(404, "Store not found"))
      }
      if (numericLandingId === null) {
        return Promise.reject(new StorefrontApiError(404, "Landing page not found"))
      }
      if (numericLandingId === undefined) {
        return getStorefrontLanding(numericShopId, signal)
      }
      return getStorefrontLandingById(numericShopId, numericLandingId, signal)
    },
    [numericShopId, numericLandingId]
  )

  const { state, retry } = useStorefrontResource(load)
  const [activeImage, setActiveImage] = useState(0)

  useEffect(() => {
    if (state.status !== "ready") return
    initStorefrontTracking(state.data.marketing)
    trackProductView(state.data.marketing, {
      productId: state.data.product.id,
      name: state.data.product.name,
      price: state.data.product.currentPrice,
    })
  }, [state])

  const data = state.status === "ready" ? state.data : null
  const config = useMemo(() => pickConfig(data?.landingPage.config), [data?.landingPage.config])

  const images = useMemo(() => {
    const configured = (config.gallery.images ?? []).filter(
      (value): value is string => typeof value === "string" && value.trim().length > 0
    )
    const product = productImages(data?.product.images)
    return configured.length > 0 ? configured : product
  }, [config.gallery.images, data?.product.images])

  const heroImage =
    (typeof config.hero.heroImageUrl === "string" && config.hero.heroImageUrl) ||
    images[0] ||
    null

  if (numericShopId === null || numericLandingId === null) return <NotFound />
  if (state.status === "loading") {
    return (
      <div className="min-h-screen bg-white">
        <StorefrontLoading />
      </div>
    )
  }
  if (state.status === "notFound") return <NotFound />
  if (state.status === "error") {
    return (
      <div className="min-h-screen bg-white">
        <StorefrontError message={state.message} retry={retry} />
      </div>
    )
  }
  if (!data) return <NotFound />

  const { shop, store, storefront, delivery, marketing, pages, product, landingPage } = data
  const accent = brandColor(config.accentColor, brandColor(storefront.brand_colors.primary, "#0D9488"))
  const phone = store.contact.phone?.trim() || ""
  const whatsapp = store.contact.whatsapp?.trim() || store.contact.phone?.trim() || ""
  const phoneDigits = digitsOnly(phone)
  const waDigits = digitsOnly(whatsapp)
  const specs = productSpecifications(product.specifications)
  const reviews = config.reviews.enabled
    ? (config.reviews.items.length > 0
        ? config.reviews.items.map((item, index) => ({
            id: `lp-${index}`,
            name: item.name,
            location: item.location,
            rating: item.rating,
            comment: item.comment,
          }))
        : (product.reviews ?? []).map((item) => ({
            id: String(item.id),
            name: item.name,
            location: item.location ?? "",
            rating: item.rating,
            comment: item.comment,
          })))
    : []
  const hasDiscount = product.regularPrice > product.currentPrice
  const discountPercent = hasDiscount
    ? Math.max(0, Math.round(((product.regularPrice - product.currentPrice) / product.regularPrice) * 100))
    : 0
  const headline = config.hero.headline.trim() || product.name
  const subheadline = config.hero.subheadline.trim() || product.shortDescription || ""
  const orderTitle = config.orderSection.title.trim() || `আজই ${product.name} অর্ডার করুন`
  const orderSubtitle =
    config.orderSection.subtitle.trim() ||
    "নিচের ফর্মটি সঠিক তথ্য দিয়ে পূরণ করুন, আমরা দ্রুত আপনার সাথে যোগাযোগ করব।"
  const orderNote = config.orderSection.orderNote.trim() || storefront.announcement.order_note || ""
  const ctaLabel = config.orderSection.ctaLabel.trim() || config.hero.ctaText.trim() || "অর্ডার নিশ্চিত করুন"
  const heroCta = config.hero.ctaText.trim() || "অর্ডার করুন"
  const activeIndex = images.length ? activeImage % images.length : 0
  const productTheme: ProductTheme = {
    appearance: "light",
    textColor: "text-[#171717]",
    primaryTextColor: "text-[var(--lp-accent)]",
    primaryBgColor: "bg-[var(--lp-accent)]",
    badgeBgColor: "bg-[var(--lp-accent)]/10",
    sectionBg: "bg-white",
    formBg: "bg-white",
    formBorderColor: "border-[var(--lp-accent)]/20",
  }

  const scrollToOrder = () => {
    document.getElementById("order")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const isMinimal = landingPage.template === "minimal-offer"

  return (
    <div
      className="min-h-screen bg-[#fbfaf8] text-[#171717]"
      style={{ ["--lp-accent" as string]: accent }}
    >
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link to={`/s/${shop.id}`} className="flex min-w-0 items-center gap-3">
            {store.logo ? (
              <img src={store.logo} alt="" className="size-10 shrink-0 rounded-md border border-black/10 object-cover" />
            ) : null}
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-[#171717]">{store.name || shop.name}</span>
              <span className="block truncate text-xs text-black/55">Landing Page</span>
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to={`/s/${shop.id}`}
              className="hidden min-h-9 items-center rounded-md border border-black/10 px-3 text-sm font-medium text-[#171717] hover:bg-black/[0.03] sm:inline-flex"
            >
              সব পণ্য
            </Link>
            {config.contactBar.showCallButton && phoneDigits ? (
              <a
                href={`tel:${phoneDigits}`}
                className="inline-flex min-h-9 items-center gap-2 rounded-md border border-black/10 px-3 text-sm font-medium text-[#171717] hover:bg-black/[0.03]"
              >
                <Phone className="size-4" />
                <span className="hidden sm:inline">কল করুন</span>
              </a>
            ) : null}
            {config.contactBar.showWhatsappButton && waDigits ? (
              <a
                href={`https://wa.me/${waDigits}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-sm font-semibold text-white"
                style={{ backgroundColor: accent }}
              >
                <MessageCircle className="size-4" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            ) : null}
          </div>
        </div>
      </header>

      <main className="pb-24 sm:pb-0">
        <section className={`mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 ${isMinimal ? "" : ""}`}>
          <div className={`grid gap-8 ${isMinimal ? "lg:grid-cols-[1.05fr_.95fr] lg:items-center" : "lg:grid-cols-2 lg:items-center"}`}>
            <div className={isMinimal ? "order-2 lg:order-1" : ""}>
              {config.hero.badge.trim() ? (
                <span
                  className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold"
                  style={{ borderColor: "color-mix(in srgb, var(--lp-accent) 30%, white)", color: accent, backgroundColor: "color-mix(in srgb, var(--lp-accent) 8%, white)" }}
                >
                  {config.hero.badge}
                </span>
              ) : null}
              <h1 className={`mt-4 font-black tracking-tight text-[#111111] ${isMinimal ? "text-3xl leading-tight sm:text-4xl" : "text-4xl leading-[1.05] sm:text-5xl"}`}>
                {headline}
              </h1>
              {subheadline ? (
                <p className="mt-4 max-w-xl text-base leading-7 text-black/68 sm:text-lg">{subheadline}</p>
              ) : null}

              <div className="mt-6 flex flex-wrap items-end gap-3">
                <p className="text-3xl font-bold tabular-nums" style={{ color: accent }}>
                  {formatBdt(product.currentPrice)}
                </p>
                {hasDiscount ? (
                  <>
                    <p className="pb-1 text-lg text-black/40 line-through tabular-nums">
                      {formatBdt(product.regularPrice)}
                    </p>
                    <span className="mb-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold text-white" style={{ backgroundColor: accent }}>
                      {discountPercent}% ছাড়
                    </span>
                  </>
                ) : null}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className={`inline-flex rounded-full px-2.5 py-1 font-medium ${product.inStock ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  {product.inStock ? "স্টকে আছে" : "স্টক নেই"}
                </span>
                {product.isFreeShipping ? (
                  <span className="inline-flex rounded-full bg-black/[0.04] px-2.5 py-1 font-medium text-black/70">ফ্রি ডেলিভারি</span>
                ) : null}
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={scrollToOrder}
                  className="inline-flex min-h-12 items-center gap-2 rounded-md px-6 text-base font-bold text-white"
                  style={{ backgroundColor: accent }}
                >
                  <ShoppingBag className="size-5" />
                  {heroCta}
                </button>
                <p className="text-sm text-black/55">ক্যাশ অন ডেলিভারি • সারাদেশে ডেলিভারি</p>
              </div>

              {!isMinimal && config.benefits.enabled && config.benefits.items.length > 0 ? (
                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {config.benefits.items.slice(0, 4).map((item, index) => (
                    <div key={`${item.title}-${index}`} className="rounded-md border border-black/10 bg-white px-4 py-3">
                      <p className="text-sm font-semibold text-[#171717]">{item.title}</p>
                      {item.description ? <p className="mt-1 text-xs leading-5 text-black/60">{item.description}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className={isMinimal ? "order-1 lg:order-2" : ""}>
              <div className={`overflow-hidden border border-black/10 bg-white ${isMinimal ? "rounded-2xl" : "rounded-3xl"}`}>
                <div className="aspect-[4/4.6] bg-[#f6f3ee]">
                  {heroImage ? (
                    <img src={heroImage} alt={product.name} className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-sm text-black/40">No image</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {isMinimal && config.benefits.enabled && config.benefits.items.length > 0 ? (
          <section className="border-y border-black/10 bg-white">
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <h2 className="text-2xl font-bold text-[#171717]">{config.benefits.title}</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {config.benefits.items.map((item, index) => (
                  <div key={`${item.title}-${index}`} className="rounded-md border border-black/10 bg-[#fbfaf8] p-4">
                    <p className="text-sm font-semibold text-[#171717]">{item.title}</p>
                    {item.description ? <p className="mt-2 text-sm leading-6 text-black/60">{item.description}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {!isMinimal && config.benefits.enabled && config.benefits.items.length > 4 ? (
          <section className="border-y border-black/10 bg-white">
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <h2 className="text-2xl font-bold text-[#171717]">{config.benefits.title}</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {config.benefits.items.slice(4).map((item, index) => (
                  <div key={`${item.title}-more-${index}`} className="rounded-md border border-black/10 bg-[#fbfaf8] p-4">
                    <p className="text-sm font-semibold text-[#171717]">{item.title}</p>
                    {item.description ? <p className="mt-2 text-sm leading-6 text-black/60">{item.description}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {config.gallery.enabled && images.length > 0 ? (
          <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-[#171717]">{config.gallery.title}</h2>
                <p className="mt-1 text-sm text-black/55">পণ্যের আসল ছবি দেখুন</p>
              </div>
            </div>
            <div className={`mt-6 grid gap-4 ${isMinimal ? "lg:grid-cols-[1fr_180px]" : "lg:grid-cols-[180px_1fr] lg:items-start"}`}>
              {images.length > 1 ? (
                <div className={`grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-1 ${isMinimal ? "lg:order-2" : ""}`}>
                  {images.slice(0, 8).map((image, index) => (
                    <button
                      key={`${image}-${index}`}
                      type="button"
                      onClick={() => setActiveImage(index)}
                      className={`aspect-square overflow-hidden rounded-md border ${index === activeIndex ? "border-[var(--lp-accent)]" : "border-black/10"}`}
                      aria-label={`Show image ${index + 1}`}
                    >
                      <img src={image} alt="" className="size-full object-cover" loading="lazy" />
                    </button>
                  ))}
                </div>
              ) : <div className={isMinimal ? "lg:order-2" : ""} />}
              <div className={`overflow-hidden rounded-2xl border border-black/10 bg-white ${isMinimal ? "lg:order-1" : ""}`}>
                <div className="aspect-[4/4.5] bg-[#f6f3ee]">
                  <img src={images[activeIndex]} alt={product.name} className="size-full object-cover" />
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {specs.length > 0 ? (
          <section className="border-y border-black/10 bg-white">
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <h2 className="text-2xl font-bold text-[#171717]">স্পেসিফিকেশন</h2>
              <div className="mt-6 overflow-hidden rounded-md border border-black/10">
                <dl className="divide-y divide-black/10 bg-[#fbfaf8]">
                  {specs.map((row, index) => (
                    <div key={`${row.key}-${index}`} className="grid grid-cols-[minmax(0,180px)_1fr] gap-4 px-4 py-3 text-sm">
                      <dt className="font-medium text-black/55">{row.key}</dt>
                      <dd className="text-[#171717]">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </section>
        ) : null}

        {config.reviews.enabled && reviews.length > 0 ? (
          <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <h2 className="text-2xl font-bold text-[#171717]">{config.reviews.title}</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {reviews.slice(0, 6).map((review) => (
                <article key={review.id} className="rounded-md border border-black/10 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#171717]">{review.name}</p>
                      {review.location ? <p className="text-xs text-black/50">{review.location}</p> : null}
                    </div>
                    <Rating value={review.rating} />
                  </div>
                  <p className="mt-3 text-sm leading-6 text-black/68">{review.comment}</p>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {config.faq.enabled && config.faq.items.length > 0 ? (
          <section className="border-y border-black/10 bg-white">
            <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
              <h2 className="text-2xl font-bold text-[#171717]">{config.faq.title}</h2>
              <div className="mt-6 space-y-3">
                {config.faq.items.map((item, index) => (
                  <details key={`${item.question}-${index}`} className="group rounded-md border border-black/10 bg-[#fbfaf8] px-4 py-3">
                    <summary className="cursor-pointer list-none pr-6 text-sm font-semibold text-[#171717]">
                      <span className="flex items-start justify-between gap-3">
                        <span>{item.question}</span>
                        <span className="mt-0.5 text-black/40 group-open:rotate-45 transition-transform" aria-hidden="true">+</span>
                      </span>
                    </summary>
                    <p className="mt-3 text-sm leading-6 text-black/65">{item.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-[.9fr_1.1fr] lg:items-start">
            <div className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6">
              <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: accent }}>Cash on Delivery</p>
              <h2 className="mt-2 text-2xl font-bold text-[#171717]">{orderTitle}</h2>
              <p className="mt-2 text-sm leading-6 text-black/60">{orderSubtitle}</p>
              <div className="mt-6 space-y-3 text-sm text-black/70">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex size-5 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent }}>
                    <Star className="size-3" />
                  </span>
                  <p>নির্ভরযোগ্য পণ্য ও সহজ অর্ডার প্রক্রিয়া।</p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex size-5 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent }}>
                    <Star className="size-3" />
                  </span>
                  <p>সারাদেশে ক্যাশ অন ডেলিভারি সুবিধা।</p>
                </div>
                {phone ? (
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex size-5 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent }}>
                      <Phone className="size-3" />
                    </span>
                    <p>প্রয়োজনে কল করুন: <a href={`tel:${phoneDigits}`} className="font-semibold" style={{ color: accent }}>{phone}</a></p>
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={scrollToOrder}
                className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-md border border-black/10 px-4 text-sm font-semibold text-[#171717] hover:bg-black/[0.03] lg:hidden"
              >
                অর্ডার ফর্মে যান
                <ArrowRight className="size-4" />
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
              <OrderForm
                product={toOrderFormProduct(product)}
                theme={productTheme}
                styles={{
                  sectionBg: "bg-white",
                  formBg: "bg-white",
                  formBorderColor: "border-[var(--lp-accent)]/20",
                }}
                title={orderTitle}
                subtitle={orderSubtitle}
                productId={product.id}
                unitPrice={product.currentPrice}
                inStock={product.inStock}
                isFreeShipping={product.isFreeShipping}
                maxOrderQty={product.maxOrderQty}
                delivery={delivery}
                marketing={marketing}
                orderNote={orderNote}
                landingPageId={landingPage.id}
                ctaLabel={ctaLabel}
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-black/10 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-3">
          <div>
            <p className="text-base font-bold text-[#171717]">{store.name || shop.name}</p>
            {store.description ? <p className="mt-2 text-sm leading-6 text-black/60">{store.description}</p> : null}
          </div>
          <div>
            <p className="text-sm font-semibold text-[#171717]">যোগাযোগ</p>
            <div className="mt-2 space-y-1 text-sm text-black/65">
              {store.contact.phone ? <p>{store.contact.phone}</p> : null}
              {store.contact.email ? <p>{store.contact.email}</p> : null}
              {store.contact.address ? <p>{store.contact.address}</p> : null}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#171717]">পেজ</p>
            <div className="mt-2 flex flex-col gap-1 text-sm">
              <Link to={`/s/${shop.id}`} className="text-black/65 hover:text-[#171717]">স্টোর হোম</Link>
              {pages.map((page) => (
                <Link key={page.id} to={`/s/${shop.id}/pages/${encodeURIComponent(page.slug)}`} className="text-black/65 hover:text-[#171717]">
                  {page.title}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </footer>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/95 p-3 backdrop-blur sm:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-black/55">{product.name}</p>
            <p className="text-base font-bold tabular-nums" style={{ color: accent }}>{formatBdt(product.currentPrice)}</p>
          </div>
          {config.contactBar.showCallButton && phoneDigits ? (
            <a
              href={`tel:${phoneDigits}`}
              className="inline-flex size-11 items-center justify-center rounded-md border border-black/10 text-[#171717]"
              aria-label="Call"
            >
              <Phone className="size-5" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={scrollToOrder}
            className="inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-bold text-white"
            style={{ backgroundColor: accent }}
          >
            অর্ডার করুন
          </button>
        </div>
      </div>
    </div>
  )
}
