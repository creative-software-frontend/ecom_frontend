import type { CSSProperties } from "react"

import {
  DEFAULT_LANDING_CONFIG,
  type LandingConfig,
} from "@/data/landingConfig"
import AboutSection from "./AboutSection"
import BlogSection from "./BlogSection"
import ClientsSection from "./ClientsSection"
import ContactSection from "./ContactSection"
import FaqSection from "./FaqSection"
import HeroSection from "./HeroSection"
import LandingFooter from "./LandingFooter"
import LandingNavbar from "./LandingNavbar"
import ProductsSection from "./ProductsSection"
import ServicesSection from "./ServicesSection"
import TechStackSection from "./TechStackSection"
import TestimonialsSection from "./TestimonialsSection"
import WorksSection from "./WorksSection"

type LandingThemeStyle = CSSProperties &
  Record<`--landing-${string}`, string>

type LandingPageProps = {
  config?: LandingConfig
}

/**
 * Central landing page composition. Theme tokens are applied once on this
 * wrapper as CSS custom properties, so swapping config.theme recolours every
 * section without touching component code.
 */
export default function LandingPage({
  config = DEFAULT_LANDING_CONFIG,
}: LandingPageProps) {
  const themeStyle: LandingThemeStyle = {
    "--landing-primary": config.theme.primary,
    "--landing-primary-hover": config.theme.primaryHover,
    "--landing-primary-soft": config.theme.primarySoft,
    "--landing-dark-bg": config.theme.darkBg,
    "--landing-dark-surface": config.theme.darkSurface,
    "--landing-surface-soft": config.theme.surfaceSoft,
    "--landing-text-primary": config.theme.textPrimary,
    "--landing-text-muted": config.theme.textMuted,
    "--landing-danger": config.theme.danger,
    "--landing-success": config.theme.success,
  }

  return (
    <div
      style={themeStyle}
      className="min-h-screen bg-white font-sans text-(--landing-text-primary) antialiased"
    >
      <LandingNavbar
        brand={config.brand}
        tagline={config.brandTagline}
        nav={config.nav}
      />
      <main>
        <HeroSection config={config.hero} brand={config.brand} />
        <AboutSection config={config.about} />
        <ServicesSection config={config.services} />
        <WorksSection config={config.works} />
        <ProductsSection config={config.products} />
        <TechStackSection config={config.tech} />
        <TestimonialsSection config={config.testimonials} />
        <ClientsSection config={config.clients} />
        <FaqSection config={config.faq} />
        <ContactSection config={config.contact} />
        <BlogSection config={config.blog} />
      </main>
      <LandingFooter
        config={config.footer}
        brand={config.brand}
        tagline={config.brandTagline}
      />
    </div>
  )
}
