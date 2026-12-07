import { useState } from "react"
import { motion } from "motion/react"
import { ChevronLeft, ChevronRight, Quote, Star } from "lucide-react"

import type { HomeTestimonialsConfig } from "@/data/homeConfig"
import HomeBadge from "./HomeBadge"
import { Reveal } from "./MotionReveal"
import SectionShell from "./SectionShell"

type TestimonialsSectionProps = {
  config: HomeTestimonialsConfig
}

export default function TestimonialsSection({
  config,
}: TestimonialsSectionProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const total = config.items.length
  const activeItem = config.items[activeIndex] ?? config.items[0]

  const goToPrevious = () => {
    if (total === 0) return
    setActiveIndex((current) => (current - 1 + total) % total)
  }

  const goToNext = () => {
    if (total === 0) return
    setActiveIndex((current) => (current + 1) % total)
  }

  return (
    <SectionShell id={config.id} className="bg-(--home-surface-soft)">
      <div className="grid items-center gap-10 py-16 sm:py-20 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16 lg:py-24">
        <Reveal className="max-w-md">
          <HomeBadge>{config.badge}</HomeBadge>
          <h2 className="mt-6 text-3xl leading-tight font-semibold tracking-tight text-(--home-text-primary) sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mt-5 text-base leading-relaxed text-(--home-text-muted)">
            {config.subtitle}
          </p>

          <div className="mt-8 flex items-center gap-4">
            <button
              type="button"
              onClick={goToPrevious}
              className="inline-flex size-11 items-center justify-center rounded-full border border-slate-200 bg-white text-(--home-text-primary) transition-colors hover:border-(--home-primary) hover:text-(--home-primary)"
              aria-label="Previous testimonial"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goToNext}
              className="inline-flex size-11 items-center justify-center rounded-full bg-(--home-primary) text-white transition-colors hover:bg-(--home-primary-hover)"
              aria-label="Next testimonial"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
            <span className="ml-1 text-sm font-medium text-(--home-text-muted)">
              {String(activeIndex + 1).padStart(2, "0")}
              <span className="mx-1 text-slate-400">/</span>
              {String(total).padStart(2, "0")}
            </span>
          </div>
        </Reveal>

        <Reveal className="overflow-hidden">
          <motion.div
            className="flex"
            animate={{ x: `-${activeIndex * 100}%` }}
            transition={{ type: "spring", stiffness: 220, damping: 30 }}
          >
            {config.items.map((item) => (
              <div key={item.id} className="w-full shrink-0">
                <article className="relative overflow-hidden rounded-3xl border border-slate-200/70 bg-white p-7 shadow-[0_20px_50px_-40px_rgba(15,23,42,0.45)] sm:p-9">
                  <Quote
                    className="absolute top-7 right-7 size-14 text-(--home-primary) opacity-10"
                    aria-hidden="true"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: item.accentSoft,
                        color: item.accent,
                      }}
                    >
                      {item.company}
                    </span>
                    <span className="flex items-center gap-0.5">
                      {Array.from({ length: item.rating }).map((_, index) => (
                        <Star
                          key={index}
                          className="size-3.5 fill-current"
                          style={{ color: item.accent }}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                  </div>

                  <p className="mt-6 text-lg leading-relaxed text-(--home-text-primary) sm:text-xl">
                    “{item.quote}”
                  </p>

                  <div className="mt-7 flex items-center gap-3">
                    <span
                      className="flex size-11 items-center justify-center rounded-full text-sm font-semibold"
                      style={{
                        backgroundColor: item.accentSoft,
                        color: item.accent,
                      }}
                    >
                      {item.initials}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-(--home-text-primary)">
                        {item.name}
                      </p>
                      <p className="text-xs text-(--home-text-muted)">
                        {item.role}
                      </p>
                    </div>
                  </div>
                </article>
              </div>
            ))}
          </motion.div>

          <div className="mt-5 flex justify-center gap-1.5">
            {config.items.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Show testimonial ${index + 1}`}
                aria-current={index === activeIndex}
                className={`h-1.5 rounded-full transition-all ${
                  index === activeIndex
                    ? "w-6 bg-[var(--home-primary)]"
                    : "w-1.5 bg-slate-300 hover:bg-slate-400"
                }`}
              />
            ))}
          </div>
        </Reveal>
      </div>

      {activeItem ? (
        <span className="sr-only" aria-live="polite">
          {activeItem.name}, {activeItem.role} at {activeItem.company}
        </span>
      ) : null}
    </SectionShell>
  )
}
