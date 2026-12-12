import {
  Inbox,
  LayoutGridCircles,
  LifeBuoy,
  Megaphone,
  ScrollText,
  Settings,
  ShieldCheck,
  Store,
  User,
  UserRoundGroup,
  Wallet,
} from "lucide-react"
import type { MenuItem } from "./menu"

export const superAdminMenu: MenuItem[] = [
  {
    type: "link",
    label: "Dashboard",
    href: "/admin/dashboard",
    icon: LayoutGridCircles,
  },
  { type: "link", label: "Users", href: "/admin/users", icon: UserRoundGroup },

  { type: "link", label: "Shops", href: "/admin/shops", icon: Store },
  {
    type: "link",
    label: "Demo Requests",
    href: "/admin/demo-requests",
    icon: Inbox,
  },
  {
    type: "link",
    label: "Recharges",
    href: "/admin/recharges",
    icon: Wallet,
  },
  {
    type: "link",
    label: "Ownership",
    href: "/admin/ownership",
    icon: ShieldCheck,
  },
  { type: "link", label: "News", href: "/admin/news", icon: Megaphone },

  { type: "link", label: "Support", href: "/admin/support", icon: LifeBuoy },
  { type: "link", label: "Audit Logs", href: "/admin/audit", icon: ScrollText },
  {
    type: "link",
    label: "Platform Settings",
    href: "/admin/settings",
    icon: Settings,
  },
  { type: "link", label: "Profile", href: "/admin/profile", icon: User },
]
