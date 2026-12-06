import {
  Briefcase,
  ChartColumn,
  Cloud,
  CodeXml,
  Globe,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  Rocket,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  SquareCode,
  Store,
  Workflow,
  type LucideIcon,
} from "lucide-react"

const APP_ICONS: Record<string, LucideIcon> = {
  Briefcase,
  ChartColumn,
  Cloud,
  CodeXml,
  Globe,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  Rocket,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  SquareCode,
  Store,
  Workflow,
}

type AppIconProps = {
  name: string
  className?: string
  strokeWidth?: number
}

/**
 * Resolves a config icon id (a plain string) to a Lucide icon. Unknown ids
 * degrade to a sparkle instead of crashing the page.
 */
export default function AppIcon({
  name,
  className = "size-5",
  strokeWidth = 1.8,
}: AppIconProps) {
  const Icon = APP_ICONS[name] ?? Sparkles
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />
}
