import { ArrowUpRight } from "lucide-react"

import type { HomeAboutConfig } from "@/data/homeConfig"
import AppIcon from "./AppIcon"
import HomeAction from "./HomeAction"
import HomeBadge from "./HomeBadge"
import { Reveal, StaggerGrid, StaggerItem } from "./MotionReveal"
import PartnerLogo from "./PartnerLogo"
import SectionShell from "./SectionShell"

type AboutSectionProps = {
  config: HomeAboutConfig
}

export default function AboutSection({ config }: AboutSectionProps) {
  return (
    <SectionShell id={config.id} className="bg-(--home-dark-bg) text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute top-0 -left-32 size-96 rounded-full bg-(--home-primary) opacity-20 blur-3xl" />
        <div className="absolute -right-20 bottom-0 size-80 rounded-full bg-(--home-primary) opacity-10 blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-size-[72px_72px]" />
      </div>

      <div className="grid gap-12 pt-16 pb-12 sm:pt-20 sm:pb-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pt-24 lg:pb-16">
        <Reveal className="max-w-xl">
          <HomeBadge variant="dark">{config.badge}</HomeBadge>
          <h2 className="mt-6 text-3xl leading-tight font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mt-6 text-base leading-relaxed text-white/70">
            {config.description}
          </p>
          <p className="mt-4 border-l-2 border-(--home-primary) pl-4 text-sm leading-relaxed text-white/50">
            {config.secondaryDescription}
          </p>
          <HomeAction
            href={config.cta.href}
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-(--home-dark-bg) transition-colors hover:bg-(--home-primary-soft)"
          >
            {config.cta.label}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </HomeAction>
        </Reveal>

        <StaggerGrid className="grid gap-4 sm:grid-cols-2">
          {config.highlights.map((highlight) => (
            <StaggerItem
              key={highlight.label}
              lift={4}
              className="group rounded-2xl border border-white/10 bg-white/3 p-6 transition-colors hover:border-(--home-primary)/60 hover:bg-white/6"
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-white/5 text-white transition-colors group-hover:bg-(--home-primary)">
                <AppIcon name={highlight.icon} className="size-5" />
              </span>
              <p className="mt-5 text-3xl font-semibold tracking-tight text-white">
                {highlight.value}
              </p>
              <p className="mt-1 text-sm text-white/55">{highlight.label}</p>
            </StaggerItem>
          ))}
        </StaggerGrid>
      </div>

      <Reveal className="pb-16 sm:pb-20 lg:pb-24">
        <div className="flex items-center gap-4">
          <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
          <p className="text-sm font-medium tracking-wide text-white/45">
            {config.partners.title}
          </p>
          <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
        </div>

        <div className="mx-auto mt-10 flex max-w-2xl flex-wrap items-center justify-center gap-x-10 gap-y-7 sm:gap-x-14 lg:justify-between">
          {config.partners.items.map((partner) =>
            partner.href ? (
              <HomeAction
                key={partner.id}
                href={partner.href}
                ariaLabel={partner.name}
                className="group inline-flex text-white/85 transition-colors hover:text-white"
              >
                <PartnerLogo item={partner} />
              </HomeAction>
            ) : (
              <div
                key={partner.id}
                className="group text-white/85 transition-colors hover:text-white"
              >
                <PartnerLogo item={partner} />
              </div>
            )
          )}
        </div>
      </Reveal>
    </SectionShell>
  )
}
