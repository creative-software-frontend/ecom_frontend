type SocialIconProps = {
  id: string
  className?: string
}

/**
 * Minimal inline social marks. Lucide 1.x no longer ships brand icons, and the
 * landing page must never depend on an external asset URL.
 */
export default function SocialIcon({
  id,
  className = "size-4",
}: SocialIconProps) {
  const shared = {
    viewBox: "0 0 24 24",
    fill: "currentColor",
    className,
    "aria-hidden": true,
  } as const

  switch (id) {
    case "facebook":
      return (
        <svg {...shared}>
          <path d="M14 13.5h2.4l.5-3H14V9c0-.9.3-1.5 1.6-1.5H17V4.9c-.4-.1-1.4-.2-2.5-.2-2.4 0-3.9 1.4-3.9 4v1.8H8v3h2.6V21H14v-7.5Z" />
        </svg>
      )
    case "x":
      return (
        <svg {...shared}>
          <path d="M4 4h4.3l3.9 5.3L16.8 4H20l-6.1 7 6.4 9h-4.2l-4.3-5.8L6.7 20H3.5l6.5-7.4L4 4Z" />
        </svg>
      )
    case "linkedin":
      return (
        <svg {...shared}>
          <path d="M6.2 4.6a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8ZM4.5 9.8h3.4V20H4.5V9.8Zm5.7 0h3.3v1.4h.1c.4-.8 1.5-1.7 3.1-1.7 3 0 3.6 1.9 3.6 4.4V20h-3.4v-5.3c0-1.2 0-2.8-1.7-2.8s-1.9 1.3-1.9 2.7V20H10.2V9.8Z" />
        </svg>
      )
    case "instagram":
      return (
        <svg {...shared} fill="none">
          <rect
            x="3.5"
            y="3.5"
            width="17"
            height="17"
            rx="5"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="17" cy="7" r="1.2" fill="currentColor" />
        </svg>
      )
    case "youtube":
      return (
        <svg {...shared}>
          <path d="M21.6 8.1c-.2-1.2-.9-2-1.9-2.2C18 5.5 12 5.5 12 5.5s-6 0-7.7.4c-1 .2-1.7 1-1.9 2.2C2 9.7 2 12 2 12s0 2.3.4 3.9c.2 1.2.9 2 1.9 2.2 1.7.4 7.7.4 7.7.4s6 0 7.7-.4c1-.2 1.7-1 1.9-2.2.4-1.6.4-3.9.4-3.9s0-2.3-.4-3.9ZM10 15.2V8.8L15.5 12 10 15.2Z" />
        </svg>
      )
    default:
      return (
        <svg {...shared}>
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z" />
        </svg>
      )
  }
}
