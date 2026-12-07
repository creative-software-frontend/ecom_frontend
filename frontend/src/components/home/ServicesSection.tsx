import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ArrowUpRight } from "lucide-react"

import type { HomeServicesConfig } from "@/data/homeConfig"
import AppIcon from "./AppIcon"
import HomeBadge from "./HomeBadge"
import { Reveal } from "./MotionReveal"
import SectionShell from "./SectionShell"
import ServicePreview from "./ServicePreview"

type ServicesSectionProps = {
  config: HomeServicesConfig
}

export default function ServicesSection({ config }: ServicesSectionProps) {
  const [selectedId, setSelectedId] = useState(config.items[0]?.id ?? "")
  const selected =
    config.items.find((item) => item.id === selectedId) ?? config.items[0]

  return (
    <SectionShell id={config.id} className="bg-white">
      <div className="py-16 sm:py-20 lg:py-24">
        <Reveal className="mx-auto max-w-3xl text-center">
          <HomeBadge>{config.badge}</HomeBadge>
          <h2 className="mt-6 text-3xl leading-tight font-semibold tracking-tight text-(--home-text-primary) sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-(--home-text-muted)">
            {config.subtitle}
          </p>
        </Reveal>

        <div className="mt-12 grid items-start gap-8 lg:grid-cols-2 lg:gap-12">
          <Reveal className="space-y-3" role="tablist" ariaLabel="Services">
            {config.items.map((service) => {
              const isSelected = selected?.id === service.id
              return (
                <button
                  key={service.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedId(service.id)}
                  className={`w-full rounded-2xl border p-5 text-left transition-all duration-300 ${
                    isSelected
                      ? "border-[var(--home-primary)] bg-[var(--home-primary)] shadow-[0_24px_50px_-28px_var(--home-primary)]"
                      : "border-transparent bg-[var(--home-surface-soft)] hover:border-slate-200 hover:bg-[var(--home-primary-soft)]/60"
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <span
                      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        isSelected
                          ? "bg-white/15 text-white"
                          : "bg-white text-[var(--home-primary)] shadow-sm"
                      }`}
                    >
                      <AppIcon name={service.icon} className="size-5" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <h3
                          className={`text-base font-semibold tracking-tight ${
                            isSelected
                              ? "text-white"
                              : "text-[var(--home-text-primary)]"
                          }`}
                        >
                          {service.title}
                        </h3>
                        <span
                          className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                            isSelected
                              ? "bg-white text-[var(--home-primary)]"
                              : "border border-slate-200 bg-white text-[var(--home-text-muted)]"
                          }`}
                          aria-hidden="true"
                        >
                          <ArrowUpRight className="size-4" />
                        </span>
                      </div>

                      <p
                        className={`mt-1.5 text-sm leading-relaxed ${
                          isSelected
                            ? "text-white/75"
                            : "text-[var(--home-text-muted)]"
                        }`}
                      >
                        {service.description}
                      </p>

                      {isSelected ? (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {service.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-medium text-white/85"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </button>
              )
            })}
          </Reveal>

          <div className="lg:sticky lg:top-24">
            <AnimatePresence mode="wait">
              {selected ? (
                <motion.div
                  key={selected.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                >
                  <ServicePreview
                    preview={selected.preview}
                    liveLabel={config.previewLiveLabel}
                    periodLabel={config.previewPeriodLabel}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </SectionShell>
  )
}
