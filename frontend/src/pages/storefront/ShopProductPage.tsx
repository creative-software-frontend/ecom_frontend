import { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router"
import { ArrowLeft } from "lucide-react"
import OrderForm from "@/components/shared/OrderForm"
import { formatBdt } from "@/lib/formatPrice"
import { trackProductView } from "@/lib/tracking"
import NotFound from "@/pages/NotFound"
import type { Product, ProductTheme } from "@/types/product"
import {
  StorefrontApiError,
  getStorefrontProduct,
  productImages,
  productSpecifications,
  type PublicProductDetail,
} from "@/lib/storefrontApi"
import {
  StorefrontError,
  StorefrontLoading,
  StorefrontShell,
  useStorefrontResource,
} from "./ShopStorefrontPage"

const productTheme: ProductTheme = {
  appearance: "light",
  textColor: "text-foreground",
  primaryTextColor: "text-(--sf-primary)",
  primaryBgColor: "bg-(--sf-primary)",
  badgeBgColor: "bg-(--sf-primary)/10",
  sectionBg: "bg-(--sf-bg)",
  formBg: "bg-(--sf-bg)",
  formBorderColor: "border-(--sf-primary)/20",
}

/** Adapt the public DB product to the shared OrderForm's static Product type. */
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
    <span aria-label={`${rounded} / 5`} className="text-(--sf-primary)">
      {"★".repeat(rounded)}
      <span className="text-muted-foreground">{"☆".repeat(5 - rounded)}</span>
    </span>
  )
}

const ShopProductPage = () => {
  const { shopId, productSlug } = useParams<{
    shopId: string
    productSlug: string
  }>()
  const [activeImage, setActiveImage] = useState(0)
  const numericShopId =
    shopId && /^[1-9]\d*$/.test(shopId) ? Number(shopId) : null
  const load = useCallback(
    (signal: AbortSignal) =>
      numericShopId === null
        ? Promise.reject(new StorefrontApiError(404, "Store not found"))
        : getStorefrontProduct(numericShopId, productSlug ?? "", signal),
    [numericShopId, productSlug]
  )
  const { state, retry } = useStorefrontResource(load)

  useEffect(() => {
    if (state.status !== "ready") return
    const { product, marketing } = state.data
    trackProductView(marketing, {
      productId: product.id,
      name: product.name,
      price: product.currentPrice,
    })
  }, [state])

  if (numericShopId === null || !productSlug || state.status === "notFound") {
    return <NotFound />
  }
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

  const { product, shop, storefront } = state.data
  const images = productImages(product.images)
  const specifications = productSpecifications(product.specifications)
  const imageIndex = images.length ? activeImage % images.length : 0
  const backHref = `/s/${shop.id}`

  return (
    <StorefrontShell data={state.data}>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Link
          to={backHref}
          className="inline-flex min-h-10 items-center gap-2 rounded text-sm font-semibold text-(--sf-primary) hover:underline"
        >
          <ArrowLeft className="size-4" /> সব পণ্য
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <section aria-label="পণ্যের ছবি">
            <div className="aspect-square overflow-hidden rounded-2xl border border-border bg-muted">
              {images[imageIndex] ? (
                <img
                  src={images[imageIndex]}
                  alt={product.name}
                  className="size-full object-cover"
                />
              ) : (
                <span className="flex size-full items-center justify-center text-muted-foreground">
                  ছবি নেই
                </span>
              )}
            </div>
            {images.length > 1 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    onClick={() => setActiveImage(index)}
                    aria-label={`${index + 1} নম্বর ছবি দেখুন`}
                    aria-pressed={index === imageIndex}
                    className={`size-16 overflow-hidden rounded-lg border-2 ${index === imageIndex ? "border-(--sf-primary)" : "border-border"}`}
                  >
                    <img
                      src={image}
                      alt=""
                      className="size-full object-cover"
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <section>
            {product.badge ? (
              <span className="inline-block rounded-md bg-(--sf-primary) px-3 py-1 text-xs font-bold text-background">
                {product.badge}
              </span>
            ) : null}
            <h1 className="mt-3 text-3xl font-black sm:text-4xl">
              {product.name}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {[product.brandName, product.category, product.subcategory]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <strong className="text-3xl text-(--sf-primary)">
                {formatBdt(product.currentPrice)}
              </strong>
              {product.regularPrice > product.currentPrice ? (
                <s className="text-lg text-muted-foreground">
                  {formatBdt(product.regularPrice)}
                </s>
              ) : null}
              <span
                className={`rounded-md px-2 py-1 text-xs font-bold ${product.inStock ? "bg-(--sf-primary)/10 text-(--sf-primary)" : "bg-muted text-muted-foreground"}`}
              >
                {product.inStock
                  ? `স্টক আছে (${product.stockQuantity})`
                  : "স্টক নেই"}
              </span>
            </div>
            {product.shortDescription ? (
              <p className="mt-5 leading-relaxed whitespace-pre-line text-muted-foreground">
                {product.shortDescription}
              </p>
            ) : null}
            {product.description ? (
              <p className="mt-4 leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            ) : null}

            {specifications.length ? (
              <div className="mt-8">
                <h2 className="mb-3 text-lg font-black">স্পেসিফিকেশন</h2>
                <dl className="divide-y divide-border rounded-xl border border-border">
                  {specifications.map((row, index) => (
                    <div
                      key={`${row.key}-${index}`}
                      className="flex justify-between gap-4 px-4 py-3 text-sm"
                    >
                      <dt className="text-muted-foreground">{row.key}</dt>
                      <dd className="text-right font-semibold">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}

            {product.reviews.length ? (
              <div className="mt-8">
                <h2 className="mb-3 text-lg font-black">রিভিউ</h2>
                <ul className="space-y-3">
                  {product.reviews.map((review) => (
                    <li
                      key={review.id}
                      className="rounded-xl border border-border p-4 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong>{review.name}</strong>
                        <Rating value={review.rating} />
                      </div>
                      {review.location ? (
                        <p className="text-xs text-muted-foreground">
                          {review.location}
                        </p>
                      ) : null}
                      <p className="mt-2 leading-relaxed">{review.comment}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>
      </div>

      <OrderForm
        product={toOrderFormProduct(product)}
        theme={productTheme}
        styles={{
          sectionBg: "bg-(--sf-bg)",
          formBg: "bg-(--sf-bg)",
          formBorderColor: "border-(--sf-primary)/20",
        }}
        title={`আজই ${product.name} অর্ডার করুন`}
        productId={product.id}
        unitPrice={product.currentPrice}
        inStock={product.inStock}
        isFreeShipping={product.isFreeShipping}
        maxOrderQty={product.maxOrderQty}
        delivery={state.data.delivery}
        marketing={state.data.marketing}
        orderNote={storefront.announcement.order_note}
      />
    </StorefrontShell>
  )
}

export default ShopProductPage
