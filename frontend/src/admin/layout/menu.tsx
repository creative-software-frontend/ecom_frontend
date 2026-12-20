import {
  Archive,
  BarChart3,
  Bot,
  LayoutGridCircles,
  LayoutTemplate,
  LifeBuoy,
  Megaphone,
  MessageSquare,
  Newspaper,
  Package,
  Puzzle,
  ReceiptText,
  Settings,
  Sparkles,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import type { PermissionCheck } from "../lib/permissions"

export type MenuItem =
  // | { type: "section"; label: string }
  | {
      type: "link"
      label: string
      href: string
      badge?: string | number
      disabled?: boolean
      icon: LucideIcon
      anyPermission?: readonly PermissionCheck[]
      shopAdminOnly?: boolean
    }
  | {
      type: "group"
      label: string
      icon: LucideIcon
      items: MenuItem[]
      disabled?: boolean
      anyPermission?: readonly PermissionCheck[]
      shopAdminOnly?: boolean
    }

/** Shop-admin sidebar menu. Super admin uses `superAdminMenu` instead. */
export const shopMenu: MenuItem[] = [
  // { type: "section", label: "Fulfillment" },
  {
    type: "link",
    label: "Dashboard",
    href: "/shop/dashboard",
    icon: LayoutGridCircles,
  },
  {
    type: "link",
    label: "Orders",
    href: "/shop/orders",
    badge: 0,
    icon: Package,
    anyPermission: [["orders", "read"]],
  },
  {
    type: "link",
    label: "Products",
    href: "/shop/products",
    badge: 0,
    icon: Archive,
    anyPermission: [["products", "read"]],
  },
  {
    type: "link",
    label: "Landing",
    href: "/shop/landing-pages",
    icon: LayoutTemplate,
    anyPermission: [["pages", "read"]],
  },
  {
    type: "link",
    label: "Customers",
    href: "/shop/customers",
    icon: UsersRound,
    anyPermission: [["orders", "read"]],
  },
  {
    type: "link",
    label: "Expense",
    href: "/shop/expenses",
    icon: ReceiptText,
    anyPermission: [["expenses", "read"]],
  },
  {
    type: "link",
    label: "Reports",
    href: "/shop/reports",
    icon: BarChart3,
    anyPermission: [["orders", "read"]],
  },
  {
    type: "group",
    label: "Automation",
    icon: Bot,
    items: [
      {
        type: "link",
        label: "Inbox",
        href: "/shop/automation/inbox",
        icon: MessageSquare,
      },
      {
        type: "link",
        label: "AI Studio",
        href: "/shop/automation/ai-studio",
        icon: Sparkles,
      },
      {
        type: "link",
        label: "Meta Ads",
        href: "/shop/automation/meta-ads",
        icon: Megaphone,
      },
    ],
  },
  {
    type: "link",
    label: "Users",
    href: "/shop/users",
    badge: 0,
    icon: Users,
    shopAdminOnly: true,
  },

  {
    type: "link",
    label: "News",
    href: "/shop/news",
    icon: Newspaper,
  },
  {
    type: "link",
    label: "Support",
    href: "/shop/support",
    icon: LifeBuoy,
  },
  // { type: "section", label: "Configuration" },
  {
    type: "link",
    label: "Wordpress Plugin",
    href: "/shop/plugin",
    icon: Puzzle,
    anyPermission: [["settings", "read"]],
  },
  {
    type: "link",
    label: "Settings",
    href: "/shop/settings",
    icon: Settings,
    anyPermission: [
      ["settings", "read"],
      ["coupons", "read"],
      ["pages", "read"],
      ["courier", "read"],
      ["marketing", "read"],
    ],
  },
]
