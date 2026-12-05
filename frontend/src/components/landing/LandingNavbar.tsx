import { useEffect, useState } from "react"
import { ChevronDown, Menu, X, ArrowUpRight } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import type { LandingNavConfig } from "@/data/landingConfig"
import BrandMark from "./BrandMark"
import LandingAction from "./LandingAction"

type LandingNavbarProps = {
  brand: string
  tagline: string
  nav: LandingNavConfig
}

export default function LandingNavbar({
  brand,
  tagline,
  nav,
}: LandingNavbarProps) {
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
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <LandingAction
          href="#home"
          className="flex shrink-0 items-center gap-2.5"
          ariaLabel={`${brand} home`}
        >
          <BrandMark className="size-9" />
          <span className="flex flex-col leading-none">
            <span className="text-lg font-bold tracking-tight text-(--landing-text-primary)">
              {brand}
            </span>
            <span className="mt-1 hidden text-xs font-medium tracking-wide text-(--landing-text-muted) sm:block">
              {tagline}
            </span>
          </span>
        </LandingAction>

        <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Primary">
          {nav.items.map((item) =>
            item.children ? (
              <div key={item.label} className="group relative">
                <a
                  href={item.href}
                  className="flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-(--landing-text-muted) transition-colors hover:text-(--landing-primary)"
                >
                  {item.label}
                  <ChevronDown
                    className="size-3.5 transition-transform duration-200 group-hover:rotate-180 group-focus-within:rotate-180"
                    aria-hidden="true"
                  />
                </a>
                <div className="invisible absolute left-0 top-full z-50 pt-3 opacity-0 transition duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                  <div className="w-72 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xl shadow-slate-900/5">
                    {item.children.map((child) => (
                      <a
                        key={child.label}
                        href={child.href}
                        className="block rounded-xl px-3 py-2 transition-colors hover:bg-(--landing-surface-soft)"
                      >
                        <span className="block text-sm font-semibold text-(--landing-text-primary)">
                          {child.label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-(--landing-text-muted)">
                          {child.description}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <a
                key={item.label}
                href={item.href}
                className="rounded-full px-3 py-2 text-sm font-medium text-(--landing-text-muted) transition-colors hover:text-(--landing-primary)"
              >
                {item.label}
              </a>
            )
          )}
        </nav>

        <div className="hidden items-center gap-3 xl:flex">
          <LandingAction
            href={nav.loginLink.href}
            className="rounded-full px-3 py-2 text-sm font-medium text-(--landing-text-muted) transition-colors hover:text-(--landing-primary)"
          >
            {nav.loginLink.label}
          </LandingAction>
          <LandingAction
            href={nav.demoCta.href}
            className="inline-flex items-center gap-1.5 rounded-full bg-(--landing-primary) px-5 py-2.5 text-sm font-semibold text-white shadow-[0_18px_36px_-18px_var(--landing-primary)] transition-colors hover:bg-(--landing-primary-hover)"
          >
            {nav.demoCta.label}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </LandingAction>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 text-(--landing-text-primary) xl:hidden"
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </div>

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
              className="absolute right-0 top-0 flex h-full w-80 max-w-[calc(100%-2rem)] flex-col bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <span className="flex items-center gap-2">
                  <BrandMark className="size-8" />
                  <span className="text-base font-bold tracking-tight text-(--landing-text-primary)">
                    {brand}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={closeMobile}
                  className="inline-flex size-9 items-center justify-center rounded-full bg-(--landing-surface-soft) text-(--landing-text-primary)"
                  aria-label="Close navigation menu"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-4">
                <nav className="flex flex-col gap-1" aria-label="Mobile">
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
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-(--landing-text-primary)"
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
                          <div className="mb-1 ml-2 border-l border-slate-200 pl-3">
                            {item.children.map((child) => (
                              <a
                                key={child.label}
                                href={child.href}
                                onClick={closeMobile}
                                className="block rounded-lg px-3 py-2 text-sm text-(--landing-text-muted) hover:bg-(--landing-surface-soft)"
                              >
                                {child.label}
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
                        className="rounded-xl px-3 py-2.5 text-sm font-semibold text-(--landing-text-primary) hover:bg-(--landing-surface-soft)"
                      >
                        {item.label}
                      </a>
                    )
                  )}
                </nav>
              </div>

              <div className="space-y-2 border-t border-slate-200 px-5 py-4">
                <LandingAction
                  href={nav.demoCta.href}
                  onClick={closeMobile}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full bg-(--landing-primary) px-5 py-3 text-sm font-semibold text-white"
                >
                  {nav.demoCta.label}
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </LandingAction>
                <LandingAction
                  href={nav.loginLink.href}
                  onClick={closeMobile}
                  className="flex w-full items-center justify-center rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-(--landing-text-primary)"
                >
                  {nav.loginLink.label}
                </LandingAction>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  )
}
