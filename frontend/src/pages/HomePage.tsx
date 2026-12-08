import { useEffect } from "react"
import { useLocation } from "react-router"

import HomePageView from "@/components/home/HomePageView"
import { useHomeConfig } from "@/hooks/useHomeConfig"

/**
 * Root landing page. The whole page is described by DEFAULT_HOME_CONFIG.
 * Platform company information (managed by Super Admin) is merged on top
 * so branding, contact details and social links stay in one place.
 */
const HomePage = () => {
  const config = useHomeConfig()
  const { hash } = useLocation()

  // Client-side navigation to `/#section` (for example from the standalone
  // `/contact` page) does not scroll natively, so resolve the anchor once the
  // sections are mounted.
  useEffect(() => {
    if (!hash) return

    const targetId = decodeURIComponent(hash.slice(1))
    const frame = requestAnimationFrame(() => {
      document.getElementById(targetId)?.scrollIntoView({ block: "start" })
    })

    return () => cancelAnimationFrame(frame)
  }, [hash])

  return <HomePageView config={config} />
}

export default HomePage
