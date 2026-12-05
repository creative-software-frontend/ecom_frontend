import type { LandingTechConfig } from "@/data/landingConfig"
import LandingBadge from "./LandingBadge"
import SectionShell from "./SectionShell"
import TechIcon from "./TechIcon"

type TechStackSectionProps = {
  config: LandingTechConfig
}

export default function TechStackSection({ config }: TechStackSectionProps) {
  return (
    <SectionShell
      id={config.id}
      className="bg-(--landing-dark-bg) text-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute left-1/2 top-0 h-72 w-175 -translate-x-1/2 rounded-full bg-(--landing-primary) opacity-20 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.06),transparent_55%)]" />
      </div>

      <div className="py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <LandingBadge variant="dark">{config.badge}</LandingBadge>
          <h2 className="mt-6 text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-white/60">
            {config.subtitle}
          </p>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-4 lg:grid-cols-5">
          {config.items.map((item) => (
            <div
              key={item.id}
              className="group flex flex-col items-center justify-center gap-3 bg-(--landing-dark-bg) px-4 py-8 transition-colors duration-300 hover:bg-(--landing-dark-surface)"
            >
              <span className="text-white/70 transition-colors duration-300 group-hover:text-white">
                <TechIcon id={item.id} className="size-7" />
              </span>
              <span className="text-xs font-medium uppercase tracking-wide text-white/45 transition-colors duration-300 group-hover:text-white/80">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </SectionShell>
  )
}
