import {
  BookOpen,
  Briefcase,
  ChartColumn,
  Cloud,
  CodeXml,
  Globe,
  GraduationCap,
  Handshake,
  Headphones,
  Info,
  Layers,
  LayoutDashboard,
  Newspaper,
  Rocket,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  SquareCode,
  Store,
  Target,
  Trophy,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react"

const APP_ICONS: Record<string, LucideIcon> = {
  BookOpen,
  Briefcase,
  ChartColumn,
  Cloud,
  CodeXml,
  Globe,
  GraduationCap,
  Handshake,
  Headphones,
  Info,
  Layers,
  LayoutDashboard,
  Newspaper,
  Rocket,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  SquareCode,
  Store,
  Target,
  Trophy,
  Users,
  Workflow,
}

type AppIconProps = {
  name: string
  className?: string
  strokeWidth?: number
}

/**
 * Resolves a config icon id to a Lucide icon with safe fallback.
 */
export default function AppIcon({
  name,
  className = "size-5",
  strokeWidth = 1.8,
}: AppIconProps) {
  const Icon = APP_ICONS[name] ?? Sparkles
  return (
    <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />
  )
}
