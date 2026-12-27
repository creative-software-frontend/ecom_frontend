import { Suspense, useState } from "react"
import { Link, Outlet, useLocation } from "react-router"
import { AlertTriangle } from "lucide-react"
import { Header, MobileSidebar } from "./components/Header"
import { Sidebar } from "./components/Sidebar"
import { Footer } from "./components/Footer"
import { useAuth } from "../auth/AuthProvider"
import { shopMenu } from "./menu"
import { superAdminMenu } from "./menuSuperAdmin"
import { SettingsSkeleton } from "../components/settings/SettingsLayout"
import { useShopBalanceQuery } from "../hooks/useRechargeQuery"
import { APP_NAME } from "@/lib/appConfig"

const logo = "/logo.png"
const shortLogo = "/short_logo.png"
const SIDEBAR_STORAGE_KEY = "admin_sidebar_collapsed"

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true"
  } catch {
    return false
  }
}

export function AdminLayout() {
  const { state } = useAuth()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState<boolean>(readSidebarCollapsed)
  const [isHovered, setIsHovered] = useState(false)

  const isSuperAdmin =
    state.status === "authenticated" && state.user.role === "super_admin"
  const isShopAdmin =
    state.status === "authenticated" && state.user.role === "shop_admin"
  const menu = isSuperAdmin ? superAdminMenu : shopMenu
  const brandLabel = isSuperAdmin ? `${APP_NAME} · Platform` : APP_NAME
  const effectiveCollapsed = isCollapsed && !isHovered
  const balanceQuery = useShopBalanceQuery(isShopAdmin)
  const accountBalance =
    balanceQuery.data?.accountBalance ??
    (state.status === "authenticated" ? state.user.shop?.accountBalance ?? 0 : 0)
  const showLowBalanceBanner = isShopAdmin && accountBalance < 100

  function handleToggleCollapse() {
    setIsCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
      } catch {
        // Storage unavailable — ignore silently.
      }
      return next
    })
    setIsHovered(false)
  }

  return (
    <div className="admin-root min-h-dvh bg-(--bg-app) print:min-h-0 print:bg-white">
      <div className="flex min-h-dvh print:block print:min-h-0">
        <div
          className={`relative z-30 hidden shrink-0 transition-[width] duration-200 lg:block print:hidden ${
            isCollapsed ? "w-16" : "w-60"
          }`}
          onMouseEnter={() => {
            if (isCollapsed) setIsHovered(true)
          }}
          onMouseLeave={() => setIsHovered(false)}
        >
          <aside
            className={`admin-sidebar-shell flex h-dvh flex-col border-r border-(--border-light) bg-(--bg-surface) transition-[width] duration-200 ${
              isCollapsed
                ? `fixed top-0 left-0 z-30 ${effectiveCollapsed ? "w-16" : "w-60 shadow-sm"}`
                : "sticky top-0 z-21 w-60"
            }`}
          >
            <div
              className={`flex max-h-18 shrink-0 items-center overflow-hidden border-b border-(--border-light) bg-primary py-2 text-lg font-semibold ${
                effectiveCollapsed ? "justify-center px-2" : "px-3"
              }`}
            >
              {effectiveCollapsed ? (
                <img src={shortLogo} alt={brandLabel} className="w-42" />
              ) : (
                <img src={logo} alt={brandLabel} className="w-42" />
              )}
            </div>
            <Sidebar menu={menu} collapsed={effectiveCollapsed} />
          </aside>
        </div>
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col print:block print:min-h-0">
          <Header
            onToggleSidebar={() => setMobileOpen(true)}
            sidebarCollapsed={isCollapsed}
            onToggleCollapse={handleToggleCollapse}
          />
          <MobileSidebar
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            menu={menu}
            brandLabel={brandLabel}
          />
          <main className="flex-1 print:block">
            {showLowBalanceBanner ? (
              <div className="border-b border-(--status-pending-bg) bg-(--status-pending-bg) px-4 py-2.5 text-sm text-(--status-pending-text)">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2">
                    <AlertTriangle className="size-4 shrink-0" />
                    <span>
                      Low balance: your shop balance is below ৳100. Recharge now to avoid order interruptions.
                    </span>
                  </p>
                  <Link
                    to="/shop/recharge"
                    className="inline-flex h-7 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  >
                    Recharge
                  </Link>
                </div>
              </div>
            ) : null}
            <Suspense
              key={location.pathname}
              fallback={
                <div className="flex flex-col gap-5 bg-(--bg-app) p-4 sm:p-6">
                  <SettingsSkeleton />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </main>
          <Footer />
        </div>
      </div>
    </div>
  )
}

export default AdminLayout
