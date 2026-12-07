import type { ComponentType } from "react"

import SiBootstrap from "@icons-pack/react-simple-icons/icons/SiBootstrap"
import SiFastapi from "@icons-pack/react-simple-icons/icons/SiFastapi"
import SiFigma from "@icons-pack/react-simple-icons/icons/SiFigma"
import SiFirebase from "@icons-pack/react-simple-icons/icons/SiFirebase"
import SiFramer from "@icons-pack/react-simple-icons/icons/SiFramer"
import SiGo from "@icons-pack/react-simple-icons/icons/SiGo"
import SiJquery from "@icons-pack/react-simple-icons/icons/SiJquery"
import SiLaravel from "@icons-pack/react-simple-icons/icons/SiLaravel"
import SiMongodb from "@icons-pack/react-simple-icons/icons/SiMongodb"
import SiMysql from "@icons-pack/react-simple-icons/icons/SiMysql"
import SiNodedotjs from "@icons-pack/react-simple-icons/icons/SiNodedotjs"
import SiPhp from "@icons-pack/react-simple-icons/icons/SiPhp"
import SiPostgresql from "@icons-pack/react-simple-icons/icons/SiPostgresql"
import SiReact from "@icons-pack/react-simple-icons/icons/SiReact"
import SiTailwindcss from "@icons-pack/react-simple-icons/icons/SiTailwindcss"
import SiTypescript from "@icons-pack/react-simple-icons/icons/SiTypescript"
import SiVuedotjs from "@icons-pack/react-simple-icons/icons/SiVuedotjs"
import SiWebflow from "@icons-pack/react-simple-icons/icons/SiWebflow"
import SiWordpress from "@icons-pack/react-simple-icons/icons/SiWordpress"
import {
  SiExpress,
  SiPrisma,
  SiReacthookform,
  SiTanstack,
  SiZod,
} from "@icons-pack/react-simple-icons"

type TechIconProps = {
  className?: string
  size?: number
}

type TechIconComponent = ComponentType<TechIconProps>

function AdobeMark({ className = "size-6" }: TechIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M14.7 3H21v18h-3.6l-4.3-10.7L9.5 21H6L14.7 3Z" />
      <path d="M9.3 3H3v18h3.5L12 8.9 9.3 3Z" opacity="0.85" />
    </svg>
  )
}

const TECH_ICONS: Record<string, TechIconComponent> = {
  vuejs: SiVuedotjs,
  react: SiReact,
  jquery: SiJquery,
  bootstrap: SiBootstrap,
  tailwindcss: SiTailwindcss,
  laravel: SiLaravel,
  php: SiPhp,
  adobe: AdobeMark,
  fastapi: SiFastapi,
  node: SiNodedotjs,
  go: SiGo,
  postgresql: SiPostgresql,
  mongodb: SiMongodb,
  firebase: SiFirebase,
  wordpress: SiWordpress,
  webflow: SiWebflow,
  framer: SiFramer,
  figma: SiFigma,
  typescript: SiTypescript,
  zod: SiZod,
  "tanstack-query": SiTanstack,
  "react-hook-form": SiReacthookform,
  express: SiExpress,
  prisma: SiPrisma,
  mysql: SiMysql,
}

type TechIconRendererProps = {
  id: string
  className?: string
}

/**
 * Monochrome tech-stack logo. Simple Icons default to `currentColor`, so the
 * surrounding text colour (white on navy) controls the fill.
 */
export default function TechIcon({
  id,
  className = "size-7",
}: TechIconRendererProps) {
  const Icon = TECH_ICONS[id]
  if (!Icon) {
    return (
      <span
        className={`${className} flex items-center justify-center font-semibold`}
      >
        {id.slice(0, 2).toUpperCase()}
      </span>
    )
  }
  return <Icon className={className} />
}
