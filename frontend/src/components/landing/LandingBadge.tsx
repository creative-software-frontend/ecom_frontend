import type { ReactNode } from "react"

type LandingBadgeProps = {
  children: ReactNode
  variant?: "light" | "dark"
  className?: string
}

/**
 * Small pill label used above every section heading.
 */
export default function LandingBadge({
  children,
  variant = "light",
  className = "",
}: LandingBadgeProps) {
  const shell =
    variant === "dark"
      ? "border-white/15 bg-white/5 text-white/75"
      : "border-slate-200 bg-white text-[var(--landing-text-muted)] shadow-sm"

  const dot =
    variant === "dark"
      ? "bg-white ring-4 ring-white/10"
      : "bg-[var(--landing-primary)] ring-4 ring-[var(--landing-primary-soft)]"

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium tracking-wide ${shell} ${className}`}
    >
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {children}
    </span>
  )
}
