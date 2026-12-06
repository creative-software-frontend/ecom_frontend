type ClientMarkProps = {
  shape: string
  className?: string
}

/**
 * Abstract geometric client marks. The client name beside it carries the
 * identity, so these stay deliberately simple and monochrome.
 */
export default function ClientMark({
  shape,
  className = "size-6",
}: ClientMarkProps) {
  const shared = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    className,
    "aria-hidden": true,
  } as const

  switch (shape) {
    case "orbit":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" />
          <ellipse cx="12" cy="12" rx="9.5" ry="4.2" transform="rotate(-28 12 12)" />
        </svg>
      )
    case "hexagon":
      return (
        <svg {...shared}>
          <path d="M12 3.2 19.5 7.5v9L12 20.8 4.5 16.5v-9L12 3.2Z" />
          <path d="M12 8.2 15.8 10.4v4.4L12 17 8.2 14.8v-4.4L12 8.2Z" />
        </svg>
      )
    case "layers":
      return (
        <svg {...shared}>
          <path d="m12 3.5 8.5 4.4L12 12.3 3.5 7.9 12 3.5Z" />
          <path d="m5.7 11.4-2.2 1.1 8.5 4.4 8.5-4.4-2.2-1.1" />
          <path d="m5.7 15.6-2.2 1.1 8.5 4.4 8.5-4.4-2.2-1.1" />
        </svg>
      )
    case "leaf":
      return (
        <svg {...shared}>
          <path d="M19.5 4.5C11 4.5 5 8.4 5 14a5 5 0 0 0 5 5c5.6 0 9.5-6 9.5-14.5Z" />
          <path d="M4.5 20c2.4-4.4 5.6-7.6 10-9.5" />
        </svg>
      )
    case "prism":
      return (
        <svg {...shared}>
          <path d="M12 3 21 19.5H3L12 3Z" />
          <path d="M12 3v16.5M7.5 11.2h9" />
        </svg>
      )
    default:
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="8.5" />
        </svg>
      )
  }
}
