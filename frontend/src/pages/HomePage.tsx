import LandingPage from "@/components/landing/LandingPage"
import { DEFAULT_LANDING_CONFIG } from "@/data/landingConfig"

/**
 * Root landing page. The whole page is described by DEFAULT_LANDING_CONFIG;
 * a future PlatformLandingSettings API can pass its own config instead.
 */
const HomePage = () => {
  return <LandingPage config={DEFAULT_LANDING_CONFIG} />
}

export default HomePage
