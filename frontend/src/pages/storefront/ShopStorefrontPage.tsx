import {
  useCallback,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"
import { Link, useParams } from "react-router"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { formatBdt } from "@/lib/formatPrice"
import { initStorefrontTracking } from "@/lib/tracking"
import NotFound from "@/pages/NotFound"
import {
  isAbortError,
  productImages,
  StorefrontApiError,
  getStorefront,
  type PublicProduct,
  type PublicShop,
  type PublicShopShell,
  type StorefrontResponse,
} from "@/lib/storefrontApi"

export type StorefrontData = PublicShopShell & { shop: PublicShop }

type ResourceState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "notFound" }
  | { status: "error"; message: string }

/** Shared fetch lifecycle: abort on unmount, distinguish 404, allow retry. */
export function useStorefrontResource<T>(
  load: (signal: AbortSignal) => Promise<T>
) {
  const [state, setState] = useState<ResourceState<T>>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: "loading" })
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: "ready", data })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return
        if (error instanceof StorefrontApiError && error.status === 404) {
          setState({ status: "notFound" })
          return
        }
        setState({
          status: "error",
          message:
            error instanceof Error && error.message
              ? error.message
              : "লোড করা যায়নি। আবার চেষ্টা করুন।",
        })
      })
    return () => controller.abort()
  }, [load, attempt])

  return { state, retry: () => setAttempt((value) => value + 1) }
}

function brandColor(value: string, fallback: string): string {
  return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
}

function httpUrl(value: string): string | null {
  const trimmed = value.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : null
}

function internalPath(value: string): string | null {
  const trimmed = value.trim()
  return trimmed.startsWith("/") && !trimmed.startsWith("//")
    ? trimmed
    : null
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "")
}

