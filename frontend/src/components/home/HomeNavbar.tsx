import { useEffect, useRef, useState } from "react"
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Download,
  Menu,
  X,
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import type { HomeNavConfig } from "@/data/homeConfig"
import AppIcon from "./AppIcon"
import HomeAction from "./HomeAction"

type HomeNavbarProps = {
  brand: string
  tagline: string
  nav: HomeNavConfig
}

type DropdownKey = "service" | "products" | "industries" | "resources" | null

export default function HomeNavbar({ brand, tagline, nav }: HomeNavbarProps) {
  const [activeDropdown, setActiveDropdown] = useState<DropdownKey>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openMobileGroup, setOpenMobileGroup] = useState<string | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleMouseEnter = (key: DropdownKey) => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    setActiveDropdown(key)
  }

  const handleMouseLeave = () => {
    closeTimer.current = setTimeout(() => {
      setActiveDropdown(null)
    }, 150)
  }

  useEffect(() => {
    if (!mobileOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [mobileOpen])

  const closeMobile = () => {
    setMobileOpen(false)
    setOpenMobileGroup(null)
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/95 backdrop-blur-xl">
      <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Brand Logo Structure */}
        <HomeAction
          href="#home"
          className="flex shrink-0 items-center gap-3 rounded-md bg-[#1e1b4b] px-4 py-2 shadow-[0_2px_8px_rgba(30,27,75,0.18)]"
          ariaLabel={`${brand} home`}
        >
          {nav.logoUrl ? (
            <img
              src={nav.logoUrl}
              alt={brand}
              className="h-9 w-auto max-w-40 object-contain"
              onError={(e) => {
                // Image load fail fallback
                e.currentTarget.style.display = "none"
                if (e.currentTarget.nextElementSibling) {
                  e.currentTarget.nextElementSibling.classList.remove("hidden")
                }
              }}
            />
          ) : null}
          {/* Text mark fallback if image missing */}
          <span
            className={`flex flex-col leading-none ${nav.logoUrl ? "hidden" : ""}`}
          >
            <span className="text-xl font-black tracking-tight text-(--home-primary)">
              {brand}
            </span>
            <span className="mt-1 hidden text-xs font-semibold text-(--home-text-muted) sm:block">
              {tagline}
            </span>
          </span>
        </HomeAction>

        {/* Desktop Primary Nav Bar */}
        <nav className="hidden items-center gap-1 xl:flex" aria-label="Primary">
          <a
            href="#home"
            className="rounded-full px-3.5 py-2 text-sm font-medium text-(--home-text-muted) transition-colors hover:text-(--home-primary)"
          >
            Home
          </a>

          {/* 1. Service Item */}
          <div
            className="relative"
            onMouseEnter={() => handleMouseEnter("service")}
            onMouseLeave={handleMouseLeave}
          >
            <a
              href="#services"
              className={`flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                activeDropdown === "service"
                  ? "text-(--home-primary)"
                  : "text-(--home-text-muted) hover:text-(--home-primary)"
              }`}
            >
              Service
              <ChevronDown
                className={`size-3.5 transition-transform duration-200 ${
                  activeDropdown === "service" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </a>
          </div>

          {/* 2. Products Item */}
          <div
            className="relative"
            onMouseEnter={() => handleMouseEnter("products")}
            onMouseLeave={handleMouseLeave}
          >
            <a
              href="#products"
              className={`flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                activeDropdown === "products"
                  ? "text-(--home-primary)"
                  : "text-(--home-text-muted) hover:text-(--home-primary)"
              }`}
            >
              Products
              <ChevronDown
                className={`size-3.5 transition-transform duration-200 ${
                  activeDropdown === "products" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </a>
          </div>

          {/* 3. Industries Item */}
          <div
            className="relative"
            onMouseEnter={() => handleMouseEnter("industries")}
            onMouseLeave={handleMouseLeave}
          >
            <a
              href="#works"
              className={`flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                activeDropdown === "industries"
                  ? "text-(--home-primary)"
                  : "text-(--home-text-muted) hover:text-(--home-primary)"
              }`}
            >
              Industries
              <ChevronDown
                className={`size-3.5 transition-transform duration-200 ${
                  activeDropdown === "industries" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </a>
          </div>

          {/* 4. Resources Item */}
          <div
            className="relative"
            onMouseEnter={() => handleMouseEnter("resources")}
            onMouseLeave={handleMouseLeave}
          >
            <a
              href="#blog"
              className={`flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                activeDropdown === "resources"
                  ? "text-(--home-primary)"
                  : "text-(--home-text-muted) hover:text-(--home-primary)"
              }`}
            >
              Resources
              <ChevronDown
                className={`size-3.5 transition-transform duration-200 ${
                  activeDropdown === "resources" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </a>
          </div>

          <a
            href="#about"
            className="rounded-full px-3.5 py-2 text-sm font-medium text-(--home-text-muted) transition-colors hover:text-(--home-primary)"
          >
            About
          </a>

          <a
            href="#contact"
            className="rounded-full px-3.5 py-2 text-sm font-medium text-(--home-text-muted) transition-colors hover:text-(--home-primary)"
          >
            Contact
          </a>
        </nav>

        {/* Action CTAs */}
        <div className="hidden items-center gap-3 xl:flex">
          <HomeAction
            href={nav.loginLink.href}
            className="rounded-full px-4 py-2 text-sm font-medium text-(--home-text-muted) transition-colors hover:text-(--home-primary)"
          >
            {nav.loginLink.label}
          </HomeAction>
          <HomeAction
            href={nav.demoCta.href}
            className="inline-flex items-center gap-1.5 rounded-full bg-(--home-primary) px-5 py-2.5 text-sm font-semibold text-white shadow-[0_18px_36px_-18px_var(--home-primary)] transition-colors hover:bg-(--home-primary-hover)"
          >
            {nav.demoCta.label}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </HomeAction>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 text-(--home-text-primary) xl:hidden"
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </div>

      {/* ========================================================================= */}
      {/* MEGA MENUS CONTAINER (Full Width Max-7XL Floating Container)               */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {activeDropdown !== null && (
          <div
            className="absolute top-full left-0 z-50 w-full pt-1"
            onMouseEnter={() => {
              if (closeTimer.current) clearTimeout(closeTimer.current)
            }}
            onMouseLeave={handleMouseLeave}
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8"
            >
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xl shadow-slate-900/10">
                {/* ---------------- 1. SERVICE MEGA MENU ---------------- */}
                {activeDropdown === "service" && (
                  <div>
                    <div className="border-b border-slate-100 pb-4">
                      <h4 className="text-base font-bold text-(--home-text-primary)">
                        {nav.servicesMega.title}
                      </h4>
                      <p className="mt-1 text-xs text-(--home-text-muted)">
                        {nav.servicesMega.subtitle}
                      </p>
                    </div>

                    <div className="mt-6 grid grid-cols-4 gap-x-6 gap-y-7">
                      {nav.servicesMega.items.map((item) => (
                        <a
                          key={item.title}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group flex items-start gap-3.5 rounded-xl p-2 transition-colors hover:bg-(--home-surface-soft)"
                        >
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-(--home-primary-soft) text-(--home-primary) transition-colors group-hover:bg-(--home-primary) group-hover:text-white">
                            <AppIcon name={item.icon} className="size-5" />
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-(--home-text-primary) transition-colors group-hover:text-(--home-primary)">
                              {item.title}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-(--home-text-muted)">
                              {item.description}
                            </p>
                          </div>
                        </a>
                      ))}
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                      <span className="text-(--home-text-muted)">
                        {nav.servicesMega.footerPrompt}
                      </span>
                      <a
                        href={nav.servicesMega.footerLink.href}
                        onClick={() => setActiveDropdown(null)}
                        className="inline-flex items-center gap-1 font-semibold text-(--home-primary) hover:underline"
                      >
                        {nav.servicesMega.footerLink.label}
                        <ArrowRight className="size-3.5" />
                      </a>
                    </div>
                  </div>
                )}

                {/* ---------------- 2. PRODUCTS MEGA MENU ---------------- */}
                {activeDropdown === "products" && (
                  <div>
                    <div className="border-b border-slate-100 pb-4">
                      <h4 className="text-base font-bold text-(--home-text-primary)">
                        {nav.productsMega.title}
                      </h4>
                      <p className="mt-1 text-xs text-(--home-text-muted)">
                        {nav.productsMega.subtitle}
                      </p>
                    </div>

                    <div className="mt-6 grid grid-cols-4 gap-5">
                      {nav.productsMega.items.map((prod) => (
                        <div
                          key={prod.title}
                          className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 transition-all hover:border-(--home-primary)/40 hover:shadow-md"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="flex size-11 items-center justify-center rounded-xl bg-(--home-surface-soft) text-(--home-primary)">
                                <AppIcon name={prod.icon} className="size-5" />
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                  prod.badgeColor ||
                                  "border-slate-200 bg-slate-50 text-slate-500"
                                }`}
                              >
                                {prod.badge}
                              </span>
                            </div>

                            <h5 className="mt-4 text-base font-bold text-(--home-text-primary)">
                              {prod.title}
                            </h5>
                            <p className="mt-1.5 text-xs leading-relaxed text-(--home-text-muted)">
                              {prod.description}
                            </p>
                          </div>

                          <div className="mt-6">
                            {prod.ctaLabel ? (
                              <a
                                href={prod.href}
                                onClick={() => setActiveDropdown(null)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-(--home-primary) hover:underline"
                              >
                                {prod.ctaLabel}
                                <ArrowRight className="size-3.5" />
                              </a>
                            ) : (
                              <span className="text-xs font-medium text-slate-400">
                                {prod.statusText || "Coming soon"}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                      <span className="text-(--home-text-muted)">
                        {nav.productsMega.footerPrompt}
                      </span>
                      <a
                        href={nav.productsMega.footerLink.href}
                        onClick={() => setActiveDropdown(null)}
                        className="inline-flex items-center gap-1 font-semibold text-(--home-primary) hover:underline"
                      >
                        {nav.productsMega.footerLink.label}
                        <ArrowRight className="size-3.5" />
                      </a>
                    </div>
                  </div>
                )}

                {/* ---------------- 3. INDUSTRIES MEGA MENU ---------------- */}
                {activeDropdown === "industries" && (
                  <div>
                    <div className="border-b border-slate-100 pb-4">
                      <h4 className="text-base font-bold text-(--home-text-primary)">
                        {nav.industriesMega.title}
                      </h4>
                      <p className="mt-1 text-xs text-(--home-text-muted)">
                        {nav.industriesMega.subtitle}
                      </p>
                    </div>

                    <div className="mt-6 grid grid-cols-3 gap-6">
                      {nav.industriesMega.items.map((ind) => (
                        <div
                          key={ind.name}
                          className="rounded-2xl border border-slate-200/80 bg-white p-5"
                        >
                          <div className="border-b border-slate-100 pb-3">
                            <h5 className="text-base font-bold text-(--home-text-primary)">
                              {ind.name}
                            </h5>
                            <p className="text-xs text-(--home-text-muted)">
                              {ind.subtitle}
                            </p>
                          </div>

                          <div
                            className={`mt-4 grid gap-2.5 ${
                              ind.bullets.length > 4
                                ? "grid-cols-2"
                                : "grid-cols-1"
                            }`}
                          >
                            {ind.bullets.map((bullet) => (
                              <div
                                key={bullet}
                                className="flex items-center gap-2 text-xs font-medium text-(--home-text-primary)"
                              >
                                <span className="size-1.5 rounded-full bg-(--home-primary)" />
                                {bullet}
                              </div>
                            ))}
                          </div>

                          <div className="mt-5 pt-2">
                            <a
                              href={ind.href}
                              onClick={() => setActiveDropdown(null)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-(--home-primary) hover:underline"
                            >
                              {ind.moreLabel}
                              <ArrowRight className="size-3.5" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                      <span className="text-(--home-text-muted)">
                        {nav.industriesMega.footerPrompt}
                      </span>
                      <a
                        href={nav.industriesMega.footerLink.href}
                        onClick={() => setActiveDropdown(null)}
                        className="inline-flex items-center gap-1 font-semibold text-(--home-primary) hover:underline"
                      >
                        {nav.industriesMega.footerLink.label}
                        <ArrowRight className="size-3.5" />
                      </a>
                    </div>
                  </div>
                )}

                {/* ---------------- 4. RESOURCES MEGA MENU ---------------- */}
                {activeDropdown === "resources" && (
                  <div>
                    <div className="border-b border-slate-100 pb-4">
                      <h4 className="text-base font-bold text-(--home-text-primary)">
                        {nav.resourcesMega.title}
                      </h4>
                      <p className="mt-1 text-xs text-(--home-text-muted)">
                        {nav.resourcesMega.subtitle}
                      </p>
                    </div>

                    <div className="mt-6 grid grid-cols-[1.8fr_1fr] gap-8">
                      {/* Left: 6 Links Grid */}
                      <div className="grid grid-cols-2 gap-x-6 gap-y-6">
                        {nav.resourcesMega.items.map((res) => (
                          <a
                            key={res.title}
                            href={res.href}
                            onClick={() => setActiveDropdown(null)}
                            className="group flex items-start gap-3 rounded-xl p-2 transition-colors hover:bg-(--home-surface-soft)"
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-(--home-primary-soft) text-(--home-primary) transition-colors group-hover:bg-(--home-primary) group-hover:text-white">
                              <AppIcon name={res.icon} className="size-4" />
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-(--home-text-primary) transition-colors group-hover:text-(--home-primary)">
                                {res.title}
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-(--home-text-muted)">
                                {res.description}
                              </p>
                            </div>
                          </a>
                        ))}
                      </div>

                      {/* Right: Featured Download Card */}
                      <div className="flex flex-col justify-between rounded-2xl border border-(--home-primary)/20 bg-(--home-primary-soft)/30 p-6">
                        <div>
                          <span className="text-[10px] font-bold tracking-wider text-(--home-primary) uppercase">
                            {nav.resourcesMega.featured.badge}
                          </span>
                          <h5 className="mt-2 text-base font-bold text-(--home-text-primary)">
                            {nav.resourcesMega.featured.title}
                          </h5>
                          <p className="mt-2 text-xs leading-relaxed text-(--home-text-muted)">
                            {nav.resourcesMega.featured.description}
                          </p>
                        </div>
                        <a
                          href={nav.resourcesMega.featured.downloadUrl}
                          onClick={() => setActiveDropdown(null)}
                          className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-(--home-primary) px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-(--home-primary-hover)"
                        >
                          <Download className="size-4" />
                          {nav.resourcesMega.featured.buttonLabel}
                        </a>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MOBILE DRAWER NAVIGATION                                                  */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            className="fixed inset-0 z-50 xl:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={closeMobile}
              className="absolute inset-0 size-full bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25, ease: "easeOut" }}
              className="absolute top-0 right-0 flex h-full w-80 max-w-[calc(100%-2rem)] flex-col bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <span className="text-lg font-bold text-(--home-primary)">
                  {brand}
                </span>
                <button
                  type="button"
                  onClick={closeMobile}
                  className="inline-flex size-9 items-center justify-center rounded-full bg-(--home-surface-soft) text-(--home-text-primary)"
                  aria-label="Close navigation menu"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-5">
                <nav className="flex flex-col gap-2">
                  <a
                    href="#home"
                    onClick={closeMobile}
                    className="rounded-xl px-3 py-2 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                  >
                    Home
                  </a>

                  {/* Mobile Group 1: Services */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMobileGroup(
                          openMobileGroup === "services" ? null : "services"
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                    >
                      Service
                      <ChevronDown
                        className={`size-4 transition-transform ${
                          openMobileGroup === "services" ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {openMobileGroup === "services" && (
                      <div className="my-1 ml-3 space-y-2 border-l-2 border-slate-200 pl-3">
                        {nav.servicesMega.items.map((item) => (
                          <a
                            key={item.title}
                            href={item.href}
                            onClick={closeMobile}
                            className="block text-xs font-medium text-(--home-text-muted) hover:text-(--home-primary)"
                          >
                            {item.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mobile Group 2: Products */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMobileGroup(
                          openMobileGroup === "products" ? null : "products"
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                    >
                      Products
                      <ChevronDown
                        className={`size-4 transition-transform ${
                          openMobileGroup === "products" ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {openMobileGroup === "products" && (
                      <div className="my-1 ml-3 space-y-2 border-l-2 border-slate-200 pl-3">
                        {nav.productsMega.items.map((item) => (
                          <a
                            key={item.title}
                            href={item.href}
                            onClick={closeMobile}
                            className="block text-xs font-medium text-(--home-text-muted) hover:text-(--home-primary)"
                          >
                            {item.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mobile Group 3: Industries */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMobileGroup(
                          openMobileGroup === "industries" ? null : "industries"
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                    >
                      Industries
                      <ChevronDown
                        className={`size-4 transition-transform ${
                          openMobileGroup === "industries" ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {openMobileGroup === "industries" && (
                      <div className="my-1 ml-3 space-y-2 border-l-2 border-slate-200 pl-3">
                        {nav.industriesMega.items.map((item) => (
                          <a
                            key={item.name}
                            href={item.href}
                            onClick={closeMobile}
                            className="block text-xs font-medium text-(--home-text-muted) hover:text-(--home-primary)"
                          >
                            {item.name}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mobile Group 4: Resources */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMobileGroup(
                          openMobileGroup === "resources" ? null : "resources"
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                    >
                      Resources
                      <ChevronDown
                        className={`size-4 transition-transform ${
                          openMobileGroup === "resources" ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {openMobileGroup === "resources" && (
                      <div className="my-1 ml-3 space-y-2 border-l-2 border-slate-200 pl-3">
                        {nav.resourcesMega.items.map((item) => (
                          <a
                            key={item.title}
                            href={item.href}
                            onClick={closeMobile}
                            className="block text-xs font-medium text-(--home-text-muted) hover:text-(--home-primary)"
                          >
                            {item.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <a
                    href="#about"
                    onClick={closeMobile}
                    className="rounded-xl px-3 py-2 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                  >
                    About
                  </a>
                  <a
                    href="#contact"
                    onClick={closeMobile}
                    className="rounded-xl px-3 py-2 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                  >
                    Contact
                  </a>
                </nav>
              </div>

              <div className="space-y-2 border-t border-slate-200 px-5 py-4">
                <HomeAction
                  href={nav.demoCta.href}
                  onClick={closeMobile}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full bg-(--home-primary) px-5 py-3 text-sm font-semibold text-white"
                >
                  {nav.demoCta.label}
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </HomeAction>
                <HomeAction
                  href={nav.loginLink.href}
                  onClick={closeMobile}
                  className="flex w-full items-center justify-center rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-(--home-text-primary)"
                >
                  {nav.loginLink.label}
                </HomeAction>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  )
}
