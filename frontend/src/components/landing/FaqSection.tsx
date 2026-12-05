import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ArrowUpRight, ChevronDown } from "lucide-react"

import type { LandingFaqConfig } from "@/data/landingConfig"
import LandingAction from "./LandingAction"
import LandingBadge from "./LandingBadge"
import SectionShell from "./SectionShell"

type FaqSectionProps = {
  config: LandingFaqConfig
}

export default function FaqSection({ config }: FaqSectionProps) {
  const [openId, setOpenId] = useState<string | null>(
    config.items[0]?.id ?? null
  )

  return (
    <SectionShell id={config.id} className="bg-white">
      <div className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:py-24">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <LandingBadge>{config.badge}</LandingBadge>
          <h2 className="mt-6 text-3xl font-semibold leading-tight tracking-tight text-(--landing-text-primary) sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-(--landing-text-muted)">
            {config.subtitle}
          </p>
          <p className="mt-8 text-sm text-(--landing-text-muted)">
            {config.contactPrompt}{" "}
            <LandingAction
              href={config.contactLink.href}
              className="inline-flex items-center gap-1 font-semibold text-(--landing-primary) transition-colors hover:text-(--landing-primary-hover)"
            >
              {config.contactLink.label}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </LandingAction>
          </p>
        </div>

        <div className="border-t border-slate-200">
          {config.items.map((item) => {
            const isOpen = openId === item.id
            return (
              <div key={item.id} className="border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-center justify-between gap-6 py-5 text-left"
                  aria-expanded={isOpen}
                >
                  <span
                    className={`text-base font-medium transition-colors ${
                      isOpen
                        ? "text-[var(--landing-primary)]"
                        : "text-[var(--landing-text-primary)]"
                    }`}
                  >
                    {item.question}
                  </span>
                  <span
                    className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
                      isOpen
                        ? "rotate-180 border-[var(--landing-primary)] bg-[var(--landing-primary)] text-white"
                        : "border-slate-200 text-[var(--landing-text-muted)]"
                    }`}
                    aria-hidden="true"
                  >
                    <ChevronDown className="size-4" />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <motion.div
                      key={`${item.id}-answer`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <p className="max-w-2xl pb-5 pr-8 text-sm leading-relaxed text-(--landing-text-muted)">
                        {item.answer}
                      </p>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </div>
    </SectionShell>
  )
}
