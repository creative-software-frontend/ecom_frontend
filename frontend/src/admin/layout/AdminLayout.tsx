import { Suspense, useState } from "react"
import { Outlet, useLocation } from "react-router"
import { Header, MobileSidebar } from "./components/Header"
import { Sidebar } from "./components/Sidebar"
import { Footer } from "./components/Footer"
import { useAuth } from "../auth/AuthProvider"
import { shopMenu } from "./menu"
import { superAdminMenu } from "./menuSuperAdmin"
import { SettingsSkeleton } from "../components/settings/SettingsLayout"
import { getInitials } from "../lib/initials"
import { APP_NAME } from "@/lib/appConfig"

const logo = "/logo.png"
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
  const menu = isSuperAdmin ? superAdminMenu : shopMenu
  const brandLabel = isSuperAdmin ? `${APP_NAME} · Platform` : APP_NAME
  const effectiveCollapsed = isCollapsed && !isHovered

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
    <div className="admin-root min-h-dvh bg-(--bg-app)">
      <div className="flex min-h-dvh">
        <div
          className={`relative z-30 hidden shrink-0 transition-[width] duration-200 lg:block ${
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
              className={`flex h-14 shrink-0 items-center overflow-hidden border-b border-(--border-light) bg-(--bg-surface) text-lg font-semibold ${
                effectiveCollapsed ? "justify-center px-2" : "px-3"
              }`}
            >
              {effectiveCollapsed ? (
                <span
                  title={brandLabel}
                  className="flex size-9 shrink-0 items-center justify-center rounded-md bg-(--primary-soft) text-sm font-bold text-primary"
                >
                  {getInitials(APP_NAME)}
                </span>
              ) : (
                <img
                  src={logo}
                  alt={brandLabel}
                  className="h-20 w-auto object-contain"
                />
              )}
            </div>
            <Sidebar menu={menu} collapsed={effectiveCollapsed} />
          </aside>
        </div>
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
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
          <main className="flex-1">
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
