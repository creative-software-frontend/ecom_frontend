import { useMemo, useState } from "react"
import { motion } from "motion/react"
import { ArrowUpRight } from "lucide-react"

import type { LandingWorksConfig } from "@/data/landingConfig"
import DeviceMockup from "./DeviceMockup"
import LandingAction from "./LandingAction"
import LandingBadge from "./LandingBadge"
import SectionShell from "./SectionShell"

type WorksSectionProps = {
  config: LandingWorksConfig
}

export default function WorksSection({ config }: WorksSectionProps) {
  const [activeFilter, setActiveFilter] = useState(
    config.filters[0]?.id ?? "all"
  )

  const visibleItems = useMemo(() => {
    if (activeFilter === "all") return config.items
    return config.items.filter((item) => item.filter === activeFilter)
  }, [activeFilter, config.items])

  return (
    <SectionShell id={config.id} className="bg-(--landing-surface-soft)">
      <div className="py-16 sm:py-20 lg:py-24">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <LandingBadge>{config.badge}</LandingBadge>
            <h2 className="mt-6 text-3xl font-semibold leading-tight tracking-tight text-(--landing-text-primary) sm:text-4xl lg:text-5xl">
              {config.title}
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-(--landing-text-muted)">
              {config.subtitle}
            </p>
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Filter works by category"
          >
            {config.filters.map((filter) => {
              const isActive = activeFilter === filter.id
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setActiveFilter(filter.id)}
                  aria-pressed={isActive}
                  className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "border-[var(--landing-primary)] bg-[var(--landing-primary)] text-white"
                      : "border-slate-200 bg-white text-[var(--landing-text-muted)] hover:border-[var(--landing-primary)] hover:text-[var(--landing-primary)]"
                  }`}
                >
                  {filter.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => (
            <motion.article
              key={item.id}
              layout
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="group flex flex-col rounded-2xl border border-slate-200/70 bg-white p-3 transition-all duration-300 hover:-translate-y-1 hover:border-(--landing-primary)/40 hover:shadow-[0_30px_60px_-40px_rgba(15,23,42,0.5)]"
            >
              <DeviceMockup variant={item.device} />

              <div className="flex flex-1 flex-col px-2 pb-2 pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {item.categories.map((category, index) => (
                    <span
                      key={category}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        index === 0
                          ? "bg-[var(--landing-primary-soft)] text-[var(--landing-primary)]"
                          : "bg-[var(--landing-surface-soft)] text-[var(--landing-text-muted)]"
                      }`}
                    >
                      {category}
                    </span>
                  ))}
                </div>

                <h3 className="mt-4 text-lg font-semibold tracking-tight text-(--landing-text-primary)">
                  {item.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-(--landing-text-muted)">
                  {item.description}
                </p>
              </div>
            </motion.article>
          ))}
        </div>

        <div className="mt-12 flex justify-center">
          <LandingAction
            href={config.cta.href}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-(--landing-text-primary) transition-colors hover:border-(--landing-primary) hover:text-(--landing-primary)"
          >
            {config.cta.label}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </LandingAction>
        </div>
      </div>
    </SectionShell>
  )
}