export function StorefrontShell({
  data,
  children,
}: {
  data: StorefrontData
  children: ReactNode
}) {
  const { store, storefront, pages } = data

  useEffect(() => {
    initStorefrontTracking(data.marketing)
  }, [data.marketing])

  const primary = brandColor(storefront.brand_colors.primary, "var(--primary)")
  const background = brandColor(
    storefront.brand_colors.background,
    "var(--background)"
  )
  const style = {
    "--sf-primary": primary,
    "--sf-bg": background,
  } as CSSProperties
  const phoneDigits = digitsOnly(store.contact.phone || store.contact.whatsapp)
  const whatsappDigits = digitsOnly(store.contact.whatsapp)
  const socialLinks = [
    { label: "Facebook", url: httpUrl(store.social.facebook) },
    { label: "Instagram", url: httpUrl(store.social.instagram) },
    { label: "YouTube", url: httpUrl(store.social.youtube) },
    { label: "TikTok", url: httpUrl(store.social.tiktok) },
  ].filter((link): link is { label: string; url: string } => link.url !== null)
  const showMarquee =
    storefront.announcement.enabled &&
    Boolean(storefront.announcement.marquee_text.trim())

  return (
    <div style={style} className="min-h-screen bg-(--sf-bg) text-foreground">
      {showMarquee ? (
        <>
          <style>{`
            @keyframes sf-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
            @media (prefers-reduced-motion: reduce) { .sf-marquee-track { animation: none !important; } }
          `}</style>
          <div
            className="overflow-hidden bg-(--sf-primary) py-2 text-center text-sm font-bold text-background"
            role="status"
          >
            <div
              className="sf-marquee-track flex w-max gap-8 whitespace-nowrap"
              style={{ animation: "sf-marquee 18s linear infinite" }}
            >
              <span>{storefront.announcement.marquee_text}</span>
              <span aria-hidden="true">
                {storefront.announcement.marquee_text}
              </span>
            </div>
          </div>
        </>
      ) : null}

      <header className="border-b border-border bg-(--sf-bg)">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-5 sm:px-6">
          <Link
            to={`/s/${encodeURIComponent(data.shop.slug)}`}
            className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--sf-primary)"
          >
            {store.logo ? (
              <img
                src={store.logo}
                alt=""
                className="size-12 shrink-0 rounded-lg object-cover"
              />
            ) : null}
            <span className="min-w-0">
              <strong className="block truncate text-xl text-(--sf-primary)">
                {store.name || data.shop.name}
              </strong>
              {store.tagline ? (
                <span className="block truncate text-xs text-muted-foreground">
                  {store.tagline}
                </span>
              ) : null}
            </span>
          </Link>
          {pages.length ? (
            <nav aria-label="Store pages" className="ml-auto flex flex-wrap gap-4">
              {pages.map((page) => (
                <Link
                  key={page.id}
                  to={`/s/${encodeURIComponent(data.shop.slug)}/pages/${encodeURIComponent(page.slug)}`}
                  className="text-sm font-semibold text-(--sf-primary) hover:underline"
                >
                  {page.title}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </header>

      <main>{children}</main>

      <footer className="border-t border-border bg-(--sf-bg)">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-3 sm:px-6">
          <section>
            <h2 className="text-sm font-black tracking-wide uppercase">
              যোগাযোগ
            </h2>
            <address className="mt-3 space-y-1 text-sm not-italic text-muted-foreground">
              {store.contact.phone ? (
                <p>
                  <a href={`tel:${phoneDigits}`}>{store.contact.phone}</a>
                </p>
              ) : null}
              {store.contact.email ? (
                <p>
                  <a href={`mailto:${store.contact.email}`}>
                    {store.contact.email}
                  </a>
                </p>
              ) : null}
              {store.contact.address ? <p>{store.contact.address}</p> : null}
              {httpUrl(store.contact.google_maps_url) ? (
                <p>
                  <a
                    href={httpUrl(store.contact.google_maps_url) ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Google Maps
                  </a>
                </p>
              ) : null}
            </address>
          </section>
          <section>
            <h2 className="text-sm font-black tracking-wide uppercase">
              দ্রুত লিংক
            </h2>
            <div className="mt-3 flex flex-col gap-2 text-sm">
              <Link
                to={`/s/${encodeURIComponent(data.shop.slug)}`}
                className="w-fit text-(--sf-primary) hover:underline"
              >
                সব পণ্য
              </Link>
              {pages.map((page) => (
                <Link
                  key={page.id}
                  to={`/s/${encodeURIComponent(data.shop.slug)}/pages/${encodeURIComponent(page.slug)}`}
                  className="w-fit text-(--sf-primary) hover:underline"
                >
                  {page.title}
                </Link>
              ))}
              {whatsappDigits.length >= 8 ? (
                <a
                  href={`https://wa.me/${whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-fit text-(--sf-primary) hover:underline"
                >
                  WhatsApp
                </a>
              ) : null}
            </div>
          </section>
          {socialLinks.length ? (
            <section>
              <h2 className="text-sm font-black tracking-wide uppercase">
                সোশ্যাল
              </h2>
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                {socialLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-(--sf-primary) hover:underline"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </footer>
    </div>
  )
}

export function StorefrontLoading() {
  return (
    <div
      className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6"
      role="status"
      aria-live="polite"
    >
      <div className="h-8 w-48 animate-pulse rounded bg-muted" />
      <div className="h-48 animate-pulse rounded-2xl bg-muted" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((item) => (
          <div key={item} className="h-72 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
      <span className="sr-only">লোড হচ্ছে…</span>
    </div>
  )
}

export function StorefrontError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <p className="text-lg font-bold" role="alert">
        {message}
      </p>
      <Button
        type="button"
        onClick={retry}
        className="mt-6 bg-(--sf-primary) text-background"
      >
        <RefreshCw className="size-4" /> আবার চেষ্টা করুন
      </Button>
    </div>
  )
}

function ProductGrid({
  products,
  shopSlug,
}: {
  products: PublicProduct[]
  shopSlug: string
}) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h2 className="mb-6 text-2xl font-black text-(--sf-primary)">
        আমাদের পণ্য
      </h2>
      {products.length === 0 ? (
        <p className="text-muted-foreground">এখনো কোনো পণ্য প্রকাশিত হয়নি।</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const images = productImages(product.images)
            return (
              <Link
                key={product.id}
                to={`/s/${encodeURIComponent(shopSlug)}/p/${encodeURIComponent(product.slug)}`}
                className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--sf-primary)"
                aria-label={`${product.name} বিস্তারিত দেখুন`}
              >
                <Card className="h-full overflow-hidden pt-0 transition-shadow hover:shadow-lg">
                  <div className="relative aspect-square bg-muted">
                    {images[0] ? (
                      <img
                        src={images[0]}
                        alt={product.name}
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <span className="flex size-full items-center justify-center text-sm text-muted-foreground">
                        ছবি নেই
                      </span>
                    )}
                    {product.badge ? (
                      <span className="absolute top-3 left-3 rounded-md bg-(--sf-primary) px-2 py-1 text-xs font-bold text-background">
                        {product.badge}
                      </span>
                    ) : null}
                  </div>
                  <div className="space-y-2 p-4">
                    <CardTitle className="text-lg">{product.name}</CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-(--sf-primary)">
                        {formatBdt(product.currentPrice)}
                      </strong>
                      {product.regularPrice > product.currentPrice ? (
                        <s className="text-sm text-muted-foreground">
                          {formatBdt(product.regularPrice)}
                        </s>
                      ) : null}
                    </div>
                    <p className="text-xs font-semibold text-muted-foreground">
                      {product.inStock ? "স্টক আছে" : "স্টক নেই"}
                    </p>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}

function Banner({ banner }: { banner: StorefrontResponse["storefront"]["banners"][number] }) {
  const image = (
    <img
      src={banner.imageUrl}
      alt={banner.altText}
      className="h-full w-full object-cover"
    />
  )
  const internal = internalPath(banner.linkUrl)
  const external = httpUrl(banner.linkUrl)
  const className = "block h-full w-full rounded-2xl overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--sf-primary)"

  if (internal) {
    return (
      <Link to={internal} className={className} aria-label={banner.altText}>
        {image}
      </Link>
    )
  }
  if (external) {
    return (
      <a
        href={external}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        aria-label={banner.altText}
      >
        {image}
      </a>
    )
  }
  return <div className={className}>{image}</div>
}

const ShopStorefrontPage = () => {
  const { shopSlug } = useParams<{ shopSlug: string }>()
  const slug = shopSlug?.trim() ?? ""
  const load = useCallback(
    (signal: AbortSignal) =>
      slug === ""
        ? Promise.reject(new StorefrontApiError(404, "Store not found"))
        : getStorefront(slug, signal),
    [slug]
  )
  const { state, retry } = useStorefrontResource(load)

  if (slug === "" || state.status === "notFound") return <NotFound />
  if (state.status === "loading") {
    return (
      <div className="min-h-screen bg-background">
        <StorefrontLoading />
      </div>
    )
  }
  if (state.status === "error") {
    return (
      <div className="min-h-screen bg-background">
        <StorefrontError message={state.message} retry={retry} />
      </div>
    )
  }

  const data = state.data
  return (
    <StorefrontShell data={data}>
      {data.storefront.banners.length ? (
        <section
          aria-label="অফার"
          className="mx-auto grid max-w-6xl gap-4 px-4 pt-10 sm:grid-cols-2 sm:px-6"
        >
          {data.storefront.banners.map((banner) => (
            <div key={banner.id} className="h-40 sm:h-52">
              <Banner banner={banner} />
            </div>
          ))}
        </section>
      ) : null}
      <ProductGrid products={data.products} shopSlug={data.shop.slug} />
    </StorefrontShell>
  )
}

export default ShopStorefrontPage
