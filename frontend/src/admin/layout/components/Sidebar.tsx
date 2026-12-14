import { useMemo, useState } from "react"
import { NavLink, useLocation } from "react-router"
import { ChevronDown } from "lucide-react"
import type { MenuItem } from "../menu"
import { useSidebarStats } from "@/admin/hooks/useSidebarStats"
import { useAuth, type AdminUser } from "../../auth/AuthProvider"
import { can, canAny } from "../../lib/permissions"

function isMenuItemVisible(item: MenuItem, user: AdminUser | null): boolean {
  if (item.type === "group") {
    const groupAllowed = item.shopAdminOnly
      ? user?.role === "shop_admin" || can(user, "*", "*")
      : !item.anyPermission || canAny(user, item.anyPermission)
    if (!groupAllowed) return false
    return item.items.some((child) => isMenuItemVisible(child, user))
  }
  if (item.shopAdminOnly) {
    if (!(user?.role === "shop_admin" || can(user, "*", "*"))) return false
  }
  if (item.anyPermission && !canAny(user, item.anyPermission)) return false
  return true
}

export function Sidebar({
  menu,
  collapsed = false,
}: {
  menu: MenuItem[]
  collapsed?: boolean
}) {
  const { data: stats } = useSidebarStats()
  const { state } = useAuth()
  const location = useLocation()
  const user = state.status === "authenticated" ? state.user : null
  const visibleMenu = useMemo(
    () => menu.filter((item) => isMenuItemVisible(item, user)),
    [menu, user]
  )
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})

  const getBadge = (item: MenuItem): string | number | undefined => {
    if (item.type !== "link") return undefined

    if (item.href === "/shop/orders" && stats?.pendingOrders !== undefined) {
      return stats.pendingOrders
    }
    if (item.href === "/shop/products" && stats?.totalProducts !== undefined) {
      return stats.totalProducts
    }
    if (item.href === "/admin/users" && stats?.totalUsers !== undefined) {
      return stats.totalUsers
    }
    if (item.href === "/admin/shops" && stats?.totalShops !== undefined) {
      return stats.totalShops
    }
    if (
      item.href === "/admin/demo-requests" &&
      stats?.newDemoRequests !== undefined
    ) {
      return stats.newDemoRequests
    }

    return item.badge
  }

  const renderLink = (item: Extract<MenuItem, { type: "link" }>, nested = false) => {
    const Icon = item.icon
    if (item.disabled) {
      return (
        <li key={item.label}>
          <div
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={`flex cursor-not-allowed items-center rounded-sm py-2 text-sm font-medium text-(--text-muted) opacity-50 ${
              collapsed ? "justify-center px-2" : nested ? "gap-2 px-3 pl-9" : "gap-2 px-3"
            }`}
          >
            <Icon className="icon-size shrink-0" />
            <span className={`truncate ${collapsed ? "hidden" : ""}`}>{item.label}</span>
          </div>
        </li>
      )
    }

    const badge = getBadge(item)
    const showBadge =
      badge !== undefined && badge !== null && badge !== 0 && badge !== ""
    const accessibleLabel = showBadge ? `${item.label} (${badge})` : item.label

    return (
      <li key={item.label}>
        <NavLink
          to={item.href}
          end={false}
          title={collapsed ? accessibleLabel : undefined}
          aria-label={collapsed ? accessibleLabel : undefined}
          className={({ isActive }) =>
            `flex items-center rounded-md py-2 text-sm font-medium transition-colors ${
              collapsed ? "justify-center px-2" : "justify-between px-3"
            } ${nested && !collapsed ? "pl-9" : ""} ${
              isActive
                ? "bg-primary font-semibold text-white"
                : "text-(--text-primary) hover:bg-(--bg-surface-hover)"
            }`
          }
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex shrink-0 items-center justify-center">
              <Icon className="icon-size" />
              <span
                aria-hidden="true"
                className={`absolute -top-1 -right-1 size-2 rounded-full bg-amber-500 ${
                  collapsed && showBadge ? "block" : "hidden"
                }`}
              />
            </span>
            <span className={`truncate ${collapsed ? "hidden" : ""}`}>{item.label}</span>
          </div>
          <span
            className={`shrink-0 rounded-full bg-(--status-pending-bg) px-2 py-0.5 text-xs font-semibold text-(--status-pending-text) tabular-nums ${
              !collapsed && showBadge ? "inline-flex" : "hidden"
            }`}
          >
            {badge ?? ""}
          </span>
        </NavLink>
      </li>
    )
  }

  return (
    <nav className="min-h-0 flex-1 overflow-y-auto bg-(--bg-surface) px-2 py-2">
      <ul className="space-y-1">
        {visibleMenu.map((item: MenuItem) => {
          if (item.type === "link" && item.href) {
            return renderLink(item)
          }

          if (item.type === "group") {
            const Icon = item.icon
            const children = item.items.filter((child) => isMenuItemVisible(child, user))
            const isActive = children.some(
              (child) => child.type === "link" && location.pathname.startsWith(child.href)
            )
            const isOpen = collapsed ? true : (openGroups[item.label] ?? isActive)
            return (
              <li key={item.label}>
                <button
                  type="button"
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenGroups((prev) => ({
                      ...prev,
                      [item.label]: !(prev[item.label] ?? isActive),
                    }))
                  }
                  className={`flex w-full items-center rounded-md py-2 text-sm font-medium transition-colors ${
                    collapsed ? "justify-center px-2" : "justify-between px-3"
                  } ${
                    isActive
                      ? "bg-(--primary-soft) text-(--primary)"
                      : "text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="icon-size shrink-0" />
                    <span className={`truncate ${collapsed ? "hidden" : ""}`}>{item.label}</span>
                  </span>
                  {!collapsed && (
                    <ChevronDown
                      className={`size-4 shrink-0 text-(--text-muted) transition-transform ${isOpen ? "rotate-180" : ""}`}
                    />
                  )}
                </button>
                {isOpen && !collapsed && (
                  <ul className="mt-1 space-y-1">
                    {children.map((child) =>
                      child.type === "link" ? renderLink(child, true) : null
                    )}
                  </ul>
                )}
                {collapsed && (
                  <ul className="mt-1 space-y-1">
                    {children.map((child) =>
                      child.type === "link" ? renderLink(child, false) : null
                    )}
                  </ul>
                )}
              </li>
            )
          }

          return null
        })}
      </ul>
    </nav>
  )
}

export default Sidebar
