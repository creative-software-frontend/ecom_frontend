import { useEffect, useState } from "react"
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import type { HomeNavConfig } from "@/data/homeConfig"
import AppIcon from "./AppIcon"
import HomeAction from "./HomeAction"

type HomeNavbarProps = {
  brand: string
  tagline: string
  nav: HomeNavConfig
}

export default function HomeNavbar({ brand, tagline, nav }: HomeNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openGroup, setOpenGroup] = useState<string | null>(null)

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
    setOpenGroup(null)
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/95 backdrop-blur-xl">
      <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Responsive Brand Logo Structure */}
        <HomeAction
          href="#home"
          className="flex shrink-0 items-center gap-3"
          ariaLabel={`${brand} home`}
        >
          {nav.logoUrl ? (
            <img
              src={nav.logoUrl}
              alt={brand}
              className="h-9 w-auto max-w-40 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = "none"
                if (e.currentTarget.nextElementSibling) {
                  e.currentTarget.nextElementSibling.classList.remove("hidden")
                }
              }}
            />
          ) : null}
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
          {nav.items.map((item) =>
            item.children ? (
              <div key={item.label} className="group relative">
                <a
                  href={item.href}
                  className="flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-medium text-(--home-text-muted) transition-colors hover:text-(--home-primary)"
                >
                  {item.label}
                  <ChevronDown
                    className="size-3.5 transition-transform duration-200 group-hover:rotate-180"
                    aria-hidden="true"
                  />
                </a>

                {/* 2-Column Icon Grid Dropdown Card (matching screenshot) */}
                <div className="invisible absolute top-full left-1/2 z-50 -translate-x-1/2 pt-2 opacity-0 transition-all duration-150 group-hover:visible group-hover:opacity-100">
                  <div className="w-125 rounded-3xl border border-slate-200/90 bg-white p-3 shadow-2xl shadow-slate-900/10">
                    <div className="grid grid-cols-2 gap-1.5">
                      {item.children.map((child) => (
                        <a
                          key={child.label}
                          href={child.href}
                          className="group/item flex items-center gap-3.5 rounded-2xl p-2.5 transition-all duration-200 hover:bg-(--home-primary-soft)/60"
                        >
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition-all duration-200 group-hover/item:bg-(--home-primary) group-hover/item:text-white group-hover/item:shadow-sm">
                            <AppIcon
                              name={child.icon || "Sparkles"}
                              className="size-5"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold tracking-tight text-(--home-text-primary) transition-colors group-hover/item:text-(--home-primary)">
                              {child.label}
                            </span>
                            <span className="mt-0.5 block truncate text-xs leading-normal text-(--home-text-muted)">
                              {child.description}
                            </span>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <a
                key={item.label}
                href={item.href}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-(--home-text-muted) transition-colors hover:text-(--home-primary)"
              >
                {item.label}
              </a>
            )
          )}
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

        {/* Mobile menu trigger */}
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

      {/* Mobile Drawer */}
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
                <nav className="flex flex-col gap-1.5" aria-label="Mobile">
                  {nav.items.map((item) =>
                    item.children ? (
                      <div key={item.label}>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenGroup((current) =>
                              current === item.label ? null : item.label
                            )
                          }
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                          aria-expanded={openGroup === item.label}
                        >
                          {item.label}
                          <ChevronDown
                            className={`size-4 transition-transform ${
                              openGroup === item.label ? "rotate-180" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                        {openGroup === item.label ? (
                          <div className="my-1 ml-2 space-y-1 border-l border-slate-200 pl-3">
                            {item.children.map((child) => (
                              <a
                                key={child.label}
                                href={child.href}
                                onClick={closeMobile}
                                className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-(--home-text-muted) hover:text-(--home-primary)"
                              >
                                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600">
                                  <AppIcon
                                    name={child.icon || "Sparkles"}
                                    className="size-3.5"
                                  />
                                </span>
                                <div>
                                  <span className="block font-semibold text-(--home-text-primary)">
                                    {child.label}
                                  </span>
                                  <span className="block text-[11px] text-(--home-text-muted)">
                                    {child.description}
                                  </span>
                                </div>
                              </a>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <a
                        key={item.label}
                        href={item.href}
                        onClick={closeMobile}
                        className="rounded-xl px-3 py-2.5 text-sm font-semibold text-(--home-text-primary) hover:bg-(--home-surface-soft)"
                      >
                        {item.label}
                      </a>
                    )
                  )}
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
