import { useMemo, useState } from "react"
import { motion } from "motion/react"
import { ArrowUpRight } from "lucide-react"

import type { HomeWorksConfig } from "@/data/homeConfig"
import DeviceMockup from "./DeviceMockup"
import HomeAction from "./HomeAction"
import HomeBadge from "./HomeBadge"
import { Reveal } from "./MotionReveal"
import SectionShell from "./SectionShell"

type WorksSectionProps = {
  config: HomeWorksConfig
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
    <SectionShell id={config.id} className="bg-(--home-surface-soft)">
      <div className="py-16 sm:py-20 lg:py-24">
        <Reveal className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <HomeBadge>{config.badge}</HomeBadge>
            <h2 className="mt-6 text-3xl leading-tight font-semibold tracking-tight text-(--home-text-primary) sm:text-4xl lg:text-5xl">
              {config.title}
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-(--home-text-muted)">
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
                      ? "border-[var(--home-primary)] bg-[var(--home-primary)] text-white"
                      : "border-slate-200 bg-white text-[var(--home-text-muted)] hover:border-[var(--home-primary)] hover:text-[var(--home-primary)]"
                  }`}
                >
                  {filter.label}
                </button>
              )
            })}
          </div>
        </Reveal>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => (
            <motion.article
              key={item.id}
              layout
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="group flex flex-col rounded-2xl border border-slate-200/70 bg-white p-3 transition-all duration-300 hover:border-(--home-primary)/40 hover:shadow-[0_30px_60px_-40px_rgba(15,23,42,0.5)]"
            >
              <DeviceMockup variant={item.device} />

              <div className="flex flex-1 flex-col px-2 pt-4 pb-2">
                <div className="flex flex-wrap gap-1.5">
                  {item.categories.map((category, index) => (
                    <span
                      key={category}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        index === 0
                          ? "bg-[var(--home-primary-soft)] text-[var(--home-primary)]"
                          : "bg-[var(--home-surface-soft)] text-[var(--home-text-muted)]"
                      }`}
                    >
                      {category}
                    </span>
                  ))}
                </div>

                <h3 className="mt-4 text-lg font-semibold tracking-tight text-(--home-text-primary)">
                  {item.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-(--home-text-muted)">
                  {item.description}
                </p>
              </div>
            </motion.article>
          ))}
        </div>

        <div className="mt-12 flex justify-center">
          <HomeAction
            href={config.cta.href}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-(--home-text-primary) transition-colors hover:border-(--home-primary) hover:text-(--home-primary)"
          >
            {config.cta.label}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </HomeAction>
        </div>
      </div>
    </SectionShell>
  )
}
