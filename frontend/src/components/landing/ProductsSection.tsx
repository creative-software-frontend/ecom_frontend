import { ArrowUpRight } from "lucide-react"

import type { LandingProductsConfig } from "@/data/landingConfig"
import AppIcon from "./AppIcon"
import LandingAction from "./LandingAction"
import LandingBadge from "./LandingBadge"
import SectionShell from "./SectionShell"

type ProductsSectionProps = {
  config: LandingProductsConfig
}

export default function ProductsSection({ config }: ProductsSectionProps) {
  return (
    <SectionShell id={config.id} className="bg-white">
      <div className="py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <LandingBadge>{config.badge}</LandingBadge>
          <h2 className="mt-6 text-3xl font-semibold leading-tight tracking-tight text-(--landing-text-primary) sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <div className="mt-6 flex items-center justify-center gap-1.5">
            {config.dividerColors.map((color) => (
              <span
                key={color}
                className="size-1.5 rounded-full"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
            ))}
          </div>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-(--landing-text-muted)">
            {config.subtitle}
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {config.items.map((product) => (
            <LandingAction
              key={product.id}
              href={product.href}
              style={
                product.featured
                  ? { backgroundColor: product.accentSoft }
                  : undefined
              }
              className={`group flex flex-col rounded-2xl border border-slate-200/70 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-(--landing-primary)/40 hover:shadow-[0_30px_60px_-42px_rgba(15,23,42,0.55)] ${
                product.featured
                  ? ""
                  : "bg-white hover:bg-[var(--landing-surface-soft)]"
              }`}
            >
              <span
                className="inline-flex size-12 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105"
                style={{
                  backgroundColor: product.featured
                    ? "rgba(255, 255, 255, 0.8)"
                    : product.accentSoft,
                  color: product.accent,
                }}
              >
                <AppIcon name={product.icon} className="size-5" />
              </span>

              <p
                className="mt-5 text-xs font-semibold uppercase tracking-wide"
                style={{ color: product.accent }}
              >
                {product.tagline}
              </p>
              <h3 className="mt-1.5 text-lg font-semibold tracking-tight text-(--landing-text-primary)">
                {product.name}
              </h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-(--landing-text-muted)">
                {product.description}
              </p>

              <div className="mt-5 flex items-end justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {product.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-medium text-(--landing-text-muted) ring-1 ring-slate-200/80"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <span
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:rotate-45"
                  style={{ backgroundColor: product.accent }}
                  aria-hidden="true"
                >
                  <ArrowUpRight className="size-4" />
                </span>
              </div>
            </LandingAction>
          ))}
        </div>
      </div>
    </SectionShell>
  )
}
