import { ArrowUpRight } from "lucide-react"

import type { LandingAboutConfig } from "@/data/landingConfig"
import AppIcon from "./AppIcon"
import LandingAction from "./LandingAction"
import LandingBadge from "./LandingBadge"
import SectionShell from "./SectionShell"

type AboutSectionProps = {
  config: LandingAboutConfig
}

export default function AboutSection({ config }: AboutSectionProps) {
  return (
    <SectionShell
      id={config.id}
      className="bg-(--landing-dark-bg) text-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -left-32 top-0 size-96 rounded-full bg-(--landing-primary) opacity-20 blur-3xl" />
        <div className="absolute -right-20 bottom-0 size-80 rounded-full bg-(--landing-primary) opacity-10 blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-size-[72px_72px]" />
      </div>

      <div className="grid gap-12 py-16 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-24">
        <div className="max-w-xl">
          <LandingBadge variant="dark">{config.badge}</LandingBadge>
          <h2 className="mt-6 text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mt-6 text-base leading-relaxed text-white/70">
            {config.description}
          </p>
          <p className="mt-4 border-l-2 border-(--landing-primary) pl-4 text-sm leading-relaxed text-white/50">
            {config.secondaryDescription}
          </p>
          <LandingAction
            href={config.cta.href}
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-(--landing-dark-bg) transition-colors hover:bg-(--landing-primary-soft)"
          >
            {config.cta.label}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </LandingAction>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {config.highlights.map((highlight) => (
            <div
              key={highlight.label}
              className="group rounded-2xl border border-white/10 bg-white/3 p-6 transition-colors hover:border-(--landing-primary)/60 hover:bg-white/6"
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-white/5 text-white transition-colors group-hover:bg-(--landing-primary)">
                <AppIcon name={highlight.icon} className="size-5" />
              </span>
              <p className="mt-5 text-3xl font-semibold tracking-tight text-white">
                {highlight.value}
              </p>
              <p className="mt-1 text-sm text-white/55">{highlight.label}</p>
            </div>
          ))}
        </div>
      </div>
    </SectionShell>
  )
}
