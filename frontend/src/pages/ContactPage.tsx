import { useEffect, useMemo } from "react"
import { MotionConfig } from "motion/react"

import ContactSection from "@/components/home/ContactSection"
import HomeFooter from "@/components/home/HomeFooter"
import HomeNavbar from "@/components/home/HomeNavbar"
import type { HomeNavConfig, HomeNavItem } from "@/data/homeConfig"
import { useHomeConfig } from "@/hooks/useHomeConfig"
import { buildHomeThemeStyle } from "@/lib/homeTheme"

/** Section anchors live on the homepage, so prefix them when used here. */
function toHomeAnchor(href: string): string {
  return href.startsWith("#") ? `/${href}` : href
}

function withHomeAnchors(item: HomeNavItem): HomeNavItem {
  return {
    ...item,
    href: toHomeAnchor(item.href),
    children: item.children?.map((child) => ({
      ...child,
      href: toHomeAnchor(child.href),
    })),
  }
}

/**
 * Standalone contact route (`/contact`). Reuses the homepage section so the
 * `/#contact` anchor and this page always render the same form.
 */
export default function ContactPage() {
  const config = useHomeConfig()

  const nav = useMemo<HomeNavConfig>(
    () => ({
      ...config.nav,
      items: config.nav.items.map(withHomeAnchors),
      demoCta: {
        ...config.nav.demoCta,
        href: toHomeAnchor(config.nav.demoCta.href),
      },
    }),
    [config.nav]
  )

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" })
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={buildHomeThemeStyle(config.theme)}
        className="min-h-screen bg-white font-sans text-(--home-text-primary) antialiased"
      >
        <HomeNavbar
          brand={config.brand}
          tagline={config.brandTagline}
          nav={nav}
        />
        <main>
          <ContactSection config={config.contact} />
        </main>
        <HomeFooter
          config={config.footer}
          brand={config.brand}
          tagline={config.brandTagline}
        />
      </div>
    </MotionConfig>
  )
}
