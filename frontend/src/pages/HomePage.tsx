import HomePageView from "@/components/home/HomePageView"
import { DEFAULT_HOME_CONFIG } from "@/data/homeConfig"

/**
 * Root landing page. The whole page is described by DEFAULT_LANDING_CONFIG;
 * a future PlatformHomeSettings API can pass its own config instead.
 */
const HomePage = () => {
  return <HomePageView config={DEFAULT_HOME_CONFIG} />
}

export default HomePage
