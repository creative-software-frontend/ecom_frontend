import type { ReactNode } from "react"

type SectionShellProps = {
  id: string
  children: ReactNode
  className?: string
  containerClassName?: string
}

/**
 * Consistent section wrapper: anchor id, overflow guard and the shared
 * max-width container used by every landing section.
 */
export default function SectionShell({
  id,
  children,
  className = "",
  containerClassName = "",
}: SectionShellProps) {
  return (
    <section
      id={id}
      className={`relative isolate scroll-mt-24 ${className}`}
    >
      <div
        className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${containerClassName}`}
      >
        {children}
      </div>
    </section>
  )
}
