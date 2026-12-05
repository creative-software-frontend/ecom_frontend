import { motion } from "motion/react"
import { ArrowUpRight, Sparkles } from "lucide-react"

import type { LandingHeroConfig } from "@/data/landingConfig"
import AppIcon from "./AppIcon"
import BrandMark from "./BrandMark"
import LandingAction from "./LandingAction"
import LandingBadge from "./LandingBadge"
import SectionShell from "./SectionShell"
import TechIcon from "./TechIcon"

type HeroSectionProps = {
  config: LandingHeroConfig
  brand: string
}

const PILL_POSITIONS = [
  "left-1/2 top-0 -translate-x-1/2",
  "left-0 top-[18%]",
  "right-0 top-[22%]",
  "left-0 bottom-[22%]",
  "right-0 bottom-[16%]",
]

export default function HeroSection({ config, brand }: HeroSectionProps) {
  return (
    <SectionShell
      id={config.id}
      className="bg-white"
      containerClassName="relative"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 h-140 w-225 -translate-x-1/2 rounded-full bg-(--landing-primary-soft) opacity-80 blur-3xl" />
        <div className="absolute -right-24 top-24 size-72 rounded-full bg-(--landing-primary-soft) opacity-70 blur-3xl" />
        <div className="absolute -left-32 bottom-0 size-80 rounded-full bg-(--landing-surface-soft) blur-3xl" />
      </div>

      <div className="grid items-center gap-16 py-14 sm:py-20 lg:grid-cols-2 lg:gap-8 lg:py-24">
        <div className="relative z-10 max-w-xl">
          <LandingBadge>{config.badge}</LandingBadge>

          <h1 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight text-(--landing-text-primary) sm:text-5xl lg:text-6xl">
            {config.title}{" "}
            <span className="text-(--landing-primary)">
              {config.titleAccent}
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-(--landing-text-muted) sm:text-lg">
            {config.subtitle}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <LandingAction
              href={config.primaryCta.href}
              className="inline-flex items-center gap-2 rounded-full bg-(--landing-primary) px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_36px_-16px_var(--landing-primary)] transition-colors hover:bg-(--landing-primary-hover)"
            >
              {config.primaryCta.label}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </LandingAction>
            <LandingAction
              href={config.secondaryCta.href}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-(--landing-text-primary) transition-colors hover:border-(--landing-primary) hover:text-(--landing-primary)"
            >
              {config.secondaryCta.label}
            </LandingAction>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <div className="flex -space-x-2">
              {config.avatars.map((initials) => (
                <span
                  key={initials}
                  className="flex size-9 items-center justify-center rounded-full bg-(--landing-primary-soft) text-xs font-semibold text-(--landing-primary) ring-2 ring-white"
                >
                  {initials}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 text-sm text-(--landing-text-muted)">
              <Sparkles
                className="size-4 text-(--landing-primary)"
                aria-hidden="true"
              />
              {config.trustText}
            </div>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-lg">
          <div
            aria-hidden="true"
            className="absolute inset-4 -z-10 rounded-[3rem] bg-[radial-gradient(circle_at_center,var(--landing-primary-soft)_1px,transparent_1px)] bg-size-[22px_22px] opacity-80"
          />

          <div className="relative mx-auto aspect-square w-full max-w-117.5">
            <div
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 size-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--landing-primary-soft) blur-3xl"
            />

            <motion.div
              className="absolute inset-0 flex items-center justify-center"
              animate={{ y: [0, -12, 0] }}
              transition={{
                duration: 6,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <svg
                viewBox="0 0 400 380"
                className="h-full w-full drop-shadow-[0_30px_50px_rgba(15,23,42,0.12)]"
                role="img"
                aria-label={`${brand} isometric platform box`}
              >
                <defs>
                  <linearGradient id="hero-cavity" x1="0" y1="0" x2="1" y2="1">
                    <stop
                      offset="0%"
                      stopColor="var(--landing-primary)"
                      stopOpacity="0.95"
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--landing-primary-hover)"
                      stopOpacity="0.95"
                    />
                  </linearGradient>
                </defs>

                <ellipse
                  cx="200"
                  cy="330"
                  rx="128"
                  ry="24"
                  fill="var(--landing-primary-soft)"
                />

                <polygon
                  points="200,38 306,100 200,162 94,100"
                  fill="#FFFFFF"
                  stroke="var(--landing-primary-soft)"
                  strokeWidth="2"
                />
                <polygon
                  points="200,58 288,109 200,160 112,109"
                  fill="var(--landing-primary-soft)"
                />

                <polygon
                  points="200,76 322,148 200,220 78,148"
                  fill="#FFFFFF"
                  stroke="var(--landing-primary-soft)"
                  strokeWidth="2"
                />
                <polygon
                  points="200,98 298,155 200,212 102,155"
                  fill="var(--landing-surface-soft)"
                />
                <polygon
                  points="200,126 270,166 200,206 130,166"
                  fill="url(#hero-cavity)"
                />

                <polygon
                  points="78,148 200,220 200,308 78,236"
                  fill="#FFFFFF"
                  stroke="var(--landing-primary-soft)"
                  strokeWidth="2"
                />
                <polygon
                  points="322,148 200,220 200,308 322,236"
                  fill="var(--landing-surface-soft)"
                  stroke="var(--landing-primary-soft)"
                  strokeWidth="2"
                />

                <polygon
                  points="92,172 148,202 148,274 92,244"
                  fill="var(--landing-primary-soft)"
                  opacity="0.55"
                />
                <polygon
                  points="308,172 252,202 252,274 308,244"
                  fill="var(--landing-primary-soft)"
                  opacity="0.35"
                />

                <circle
                  cx="120"
                  cy="286"
                  r="8"
                  fill="var(--landing-primary)"
                  opacity="0.25"
                />
                <circle
                  cx="286"
                  cy="118"
                  r="6"
                  fill="var(--landing-primary)"
                  opacity="0.3"
                />
              </svg>
            </motion.div>

            <motion.div
              className="absolute left-1/2 top-1/2 z-20 w-52 -translate-x-1/2 -translate-y-1/2 -rotate-3"
              animate={{ y: [-6, 4, -6] }}
              transition={{
                duration: 5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/80 bg-white/95 px-5 py-4 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.35)] backdrop-blur">
                <BrandMark className="size-10" />
                <span className="text-base font-bold tracking-tight text-(--landing-text-primary)">
                  {config.emblemLabel}
                </span>
                <span className="text-center text-xs font-medium text-(--landing-text-muted)">
                  {config.emblemCaption}
                </span>
              </div>
            </motion.div>

            {config.floatingPills.map((pill, index) => (
              <motion.div
                key={pill}
                className={`absolute z-30 ${PILL_POSITIONS[index % PILL_POSITIONS.length]}`}
                animate={{ y: [0, -9, 0] }}
                transition={{
                  duration: 4 + index * 0.45,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: index * 0.3,
                }}
              >
                <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-semibold text-(--landing-text-primary) shadow-[0_14px_30px_-18px_rgba(15,23,42,0.45)]">
                  <span className="size-1.5 rounded-full bg-(--landing-primary)" />
                  {pill}
                </span>
              </motion.div>
            ))}

            <motion.div
              className="absolute bottom-[38%] left-1/2 z-30 hidden translate-x-[-128%] sm:block"
              animate={{ y: [0, -7, 0] }}
              transition={{
                duration: 5.5,
                repeat: Infinity,
                ease: "easeInOut",
                delay: 0.6,
              }}
            >
              <span className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-medium text-(--landing-text-muted) shadow-sm">
                <AppIcon
                  name={config.chips[0]?.icon ?? "ShoppingBag"}
                  className="size-3.5 text-(--landing-primary)"
                />
                <span className="hidden sm:inline">
                  {config.chips[0]?.label ?? ""}
                </span>
              </span>
            </motion.div>

            <motion.div
              className="absolute bottom-[40%] right-0 z-30 hidden sm:block"
              animate={{ y: [0, 7, 0] }}
              transition={{
                duration: 6.5,
                repeat: Infinity,
                ease: "easeInOut",
                delay: 0.2,
              }}
            >
              <span className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-medium text-(--landing-text-muted) shadow-sm">
                <AppIcon
                  name={config.chips[1]?.icon ?? "Workflow"}
                  className="size-3.5 text-(--landing-primary)"
                />
                <span className="hidden sm:inline">
                  {config.chips[1]?.label ?? ""}
                </span>
              </span>
            </motion.div>
          </div>
        </div>
      </div>

      <div className="relative border-t border-slate-200/70 py-6">
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 sm:justify-between">
          <p className="text-xs font-medium uppercase tracking-wide text-(--landing-text-muted)">
            {config.integrationCaption}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-slate-400">
            {config.integrations.map((integration) => (
              <span
                key={integration}
                className="transition-colors hover:text-slate-600"
              >
                <TechIcon id={integration} className="size-5" />
              </span>
            ))}
          </div>
        </div>
      </div>
    </SectionShell>
  )
}
