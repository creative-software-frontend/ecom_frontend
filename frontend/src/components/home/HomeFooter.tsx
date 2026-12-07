import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ArrowUpRight, ChevronUp, Mail, MapPin, Phone } from "lucide-react"
import SiWhatsapp from "@icons-pack/react-simple-icons/icons/SiWhatsapp"

import type { HomeFooterConfig } from "@/data/homeConfig"
import BrandMark from "./BrandMark"
import HomeAction from "./HomeAction"
import HomeBadge from "./HomeBadge"
import { Reveal } from "./MotionReveal"
import SocialIcon from "./SocialIcon"

type HomeFooterProps = {
  config: HomeFooterConfig
  brand: string
  tagline: string
}

export default function HomeFooter({
  config,
  brand,
  tagline,
}: HomeFooterProps) {
  const [showBackToTop, setShowBackToTop] = useState(false)

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 500)
    window.addEventListener("scroll", onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <footer id="footer" className="bg-(--home-dark-bg) text-white">
      <div className="mx-auto w-full max-w-7xl px-4 pt-14 sm:px-6 lg:px-8 lg:pt-16">
        <Reveal className="relative overflow-hidden rounded-2xl border border-white/10 bg-(--home-dark-surface) px-6 py-10 sm:px-10 lg:px-14 lg:py-14">
          <svg
            aria-hidden="true"
            viewBox="0 0 220 220"
            fill="none"
            stroke="currentColor"
            strokeWidth="7"
            className="pointer-events-none absolute -right-10 -bottom-20 size-72 text-white/5"
          >
            <path d="M46 22h54c50 0 82 34 82 88s-32 88-82 88H46V22Z" />
            <path d="M86 60h16c27 0 44 19 44 50s-17 50-44 50H86V60Z" />
            <rect x="164" y="12" width="30" height="30" rx="8" />
          </svg>

          <div className="relative max-w-2xl">
            <HomeBadge variant="dark">{config.ctaBanner.badge}</HomeBadge>
            <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl">
              {config.ctaBanner.title}
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/60">
              {config.ctaBanner.subtitle}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <HomeAction
                href={config.ctaBanner.primaryCta.href}
                className="inline-flex items-center gap-2 rounded-full bg-(--home-primary) px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-(--home-primary-hover)"
              >
                {config.ctaBanner.primaryCta.label}
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </HomeAction>
              <HomeAction
                href={config.ctaBanner.secondaryCta.href}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white transition-colors hover:border-white/40 hover:bg-white/5"
              >
                {config.ctaBanner.secondaryCta.label}
              </HomeAction>
            </div>
          </div>
        </Reveal>

        <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:gap-12">
          <div>
            <div className="flex items-center gap-3">
              <BrandMark className="size-10" />
              <div>
                <p className="text-xl font-bold tracking-tight text-white">
                  {brand}
                </p>
                <p className="text-xs text-white/45">{tagline}</p>
              </div>
            </div>
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/50">
              {config.description}
            </p>
            <div className="mt-6 space-y-3 text-sm text-white/60">
              <a
                href={`tel:${config.contact.phone.replace(/\s+/g, "")}`}
                className="flex items-center gap-2.5 transition-colors hover:text-white"
              >
                <Phone className="size-4 text-white/40" aria-hidden="true" />
                {config.contact.phone}
              </a>
              <a
                href={`mailto:${config.contact.email}`}
                className="flex items-center gap-2.5 transition-colors hover:text-white"
              >
                <Mail className="size-4 text-white/40" aria-hidden="true" />
                {config.contact.email}
              </a>
              <p className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-white/40"
                  aria-hidden="true"
                />
                {config.contact.address}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {config.socials.map((social) => (
                <HomeAction
                  key={social.id}
                  href={social.href}
                  ariaLabel={social.label}
                  className="inline-flex size-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/60 transition-colors hover:border-(--home-primary) hover:bg-(--home-primary) hover:text-white"
                >
                  <SocialIcon id={social.id} className="size-4" />
                </HomeAction>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase">
              {config.servicesTitle}
            </h3>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {config.services.map((service) => (
                <span
                  key={service}
                  className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/50 transition-colors hover:border-white/25 hover:text-white/80"
                >
                  {service}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase">
              {config.productsTitle}
            </h3>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {config.products.map((product) => (
                <span
                  key={product}
                  className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/50 transition-colors hover:border-white/25 hover:text-white/80"
                >
                  {product}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase">
              {config.linksTitle}
            </h3>
            <ul className="mt-4 space-y-2.5">
              {config.links.map((link) => (
                <li key={`${link.label}-${link.href}`}>
                  <HomeAction
                    href={link.href}
                    className="text-sm text-white/50 transition-colors hover:text-white"
                  >
                    {link.label}
                  </HomeAction>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 py-6 text-center sm:flex-row sm:text-left">
          <p className="text-xs text-white/40">{config.copyright}</p>
          <p className="text-xs text-white/30">{tagline}</p>
        </div>
      </div>

      <div className="fixed right-4 bottom-6 z-40 flex flex-col items-center gap-3 sm:right-6">
        <AnimatePresence>
          {showBackToTop ? (
            <motion.button
              type="button"
              onClick={scrollToTop}
              initial={{ opacity: 0, scale: 0.8, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8, y: 8 }}
              aria-label={config.backToTopLabel}
              className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-(--home-text-primary) shadow-lg transition-colors hover:text-(--home-primary)"
            >
              <ChevronUp className="size-4" aria-hidden="true" />
            </motion.button>
          ) : null}
        </AnimatePresence>

        <HomeAction
          href={config.whatsapp.href}
          ariaLabel={config.whatsapp.label}
          className="inline-flex size-12 items-center justify-center rounded-full bg-(--home-success) text-white shadow-[0_16px_30px_-12px_var(--home-success)] transition-[filter] hover:brightness-90"
        >
          <SiWhatsapp
            className="size-5"
            color="currentColor"
            aria-hidden="true"
          />
        </HomeAction>
      </div>
    </footer>
  )
}
