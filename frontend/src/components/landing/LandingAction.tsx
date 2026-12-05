import type { CSSProperties, MouseEventHandler, ReactNode } from "react"
import { Link } from "react-router"

type LandingActionProps = {
  href: string
  children: ReactNode
  className?: string
  ariaLabel?: string
  style?: CSSProperties
  onClick?: MouseEventHandler<HTMLAnchorElement>
}

/**
 * Renders an internal react-router link for app routes ("/login",
 * "/shop/register") and a plain anchor for in-page or external destinations.
 */
export default function LandingAction({
  href,
  children,
  className,
  ariaLabel,
  style,
  onClick,
}: LandingActionProps) {
  const isInternalRoute = href.startsWith("/") && !href.startsWith("//")

  if (isInternalRoute) {
    return (
      <Link
        to={href}
        className={className}
        aria-label={ariaLabel}
        style={style}
        onClick={onClick}
      >
        {children}
      </Link>
    )
  }

  const isExternal = href.startsWith("http")

  return (
    <a
      href={href}
      className={className}
      aria-label={ariaLabel}
      style={style}
      onClick={onClick}
      {...(isExternal
        ? { target: "_blank", rel: "noreferrer noopener" }
        : undefined)}
    >
      {children}
    </a>
  )
}
