import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  Bell,
  ChevronDown,
  ExternalLink,
  History,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Wallet,
  X,
} from "lucide-react"
import { Link, useNavigate } from "react-router"
import { useAuth } from "../../auth/AuthProvider"
import {
  shopNewsApi,
  shopNewsQueryKeys,
  superNewsApi,
  superNewsQueryKeys,
  type NewsItemDto,
} from "../../api/newsApi"
import { getInitials } from "../../lib/initials"
import { relativeTime } from "../../lib/formatTime"
import { formatTaka } from "../../lib/orderStatus"
import { useShopBalanceQuery } from "../../hooks/useRechargeQuery"
import { Sidebar } from "./Sidebar"
import type { MenuItem } from "../menu"

export function Header({
  onToggleSidebar,
  sidebarCollapsed = false,
  onToggleCollapse,
}: {
  onToggleSidebar: () => void
  sidebarCollapsed?: boolean
  onToggleCollapse?: () => void
}) {
  const [userOpen, setUserOpen] = useState(false)
  const [walletOpen, setWalletOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)

  const walletRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)
  const userRef = useRef<HTMLDivElement>(null)

  const { state, logout } = useAuth()
  const navigate = useNavigate()

  const isAuthenticated = state.status === "authenticated"
  const currentUser = isAuthenticated ? state.user : null
  const isSuperAdmin = currentUser?.role === "super_admin"
  const isShopAdmin = currentUser?.role === "shop_admin"
  const profilePath = isSuperAdmin ? "/admin/profile" : "/shop/profile"
  const newsPath = isSuperAdmin ? "/admin/news" : "/shop/news"

  const balanceQuery = useShopBalanceQuery(isShopAdmin)
  const accountBalance =
    balanceQuery.data?.accountBalance ?? currentUser?.shop?.accountBalance ?? 0

  const newsQuery = useQuery<NewsItemDto[]>({
    queryKey: isSuperAdmin
      ? superNewsQueryKeys.list({ status: "all" })
      : shopNewsQueryKeys.list({}),
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
    queryFn: async ({ signal }) => {
      if (isSuperAdmin) {
        const res = await superNewsApi.list({ status: "all" }, signal)
        return res.items.slice(0, 4)
      }
      const res = await shopNewsApi.list({}, signal)
      return res.items.slice(0, 4)
    },
  })

  const announcements = newsQuery.data ?? []

  useEffect(() => {
    if (!walletOpen && !notifOpen && !userOpen) return

    function handlePointerDown(event: PointerEvent) {
      if (!(event.target instanceof Node)) return
      if (walletOpen && !walletRef.current?.contains(event.target)) {
        setWalletOpen(false)
      }
      if (notifOpen && !notifRef.current?.contains(event.target)) {
        setNotifOpen(false)
      }
      if (userOpen && !userRef.current?.contains(event.target)) {
        setUserOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setWalletOpen(false)
        setNotifOpen(false)
        setUserOpen(false)
      }
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [walletOpen, notifOpen, userOpen])

  async function handleLogout() {
    setUserOpen(false)
    try {
      await logout()
    } catch (error: unknown) {
      console.error("Logout failed", error)
    } finally {
      navigate(isSuperAdmin ? "/admin/login" : "/login", { replace: true })
    }
  }

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-(--border-light) bg-(--bg-surface) px-4 print:hidden">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="inline-flex items-center justify-center rounded-md p-2 text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary) lg:hidden"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            aria-pressed={sidebarCollapsed}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden size-9 items-center justify-center rounded-md text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary) lg:inline-flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="size-4.5" />
            ) : (
              <PanelLeftClose className="size-4.5" />
            )}
          </button>
        )}
        {currentUser?.shop?.name && (
          <span className="hidden items-center rounded-md border border-(--border-light) bg-(--bg-app) px-2.5 py-2 text-xs font-medium text-(--text-primary) sm:inline-flex">
            {currentUser.shop.name}
          </span>
        )}
        {!isSuperAdmin && currentUser?.shop?.slug && (
          <Link
            to={`/s/${encodeURIComponent(currentUser.shop.slug)}`}
            target="_blank"
            rel="noopener noreferrer"
            title={`Open public storefront (/s/${currentUser.shop.slug})`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) hover:text-primary"
          >
            <ExternalLink className="size-3.5 text-primary" />
            <span className="hidden sm:inline">View Store</span>
          </Link>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        {/* Shop Admin Wallet — balance hidden by default, revealed on click */}
        {isShopAdmin && (
          <div ref={walletRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setWalletOpen((open) => !open)
                setNotifOpen(false)
                setUserOpen(false)
              }}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-left transition-colors hover:bg-(--bg-surface-hover) focus-visible:ring-2 focus-visible:ring-(--primary)/30 focus-visible:outline-none sm:px-3"
              aria-label="Wallet options"
              aria-haspopup="menu"
              aria-expanded={walletOpen}
            >
              <Wallet className="size-4 shrink-0 text-primary" />
              <p className="mt-0.5 text-sm font-bold text-(--text-primary) tabular-nums">
                {formatTaka(accountBalance)}
              </p>
              <ChevronDown
                className={`size-3.5 shrink-0 text-(--text-muted) transition-transform ${walletOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            {walletOpen ? (
              <div
                className="absolute top-full right-0 z-30 mt-2 w-52 rounded-md border border-(--border-light) bg-(--bg-surface) p-2 shadow-lg"
                role="menu"
                aria-label="Wallet options"
              >
                <div className="mb-1.5 rounded-md bg-(--bg-app) px-2.5 py-2">
                  <p className="text-xs font-medium text-(--text-muted)">
                    Available Balance
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-(--text-primary) tabular-nums">
                    {formatTaka(accountBalance)}
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--primary-soft) hover:text-primary"
                  onClick={() => {
                    setWalletOpen(false)
                    navigate("/shop/recharge")
                  }}
                >
                  <Plus className="size-3.5 text-primary" />
                  Add Balance
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                  onClick={() => {
                    setWalletOpen(false)
                    navigate("/shop/recharge/history")
                  }}
                >
                  <History className="size-3.5" />
                  Recharge History
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* Notifications Popover -> News */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((open) => !open)
              setWalletOpen(false)
              setUserOpen(false)
            }}
            className="relative inline-flex size-9 items-center justify-center rounded-md text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
            aria-label="Notifications"
            aria-haspopup="menu"
            aria-expanded={notifOpen}
          >
            <Bell className="size-4.5" />
            {announcements.length > 0 && (
              <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" />
            )}
          </button>

          {notifOpen ? (
            <div
              className="absolute top-full right-0 z-30 mt-2 w-80 overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) shadow-lg"
              role="menu"
              aria-label="Announcements"
            >
              <div className="flex items-center justify-between border-b border-(--border-light) px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-(--text-primary)">
                  <Megaphone className="size-3.5 text-primary" />
                  Announcements
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false)
                    navigate(newsPath)
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="max-h-72 divide-y divide-(--border-light) overflow-y-auto">
                {newsQuery.isPending ? (
                  <p className="px-3 py-6 text-center text-xs text-(--text-muted)">
                    Loading announcements…
                  </p>
                ) : announcements.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-(--text-muted)">
                    No announcements yet.
                  </p>
                ) : (
                  announcements.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setNotifOpen(false)
                        navigate(newsPath)
                      }}
                      className="flex w-full flex-col gap-1 px-3 py-2.5 text-left transition-colors hover:bg-(--bg-surface-hover)"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold tracking-wide text-(--text-muted) uppercase">
                          {item.category}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-(--text-muted)">
                          {item.isPinned && (
                            <Pin className="size-2.5 text-primary" />
                          )}
                          {relativeTime(item.publishedAt)}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs font-medium text-(--text-primary)">
                        {item.title}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* User Menu */}
        <div ref={userRef} className="relative">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-(--bg-surface-hover)"
            onClick={() => {
              setUserOpen((v) => !v)
              setWalletOpen(false)
              setNotifOpen(false)
            }}
            aria-expanded={userOpen}
            aria-haspopup="menu"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--primary-soft) text-xs font-bold text-primary">
              {getInitials(currentUser?.name || currentUser?.email || "User")}
            </span>
            <div className="hidden text-left sm:block">
              <div className="text-xs font-semibold text-(--text-primary)">
                {currentUser?.name || currentUser?.email || ""}
              </div>
              {currentUser?.roleDisplayName && (
                <div className="text-xs text-(--text-muted)">
                  {currentUser.roleDisplayName}
                </div>
              )}
            </div>
          </button>
          {userOpen ? (
            <div
              className="absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) py-1 shadow-lg"
              role="menu"
            >
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                role="menuitem"
                onClick={() => {
                  setUserOpen(false)
                  navigate(profilePath)
                }}
              >
                Profile
              </button>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                role="menuitem"
                onClick={() => void handleLogout()}
              >
                Logout
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  )
}

export function MobileSidebar({
  open,
  onClose,
  menu,
  brandLabel,
}: {
  open: boolean
  onClose: () => void
  menu: MenuItem[]
  brandLabel: string
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-30 lg:hidden print:hidden">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="admin-sidebar-shell absolute top-0 left-0 flex h-full w-60 flex-col">
        <div className="admin-sidebar-brand flex h-14 items-center justify-between bg-(--bg-surface) px-4">
          <div className="text-lg font-semibold">{brandLabel}</div>
          <button type="button" onClick={onClose} aria-label="Close sidebar">
            <X className="h-5 w-5" />
          </button>
        </div>
        <Sidebar menu={menu} />
      </div>
    </div>
  )
}
