import {
  Archive,
  Inbox,
  LayoutGridCircles,
  LifeBuoy,
  Megaphone,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  User,
  UserRoundGroup,
  UserShield,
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
  {
    type: "link",
    label: "Roles",
    href: "/admin/roles",
    icon: UserShield,
  },
  { type: "link", label: "Shops", href: "/admin/shops", icon: Store },
  { type: "link", label: "Orders", href: "/admin/orders", icon: ShoppingCart },
  { type: "link", label: "Products", href: "/admin/products", icon: Archive },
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
