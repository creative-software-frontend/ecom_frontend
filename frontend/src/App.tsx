import { BrowserRouter, Navigate, Route, Routes } from "react-router"
import { Suspense, lazy } from "react"
import RequireShopPermission, {
  ShopAccessDenied,
} from "./admin/auth/RequireShopPermission"
import { useAuth } from "./admin/auth/AuthProvider"
import {
  ANY_SETTINGS_TAB,
  SETTINGS_TAB_ACCESS,
  canAny,
  type PermissionCheck,
} from "./admin/lib/permissions"
import ContactPage from "./pages/ContactPage"
import HomePage from "./pages/HomePage"
import Ultrahot from "./pages/Products/ultrahot/Ultrahot"
import JingsengPlus from "./pages/Products/jingseng-plus/Jingseng-plus"
import LingLong from "./pages/Products/ling-long/Ling-long"
import NotFound from "./pages/NotFound"

// Public multi-tenant storefront
const ShopStorefrontPage = lazy(
  () => import("./pages/storefront/ShopStorefrontPage")
)
const ShopProductPage = lazy(() => import("./pages/storefront/ShopProductPage"))
const ShopCmsPage = lazy(() => import("./pages/storefront/ShopCmsPage"))
const ShopLandingPage = lazy(() => import("./pages/storefront/ShopLandingPage"))

// Admin shell (shared by super admin + shop)
const AdminRoot = lazy(() => import("./admin/auth/AdminRoot"))
const RequireSuperAdmin = lazy(() => import("./admin/auth/RequireSuperAdmin"))
const RequireShopUser = lazy(() => import("./admin/auth/RequireShopUser"))
const AdminLayout = lazy(() => import("./admin/layout/AdminLayout"))

// Login pages
const SuperAdminLoginPage = lazy(
  () => import("./admin/pages/SuperAdminLoginPage")
)
const LoginPage = lazy(() => import("./admin/pages/LoginPage"))
const ShopRegistrationPage = lazy(
  () => import("./admin/pages/ShopRegistrationPage")
)

const SuperAdminDashboardPage = lazy(
  () => import("./admin/pages/super-admin/DashboardPage")
)
const SuperAdminUsersPage = lazy(
  () => import("./admin/pages/super-admin/UsersPage")
)
const SuperAdminRolesPage = lazy(
  () => import("./admin/pages/super-admin/RolesPage")
)
const SuperAdminShopsPage = lazy(
  () => import("./admin/pages/super-admin/ShopsPage")
)
const SuperAdminAllShopsPage = lazy(
  () => import("./admin/pages/super-admin/AllShopsPage")
)
const SuperAdminAuditPage = lazy(
  () => import("./admin/pages/super-admin/AuditPage")
)
const SuperAdminNewsPage = lazy(
  () => import("./admin/pages/super-admin/NewsPage")
)
const SuperAdminDemoRequestsPage = lazy(
  () => import("./admin/pages/super-admin/DemoRequestsPage")
)
const SuperAdminSupportPage = lazy(
  () => import("./admin/pages/super-admin/SupportPage")
)
const SuperAdminProductsPage = lazy(
  () => import("./admin/pages/super-admin/ProductsPage")
)
const SuperAdminPlatformSettingsPage = lazy(
  () => import("./admin/pages/super-admin/PlatformSettingsPage")
)
const SuperAdminInvoicePrintPage = lazy(
  () => import("./admin/pages/super-admin/InvoicePrintPage")
)
const SuperAdminOrdersPage = lazy(
  () => import("./admin/pages/super-admin/OrdersPage")
)
const SuperAdminOrderCreatePage = lazy(
  () => import("./admin/pages/super-admin/OrderCreatePage")
)
const SuperAdminOrderDetailPage = lazy(
  () => import("./admin/pages/super-admin/OrderDetailPage")
)

const SuperAdminProductCreatePage = lazy(
  () => import("./admin/pages/super-admin/ProductCreatePage")
)
const SuperAdminProductEditPage = lazy(
  () => import("./admin/pages/super-admin/ProductEditPage")
)
const SuperAdminRechargesPage = lazy(
  () => import("./admin/pages/super-admin/RechargesPage")
)
const SuperAdminOwnershipPage = lazy(
  () => import("./admin/pages/super-admin/OwnershipPage")
)
const SuperAdminBrandsPage = lazy(
  () => import("./admin/pages/super-admin/BrandsPage")
)
const SuperAdminCategoriesPage = lazy(
  () => import("./admin/pages/super-admin/CategoriesPage")
)
const SuperAdminSectionsPage = lazy(
  () => import("./admin/pages/super-admin/SectionsPage")
)

