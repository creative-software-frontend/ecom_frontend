import type { CSSProperties } from "react"

import type { HomeTheme } from "@/data/homeConfig"

export type HomeThemeStyle = CSSProperties & Record<`--home-${string}`, string>

/**
 * Maps the homepage theme config onto CSS custom properties so every public
 * page shares the same `--home-*` design tokens.
 */
export function buildHomeThemeStyle(theme: HomeTheme): HomeThemeStyle {
  return {
    "--home-primary": theme.primary,
    "--home-primary-hover": theme.primaryHover,
    "--home-primary-soft": theme.primarySoft,
    "--home-dark-bg": theme.darkBg,
    "--home-dark-surface": theme.darkSurface,
    "--home-surface-soft": theme.surfaceSoft,
    "--home-text-primary": theme.textPrimary,
    "--home-text-muted": theme.textMuted,
    "--home-danger": theme.danger,
    "--home-success": theme.success,
  }
}
