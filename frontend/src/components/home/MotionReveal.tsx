import { motion, type Variants } from "motion/react"
import type { AriaRole, ReactNode } from "react"

/**
 * Shared easing + viewport constants so every section reveals with the same
 * rhythm. `amount: 0.12` is intentionally low: tall sections on a 390px screen
 * start revealing as soon as a sliver enters the viewport, so nothing can get
 * stuck at `opacity: 0`.
 */
const EASE = [0.22, 1, 0.36, 1] as const
const VIEWPORT = { once: true, amount: 0.12 } as const

const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: EASE },
  },
}

type RevealProps = {
  children: ReactNode
  className?: string
  id?: string
  delay?: number
  duration?: number
  role?: AriaRole
  ariaLabel?: string
}

/** Subtle upward fade-in used for section headers and standalone blocks. */
export function Reveal({
  children,
  className,
  id,
  delay = 0,
  duration = 0.5,
  role,
  ariaLabel,
}: RevealProps) {
  return (
    <motion.div
      id={id}
      className={className}
      role={role}
      aria-label={ariaLabel}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT}
      transition={{ duration, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}

type StaggerGridProps = {
  children: ReactNode
  className?: string
  stagger?: number
  delay?: number
}

/** Grid wrapper that hands a staggered reveal down to its `StaggerItem`s. */
export function StaggerGrid({
  children,
  className,
  stagger = 0.07,
  delay = 0,
}: StaggerGridProps) {
  const variants: Variants = {
    hidden: {},
    visible: {
      transition: { staggerChildren: stagger, delayChildren: delay },
    },
  }

  return (
    <motion.div
      className={className}
      variants={variants}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT}
    >
      {children}
    </motion.div>
  )
}

type StaggerItemProps = {
  children: ReactNode
  className?: string
  lift?: number
}

/** Individual stagger child. `lift` adds an optional hover raise in pixels. */
export function StaggerItem({
  children,
  className,
  lift = 0,
}: StaggerItemProps) {
  return (
    <motion.div
      className={className}
      variants={staggerItemVariants}
      whileHover={lift > 0 ? { y: -lift } : undefined}
      transition={{ duration: 0.25, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}
