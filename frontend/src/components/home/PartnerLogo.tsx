import { useState } from "react"

import type { HomePartnerItem } from "@/data/homeConfig"

type PartnerLogoProps = {
  item: HomePartnerItem
  className?: string
}

/**
 * Monochrome partner mark. Uses the configured `logoUrl` when available and
 * falls back to a crisp inline SVG + wordmark if the image is missing or fails
 * to load. Every mark inherits `currentColor` so the strip stays on-brand.
 */
export default function PartnerLogo({
  item,
  className = "",
}: PartnerLogoProps) {
  // Track which URL failed rather than a bare boolean, so a changed logoUrl
  // automatically gets a fresh attempt without a state-resetting effect.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const showImage = Boolean(item.logoUrl) && failedUrl !== item.logoUrl

  if (item.logoUrl && showImage) {
    return (
      <img
        src={item.logoUrl}
        alt={item.name}
        className={`h-7 w-auto object-contain opacity-85 brightness-0 invert transition-opacity group-hover:opacity-100 ${className}`}
        onError={() => setFailedUrl(item.logoUrl ?? null)}
      />
    )
  }

  const wrapperClassName = `inline-flex opacity-85 transition-opacity group-hover:opacity-100 ${className}`

  switch (item.id) {
    case "digitalocean":
      return (
        <span className={`${wrapperClassName} items-center gap-2`}>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            className="size-7 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <circle cx="12" cy="10" r="6.5" strokeDasharray="4 2.5" />
            <rect
              x="9"
              y="16.5"
              width="3"
              height="3"
              fill="currentColor"
              stroke="none"
            />
            <rect
              x="12.5"
              y="16.5"
              width="3"
              height="3"
              fill="currentColor"
              stroke="none"
              opacity={0.7}
            />
            <rect
              x="10.5"
              y="19.8"
              width="3"
              height="3"
              fill="currentColor"
              stroke="none"
              opacity={0.45}
            />
          </svg>
          <span className="text-base font-semibold tracking-tight">
            DigitalOcean
          </span>
        </span>
      )

    case "zoho":
      return (
        <span className={`${wrapperClassName} flex-col items-center gap-1`}>
          <svg
            viewBox="0 0 32 24"
            aria-hidden="true"
            focusable="false"
            className="h-6 w-8"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <rect
              x="2.2"
              y="4"
              width="9"
              height="9"
              rx="1.6"
              transform="rotate(-12 6.7 8.5)"
            />
            <rect
              x="11.5"
              y="2"
              width="9"
              height="9"
              rx="1.6"
              transform="rotate(12 16 6.5)"
            />
            <rect
              x="9"
              y="11"
              width="9"
              height="9"
              rx="1.6"
              transform="rotate(-12 13.5 15.5)"
            />
            <rect
              x="18"
              y="10"
              width="9"
              height="9"
              rx="1.6"
              transform="rotate(12 22.5 14.5)"
            />
          </svg>
          <span className="text-xs font-semibold tracking-widest">ZOHO</span>
        </span>
      )

    case "odoo":
      return (
        <span className={`${wrapperClassName} items-center`}>
          <span className="text-2xl leading-none font-bold tracking-tight">
            odoo
          </span>
        </span>
      )

    case "meta":
      return (
        <span className={`${wrapperClassName} items-center gap-2`}>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            className="size-7 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinejoin="round"
          >
            <path d="M12 12c-2.4-3.6-4.3-5.4-5.9-5.4a5.4 5.4 0 0 0 0 10.8c1.6 0 3.5-1.8 5.9-5.4Zm0 0c2.4 3.6 4.3 5.4 5.9 5.4a5.4 5.4 0 0 0 0-10.8c-1.6 0-3.5 1.8-5.9 5.4Z" />
          </svg>
          <span className="text-base font-semibold tracking-tight">Meta</span>
        </span>
      )

    case "microsoft":
      return (
        <span className={`${wrapperClassName} items-center gap-2`}>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            className="size-6 shrink-0"
            fill="currentColor"
          >
            <rect x="3" y="3" width="8" height="8" />
            <rect x="13" y="3" width="8" height="8" />
            <rect x="3" y="13" width="8" height="8" />
            <rect x="13" y="13" width="8" height="8" />
          </svg>
          <span className="text-base font-semibold tracking-tight">
            Microsoft
          </span>
        </span>
      )

    default:
      return (
        <span className={`${wrapperClassName} items-center`}>
          <span className="text-base font-medium">{item.name}</span>
        </span>
      )
  }
}
