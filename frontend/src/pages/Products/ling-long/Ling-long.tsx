import ProblemSection from "@/ProblemSection"
import ProductPreviewSection from "@/components/ProductPreviewSection"
import ContactSection from "@/components/shared/ContactSection"
import Footer from "@/components/shared/Footer"
import LingLongPromoBanner from "@/components/shared/LingLongPromoBanner"
import OrderForm from "@/components/shared/OrderForm"
import ProductIngredientsSection from "@/components/shared/ProductIngredientsSection"
import ProductReviewsSection from "@/components/shared/ProductReviewsSection"
import ProductStickyActions from "@/components/shared/ProductStickyActions"
import WhyChooseUsSection from "@/components/shared/WhyChooseUsSection"
import getProductsById from "@/lib/getProductsById"
import { initStorefrontTracking, trackProductView } from "@/lib/tracking"
import type { Product } from "@/types/product"
import { useEffect, useState, type CSSProperties } from "react"
import {
  getStorefrontProduct,
  type StorefrontProductResponse,
} from "@/lib/storefrontApi"

const pageColors = {
  "--linglong-background": "#ffffff",
  "--linglong-section": "#f7f8fa",
  "--linglong-text": "#171717",
  "--linglong-red": "#e1262f",
  "--linglong-badge": "#fef2f2",
  "--linglong-outline": "#fecaca",
  "--linglong-muted": "#6b7280",
  "--linglong-shadow": "rgba(225, 38, 47, 0.16)",
} as CSSProperties

const styles = {
  appearance: "light" as const,
  bg: "bg-(--linglong-background)",
  sectionBg: "bg-(--linglong-section)",
  textColor: "text-(--linglong-text)",
  primaryTextColor: "text-(--linglong-red)",
  primaryBgColor: "bg-(--linglong-red)",
  badgeBgColor: "bg-(--linglong-badge)",
  badgeOutlineColor: "ring-(--linglong-outline)",
  descriptionTextColor: "text-(--linglong-muted)",
  productImageShadow: "drop-shadow-[0_25px_28px_var(--linglong-shadow)]",
}

const LingLong = () => {
  const product: Product | null = getProductsById("ling-long")
  const [live, setLive] = useState<StorefrontProductResponse | null>(null)

  // Static content renders immediately; live DB values enhance it when ready.
  useEffect(() => {
    const controller = new AbortController()
    getStorefrontProduct("power-zenox", "ling-long", controller.signal)
      .then((data) => {
        setLive(data)
        initStorefrontTracking(data.marketing)
        trackProductView(data.marketing, {
          productId: data.product.id,
          name: data.product.name,
          price: data.product.currentPrice,
        })
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  if (!product) return null

  return (
    <main style={pageColors}>
      <ProductPreviewSection product={product} styles={styles} />
      {product.problems?.length ? (
        <ProblemSection problems={product.problems} theme={styles} />
      ) : null}
      {product.benefits?.length ? (
        <ProblemSection
          title="কেন এই পণ্যটি ব্যবহার করবেন?"
          problems={product.benefits}
          theme={styles}
        />
      ) : null}
      <ProductIngredientsSection product={product} />
      <LingLongPromoBanner />
      <WhyChooseUsSection />
      <ProductReviewsSection />
      <OrderForm
        product={product}
        productId={live?.product.id ?? null}
        unitPrice={live?.product.currentPrice}
        inStock={live?.product.inStock ?? product.in_stock}
        isFreeShipping={live?.product.isFreeShipping}
        maxOrderQty={live?.product.maxOrderQty}
        delivery={live?.delivery}
        marketing={live?.marketing}
        orderNote={live?.storefront.announcement.order_note}
        theme={styles}
        title={`অর্ডার করুন`}
        subtitle="অর্ডার করার পর আমাদের প্রতিনিধি আপনাকে কল করে নিশ্চিত করবেন।"
        styles={{
          formBorderColor: "border-(--linglong-outline)/50",
        }}
      />
      <div className="pb-12 sm:pb-16">
        <ContactSection
          borderColorVar={"var(--linglong-red)"}
          title="যোগাযোগ"
          styles={styles}
          theme={styles}
        />
        <Footer theme={{ sectionBg: "bg-(--linglong-background)" }} />
        <ProductStickyActions
          product={product}
          theme={{ ...styles, sectionBg: "bg-(--linglong-background)" }}
        />
      </div>
    </main>
  )
}

export default LingLong
