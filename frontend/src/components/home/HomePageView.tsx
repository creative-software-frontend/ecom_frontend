import { MotionConfig } from "motion/react"

import { DEFAULT_HOME_CONFIG, type HomeConfig } from "@/data/homeConfig"
import { buildHomeThemeStyle } from "@/lib/homeTheme"
import AboutSection from "./AboutSection"
import BlogSection from "./BlogSection"
import ClientsSection from "./ClientsSection"
import ContactSection from "./ContactSection"
import FaqSection from "./FaqSection"
import HeroSection from "./HeroSection"
import HomeFooter from "./HomeFooter"
import HomeNavbar from "./HomeNavbar"
import ServicesSection from "./ServicesSection"
import TechStackSection from "./TechStackSection"
import TestimonialsSection from "./TestimonialsSection"
import WorksSection from "./WorksSection"

type HomePageViewProps = {
  config?: HomeConfig
}

/**
 * Central homepage composition. Theme tokens are applied once on this
 * wrapper as CSS custom properties, so swapping config.theme recolours every
 * section without touching component code.
 */
export default function HomePageView({
  config = DEFAULT_HOME_CONFIG,
}: HomePageViewProps) {
  const themeStyle = buildHomeThemeStyle(config.theme)

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={themeStyle}
        className="min-h-screen bg-white font-sans text-(--home-text-primary) antialiased"
      >
        <HomeNavbar
          brand={config.brand}
          tagline={config.brandTagline}
          nav={config.nav}
        />
        <main>
          <HeroSection config={config.hero} brand={config.brand} />
          <AboutSection config={config.about} />
          <ServicesSection config={config.services} />
          <WorksSection config={config.works} />
          <TechStackSection config={config.tech} />
          <TestimonialsSection config={config.testimonials} />
          <ClientsSection config={config.clients} />
          <FaqSection config={config.faq} />
          <ContactSection config={config.contact} />
          <BlogSection config={config.blog} />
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