// Shop pages (existing)
const DashboardPage = lazy(() => import("./admin/pages/DashboardPage"))
const ProductsPage = lazy(() => import("./admin/pages/ProductsPage"))
const UsersPage = lazy(() => import("./admin/pages/shop-admin/ShopUsersPage"))
const ProductCreatePage = lazy(() => import("./admin/pages/ProductCreatePage"))
const ProductEditPage = lazy(() => import("./admin/pages/ProductEditPage"))
const OrdersPage = lazy(() => import("./admin/pages/OrdersPage"))
const OrderCreatePage = lazy(() => import("./admin/pages/OrderCreatePage"))
const OrderDetailPage = lazy(() => import("./admin/pages/OrderDetailPage"))
const InvoicePrintPage = lazy(() => import("./admin/pages/InvoicePrintPage"))
const SettingsPage = lazy(() => import("./admin/pages/SettingsPage"))
const ProfilePage = lazy(() => import("./admin/pages/ProfilePage"))
const RechargePage = lazy(() => import("./admin/pages/RechargePage"))
const RechargeHistoryPage = lazy(
  () => import("./admin/pages/RechargeHistoryPage")
)
const SmsGatewayPage = lazy(() => import("./admin/pages/SmsGatewayPage"))
const BrandsPage = lazy(() => import("./admin/pages/shop-admin/BrandsPage"))
const CategoriesPage = lazy(
  () => import("./admin/pages/shop-admin/CategoriesPage")
)
const SectionsPage = lazy(() => import("./admin/pages/shop-admin/SectionsPage"))
const VariantsPage = lazy(() => import("./admin/pages/shop-admin/VariantsPage"))
const CustomersPage = lazy(
  () => import("./admin/pages/shop-admin/CustomersPage")
)
const ReportsPage = lazy(() => import("./admin/pages/shop-admin/ReportsPage"))
const ExpensesPage = lazy(() => import("./admin/pages/shop-admin/ExpensesPage"))
const SupportPage = lazy(() => import("./admin/pages/SupportPage"))
const NewsPage = lazy(() => import("./admin/pages/NewsPage"))
const LandingPagesPage = lazy(
  () => import("./admin/pages/shop-admin/LandingPagesPage")
)
const LandingPageCreatePage = lazy(
  () => import("./admin/pages/shop-admin/LandingPageCreatePage")
)
const LandingPageEditPage = lazy(
  () => import("./admin/pages/shop-admin/LandingPageEditPage")
)
const PluginPage = lazy(() => import("./admin/pages/shop-admin/PluginPage"))
const AutomationInboxPage = lazy(
  () => import("./admin/pages/shop-admin/automation/AutomationInboxPage")
)
const AiStudioPage = lazy(
  () => import("./admin/pages/shop-admin/automation/AiStudioPage")
)
const MetaAdsPage = lazy(
  () => import("./admin/pages/shop-admin/automation/MetaAdsPage")
)

const PRODUCTS_READ: readonly PermissionCheck[] = [["products", "read"]]
const PRODUCTS_CREATE: readonly PermissionCheck[] = [["products", "create"]]
const PRODUCTS_UPDATE: readonly PermissionCheck[] = [["products", "update"]]
const ORDERS_READ: readonly PermissionCheck[] = [["orders", "read"]]
const ORDERS_CREATE: readonly PermissionCheck[] = [["orders", "create"]]
const EXPENSES_READ: readonly PermissionCheck[] = [["expenses", "read"]]
const SETTINGS_READ: readonly PermissionCheck[] = [["settings", "read"]]
const PAGES_READ: readonly PermissionCheck[] = [["pages", "read"]]
const PAGES_CREATE: readonly PermissionCheck[] = [["pages", "create"]]
const PAGES_UPDATE: readonly PermissionCheck[] = [["pages", "update"]]
const MARKETING_READ: readonly PermissionCheck[] = [["marketing", "read"]]

