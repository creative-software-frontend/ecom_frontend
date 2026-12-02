import ProblemSection from "@/ProblemSection"
import ProductPreviewSection from "@/components/ProductPreviewSection"
import ContactSection from "@/components/shared/ContactSection"
import Footer from "@/components/shared/Footer"
import OrderForm from "@/components/shared/OrderForm"
import ProductPromoSection from "@/components/shared/ProductPromoSection"
import ProductStickyActions from "@/components/shared/ProductStickyActions"
import ProductTrustSection from "@/components/shared/ProductTrustSection"
import getProductsById from "@/lib/getProductsById"
import { initStorefrontTracking, trackProductView } from "@/lib/tracking"
import type { Product } from "@/types/product"
import { useEffect, useState, type CSSProperties } from "react"
import {
  getStorefrontProduct,
  type StorefrontProductResponse,
} from "@/lib/storefrontApi"

const pageColors = {
  "--jingseng-dark": "#0a0908",
  "--jingseng-brown": "#241a12",
  "--jingseng-section": "#140d1b",
  "--jingseng-gold": "#d9b45f",
  "--jingseng-gold-shadow": "rgba(217, 180, 95, 0.3)",
} as CSSProperties

const styles = {
  bg: "bg-linear-to-br from-(--jingseng-dark) via-(--jingseng-brown) to-(--jingseng-dark)",
  sectionBg: "bg-(--jingseng-section)",
  textColor: "text-white",
  primaryTextColor: "text-(--jingseng-gold)",
  primaryBgColor: "bg-(--jingseng-gold)",
  badgeBgColor: "bg-(--jingseng-gold)/30",
  productImageShadow: "drop-shadow-[0_1px_80px_var(--jingseng-gold-shadow)]",
}
const whyChooseSectionStyles = {
  sectionBg: "bg-(--jingseng-dark)",
}

const JingsengPlus = () => {
  const product: Product | null = getProductsById("jingseng-plus")
  const [live, setLive] = useState<StorefrontProductResponse | null>(null)

  // Static content renders immediately; live DB values enhance it when ready.
  useEffect(() => {
    const controller = new AbortController()
    getStorefrontProduct("power-zenox", "jingseng-plus", controller.signal)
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
      {/* {product.problems?.length ? (
        <ProblemSection problems={product.problems} theme={styles} />
      ) : null} */}
      <ProblemSection
        title="কেন JINGSENG PLUS?"
        problems={product.benefits}
        theme={styles}
        sectionStyles={whyChooseSectionStyles}
      />
      <ProductPromoSection product={product} />
      <ProductTrustSection
        product={product}
        theme={{
          ...styles,
          sectionBg: "bg-(--jingseng-brown)",
          badgeBgColor: "bg-(--jingseng-gold)/20",
        }}
        title="🔒 সম্পূর্ণ গোপন ডেলিভারি"
      />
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
        theme={{ ...styles, textColor: "text-black" }}
        title={`আজই আপনার ${product.brand_name} অর্ডার করুন`}
        subtitle="অর্ডার করার পর আমাদের প্রতিনিধি আপনাকে কল করে নিশ্চিত করবেন।"
        styles={{
          sectionBg: "bg-(--jingseng-dark)",
          formBg: "bg-(--jingseng-brown)/40",
          formBorderColor: "border-(--jingseng-gold)/20",
        }}
      />
      <div className="pb-12 sm:pb-16">
        <ContactSection
          borderColorVar={"var(--jingseng-gold)"}
          title="যেকোনো প্রয়োজনে যোগাযোগ করুন"
          styles={whyChooseSectionStyles}
        />
        <Footer
          // classNames="bg-(--ultrahot-background)"
          theme={{ sectionBg: "bg-(--jingseng-dark)" }}
        />
        <ProductStickyActions
          product={product}
          theme={{ ...styles, sectionBg: "bg-(--jingseng-dark)" }}
        />
      </div>
    </main>
  )
}

export default JingsengPlus
