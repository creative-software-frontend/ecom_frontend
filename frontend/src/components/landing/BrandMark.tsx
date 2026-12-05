type BrandMarkProps = {
  className?: string
  variant?: "primary" | "light"
}

/**
 * Geometric DZKOM mark: a rounded indigo tile with a cut-out "D" and an accent
 * notch. Pure SVG so it never 404s and can be recoloured from the theme.
 */
export default function BrandMark({
  className = "size-9",
  variant = "primary",
}: BrandMarkProps) {
  const tile = variant === "light" ? "#FFFFFF" : "var(--landing-primary)"
  const glyph = variant === "light" ? "var(--landing-primary)" : "#FFFFFF"
  const notch =
    variant === "light" ? "var(--landing-primary-soft)" : "rgba(255, 255, 255, 0.45)"

  return (
    <svg
      viewBox="0 0 44 44"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="1.5"
        width="41"
        height="41"
        rx="13"
        fill={tile}
        stroke={variant === "light" ? "rgba(15, 23, 42, 0.08)" : "transparent"}
        strokeWidth="1"
      />
      <path
        d="M12 11.5h10.2c6.4 0 10.8 4.2 10.8 10.5S28.6 32.5 22.2 32.5H12v-21Z"
        fill={glyph}
      />
      <path
        d="M18 16.8h4.3c3 0 4.7 1.9 4.7 5.2 0 3.4-1.7 5.2-4.7 5.2H18v-10.4Z"
        fill={tile}
      />
      <rect x="31" y="8" width="5" height="5" rx="1.5" fill={notch} />
    </svg>
  )
}