function SettingsIndex() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const firstAllowed = SETTINGS_TAB_ACCESS.find((tab) =>
    canAny(user, tab.checks)
  )
  if (!firstAllowed) return <ShopAccessDenied />
  return <Navigate to={`/shop/settings/${firstAllowed.id}`} replace />
}

function AdminLoading() {
  return (
    <div
      className="admin-root flex min-h-screen items-center justify-center bg-(--bg-app) text-sm text-(--text-muted)"
      role="status"
      aria-live="polite"
    >
      Loading admin…
    </div>
  )
}

function StorefrontLoadingFallback() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground"
      role="status"
      aria-live="polite"
    >
      Loading store…
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public site */}
        <Route path="/" element={<HomePage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="p/ultrahot" element={<Ultrahot />} />
        <Route path="p/jingseng-plus" element={<JingsengPlus />} />
        <Route path="p/ling-long" element={<LingLong />} />

        <Route
          path="/s/:shopSlug"
          element={
            <Suspense fallback={<StorefrontLoadingFallback />}>
              <ShopStorefrontPage />
            </Suspense>
          }
        />
        <Route
          path="/s/:shopSlug/p/:productSlug"
          element={
            <Suspense fallback={<StorefrontLoadingFallback />}>
              <ShopProductPage />
            </Suspense>
          }
        />
        <Route
          path="/s/:shopSlug/pages/:pageSlug"
          element={
            <Suspense fallback={<StorefrontLoadingFallback />}>
              <ShopCmsPage />
            </Suspense>
          }
        />
        <Route
          path="/s/:shopSlug/landing"
          element={
            <Suspense fallback={<StorefrontLoadingFallback />}>
              <ShopLandingPage />
            </Suspense>
          }
        />
        <Route
          path="/s/:shopSlug/landing/:landingId"
          element={
            <Suspense fallback={<StorefrontLoadingFallback />}>
              <ShopLandingPage />
            </Suspense>
          }
        />

        {/* Admin group — all admin-ish routes share AuthProvider */}
        <Route
          element={
            <Suspense fallback={<AdminLoading />}>
              <AdminRoot />
            </Suspense>
          }
        >
          {/* Super admin login (public within group) */}
          <Route
            path="/admin/login"
            element={
              // <Suspense fallback={<AdminLoading />}>
              <SuperAdminLoginPage />
              // </Suspense>
            }
          />

          {/* Super admin panel (protected) */}
          <Route path="/admin" element={<RequireSuperAdmin />}>
            <Route element={<AdminLayout />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<SuperAdminDashboardPage />} />
              <Route path="users" element={<SuperAdminUsersPage />} />
              <Route path="roles" element={<SuperAdminRolesPage />} />
              <Route path="shops" element={<SuperAdminShopsPage />} />
              <Route path="shops/all" element={<SuperAdminAllShopsPage />} />
              <Route path="brands" element={<SuperAdminBrandsPage />} />
              <Route path="categories" element={<SuperAdminCategoriesPage />} />
              <Route path="sections" element={<SuperAdminSectionsPage />} />
              <Route path="orders" element={<SuperAdminOrdersPage />} />
              <Route
                path="orders/new"
                element={<SuperAdminOrderCreatePage />}
              />
              <Route
                path="orders/invoice"
                element={<SuperAdminInvoicePrintPage />}
              />
              <Route
                path="orders/:id"
                element={<SuperAdminOrderDetailPage />}
              />
              <Route path="products" element={<SuperAdminProductsPage />} />
              <Route
                path="products/new"
                element={<SuperAdminProductCreatePage />}
              />
              <Route
                path="products/:id/edit"
                element={<SuperAdminProductEditPage />}
              />
              <Route path="audit" element={<SuperAdminAuditPage />} />
              <Route path="recharges" element={<SuperAdminRechargesPage />} />
              <Route path="ownership" element={<SuperAdminOwnershipPage />} />
              <Route path="news" element={<SuperAdminNewsPage />} />
              <Route
                path="demo-requests"
                element={<SuperAdminDemoRequestsPage />}
              />
              <Route path="support" element={<SuperAdminSupportPage />} />
              <Route
                path="settings"
                element={<SuperAdminPlatformSettingsPage />}
              />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
          </Route>

          {/* Shop login (public within group) */}
          <Route
            path="/login"
            element={
              // <Suspense fallback={<AdminLoading />}>
              <LoginPage />
              // </Suspense>
            }
          />
          <Route path="/shop/register" element={<ShopRegistrationPage />} />

          {/* Shop panel (protected) */}
          <Route path="/shop" element={<RequireShopUser />}>
            <Route element={<AdminLayout />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route
                path="plugin"
                element={
                  <RequireShopPermission anyOf={SETTINGS_READ}>
                    <PluginPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="automation/inbox"
                element={
                  <RequireShopPermission anyOf={MARKETING_READ}>
                    <AutomationInboxPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="automation/ai-studio"
                element={
                  <RequireShopPermission anyOf={MARKETING_READ}>
                    <AiStudioPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="automation/meta-ads"
                element={
                  <RequireShopPermission anyOf={MARKETING_READ}>
                    <MetaAdsPage />
                  </RequireShopPermission>
                }
              />
              <Route path="recharge" element={<RechargePage />} />
              <Route
                path="recharge/history"
                element={<RechargeHistoryPage />}
              />
              <Route
                path="settings"
                element={
                  <RequireShopPermission anyOf={ANY_SETTINGS_TAB}>
                    <SettingsIndex />
                  </RequireShopPermission>
                }
              />
              <Route
                path="settings/sms/gateway"
                element={
                  <RequireShopPermission anyOf={SETTINGS_READ}>
                    <SmsGatewayPage />
                  </RequireShopPermission>
                }
              />

              <Route
                path="settings/:tab"
                element={
                  <RequireShopPermission anyOf={ANY_SETTINGS_TAB}>
                    <SettingsPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="brands"
                element={
                  <RequireShopPermission anyOf={PRODUCTS_READ}>
                    <BrandsPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="categories"
                element={
                  <RequireShopPermission anyOf={PRODUCTS_READ}>
                    <CategoriesPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="sections"
                element={
                  <RequireShopPermission anyOf={PRODUCTS_READ}>
                    <SectionsPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="variants"
                element={
                  <RequireShopPermission anyOf={PRODUCTS_READ}>
                    <VariantsPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="products"
                element={
                  <RequireShopPermission anyOf={PRODUCTS_READ}>
                    <ProductsPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="products/new"
                element={
                  <RequireShopPermission anyOf={PRODUCTS_CREATE}>
                    <ProductCreatePage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="products/:id/edit"
                element={
                  <RequireShopPermission anyOf={PRODUCTS_UPDATE}>
                    <ProductEditPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="landing-pages"
                element={
                  <RequireShopPermission anyOf={PAGES_READ}>
                    <LandingPagesPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="landing-pages/new"
                element={
                  <RequireShopPermission anyOf={PAGES_CREATE}>
                    <LandingPageCreatePage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="landing-pages/:id/edit"
                element={
                  <RequireShopPermission anyOf={PAGES_UPDATE}>
                    <LandingPageEditPage />
                  </RequireShopPermission>
                }
              />

              <Route
                path="orders"
                element={
                  <RequireShopPermission anyOf={ORDERS_READ}>
                    <OrdersPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="customers"
                element={
                  <RequireShopPermission anyOf={ORDERS_READ}>
                    <CustomersPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="expenses"
                element={
                  <RequireShopPermission anyOf={EXPENSES_READ}>
                    <ExpensesPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="reports"
                element={
                  <RequireShopPermission anyOf={ORDERS_READ}>
                    <ReportsPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="orders/new"
                element={
                  <RequireShopPermission anyOf={ORDERS_CREATE}>
                    <OrderCreatePage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="orders/invoice"
                element={
                  <RequireShopPermission anyOf={ORDERS_READ}>
                    <InvoicePrintPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="orders/:id"
                element={
                  <RequireShopPermission anyOf={ORDERS_READ}>
                    <OrderDetailPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="users"
                element={
                  <RequireShopPermission shopAdminOnly>
                    <UsersPage />
                  </RequireShopPermission>
                }
              />
              <Route
                path="ownership"
                element={
                  <RequireShopPermission shopAdminOnly>
                    <Navigate to="/shop/settings/ownership" replace />
                  </RequireShopPermission>
                }
              />
              <Route path="news" element={<NewsPage />} />
              <Route path="support" element={<SupportPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
