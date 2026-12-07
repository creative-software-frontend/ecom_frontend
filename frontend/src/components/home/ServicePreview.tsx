import { motion } from "motion/react"
import { Sparkles } from "lucide-react"

import type { HomeServicePreview } from "@/data/homeConfig"

const EASE = [0.22, 1, 0.36, 1] as const

type ServicePreviewProps = {
  preview: HomeServicePreview
  liveLabel: string
  periodLabel: string
}

/**
 * Config-driven system mockup. The bar chart, KPI figures and widgets all come
 * from the selected service so switching tabs feels like a real product tour.
 */
export default function ServicePreview({
  preview,
  liveLabel,
  periodLabel,
}: ServicePreviewProps) {
  return (
    <div className="rounded-3xl border border-slate-200/70 bg-(--home-surface-soft) p-3 shadow-[0_30px_70px_-45px_rgba(15,23,42,0.4)] sm:p-4">
      <div className="rounded-[1.4rem] border border-slate-200/60 bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2 rounded-full bg-rose-400" />
            <span className="size-2 rounded-full bg-amber-400" />
            <span className="size-2 rounded-full bg-emerald-400" />
          </div>
          <span className="truncate text-xs font-medium text-(--home-text-muted)">
            {preview.panelTitle}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-(--home-primary-soft) px-2 py-0.5 text-xs font-medium text-(--home-primary)">
            <Sparkles className="size-3" aria-hidden="true" />
            {liveLabel}
          </span>
        </div>

        <div className="mt-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-(--home-text-primary)">
              {preview.panelTitle}
            </h3>
            <p className="mt-1 text-xs text-(--home-text-muted)">
              {preview.panelSubtitle}
            </p>
          </div>
          <span className="hidden shrink-0 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-(--home-text-muted) sm:inline-flex">
            {periodLabel}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {preview.kpis.map((kpi, index) => (
            <motion.div
              key={kpi.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.3,
                delay: index * 0.05,
                ease: EASE,
              }}
              className="rounded-xl border border-slate-200/70 bg-white p-3"
            >
              <p className="text-xs text-(--home-text-muted)">{kpi.label}</p>
              <p className="mt-1.5 text-lg font-semibold tracking-tight text-(--home-text-primary)">
                {kpi.value}
              </p>
              <p className="mt-0.5 text-xs font-medium text-(--home-success)">
                {kpi.delta}
              </p>
            </motion.div>
          ))}
        </div>

        <div className="mt-3 rounded-2xl border border-slate-200/70 bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-(--home-text-primary)">
              {preview.chartTitle}
            </p>
            <p className="text-xs text-(--home-text-muted)">
              {preview.chartCaption}
            </p>
          </div>
          <div className="mt-4 flex h-28 items-end gap-1.5 sm:gap-2">
            {preview.bars.map((bar, index) => (
              <motion.div
                key={`${preview.chartTitle}-${index}`}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{
                  duration: 0.45,
                  delay: index * 0.04,
                  ease: EASE,
                }}
                className="flex-1 origin-bottom rounded-t-md bg-linear-to-t from-(--home-primary)/70 to-(--home-primary)"
                style={{ height: `${Math.max(8, Math.min(100, bar))}%` }}
              />
            ))}
          </div>
          <div className="mt-2 h-px w-full bg-slate-200" />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-slate-200/70 bg-white p-3.5">
            <p className="text-xs text-(--home-text-muted)">
              {preview.geoTitle}
            </p>
            <div className="relative mt-2 flex h-14 items-center justify-center overflow-hidden rounded-xl bg-(--home-surface-soft)">
              <div className="grid grid-cols-8 gap-1.5" aria-hidden="true">
                {Array.from({ length: 24 }).map((_, index) => (
                  <span
                    key={index}
                    className={`size-1.5 rounded-full ${
                      index % 5 === 0
                        ? "bg-[var(--home-primary)]"
                        : "bg-slate-300"
                    }`}
                  />
                ))}
              </div>
              <span className="absolute top-2 right-3 flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-(--home-primary) opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-(--home-primary)" />
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold text-(--home-text-primary)">
              {preview.geoValue}
            </p>
            <p className="text-xs text-(--home-text-muted)">
              {preview.geoCaption}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/70 bg-white p-3.5">
            <p className="text-xs text-(--home-text-muted)">
              {preview.statusTitle}
            </p>
            <div className="mt-2 flex h-14 items-center justify-center rounded-xl bg-(--home-surface-soft)">
              <span className="flex items-center gap-2 text-sm font-semibold text-(--home-text-primary)">
                <span className="relative flex size-2.5">
                  <span className="absolute inline-flex size-2.5 animate-ping rounded-full bg-(--home-success) opacity-60" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-(--home-success)" />
                </span>
                {preview.statusValue}
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold text-(--home-text-primary)">
              {preview.statusValue}
            </p>
            <p className="text-xs text-(--home-text-muted)">
              {preview.statusCaption}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
