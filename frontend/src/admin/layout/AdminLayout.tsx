import { Suspense, useState } from "react"
import { Outlet, useLocation } from "react-router"
import { Header, MobileSidebar } from "./components/Header"
import { Sidebar } from "./components/Sidebar"
import { Footer } from "./components/Footer"
import { useAuth } from "../auth/AuthProvider"
import { shopMenu } from "./menu"
import { superAdminMenu } from "./menuSuperAdmin"
import { SettingsSkeleton } from "../components/settings/SettingsLayout"
import { APP_NAME } from "@/lib/appConfig"
const logo = "/logo.png"

export function AdminLayout() {
  const { state } = useAuth()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)

  const isSuperAdmin =
    state.status === "authenticated" && state.user.role === "super_admin"
  const menu = isSuperAdmin ? superAdminMenu : shopMenu
  const brandLabel = isSuperAdmin ? `${APP_NAME} · Platform` : APP_NAME

  return (
    <div className="admin-root min-h-dvh bg-(--bg-app)">
      <div className="flex min-h-dvh">
        <aside className="admin-sidebar-shell sticky top-0 z-21 hidden h-dvh flex-col lg:flex">
          {/* admin-sidebar-brand */}
          <div className="flex h-14 items-center bg-(--bg-surface) text-lg font-semibold">
            {/* {brandLabel} */}
            <img src={logo} alt="Logo" className="h-20" />
          </div>
          <Sidebar menu={menu} />
        </aside>
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
          <Header onToggleSidebar={() => setMobileOpen(true)} />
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
