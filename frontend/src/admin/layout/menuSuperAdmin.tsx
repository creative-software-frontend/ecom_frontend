import {
  FolderTree,
  Inbox,
  Layers,
  LayoutGridCircles,
  LayoutList,
  LifeBuoy,
  Megaphone,
  ScrollText,
  Settings,
  Store,
  Tags,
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
    type: "group",
    label: "Catalog",
    icon: Tags,
    items: [
      {
        type: "link",
        label: "Categories",
        href: "/admin/categories",
        icon: FolderTree,
      },
      {
        type: "link",
        label: "Brands",
        href: "/admin/brands",
        icon: Layers,
      },
      {
        type: "link",
        label: "Sections",
        href: "/admin/sections",
        icon: LayoutList,
      },
    ],
  },
  {
    type: "link",
    label: "Demo Request",
    href: "/admin/demo-requests",
    icon: Inbox,
  },
  {
    type: "link",
    label: "Recharge",
    href: "/admin/recharges",
    icon: Wallet,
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
