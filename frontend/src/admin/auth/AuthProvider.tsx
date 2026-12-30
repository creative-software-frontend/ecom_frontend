import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useQueryClient } from "@tanstack/react-query"
import { apiRequest, ApiError, registerOnUnauthorized } from "../api/client"

/* ================================================================
   Auth user shape — matches backend /api/auth/login response.
   id is now number (UUID→Int migration). role/permissions/shop
   come from backend so the UI can gate features without extra calls.
   ================================================================ */

export type AdminUser = {
  id: number
  email: string
  name: string
  role: string
  roleDisplayName: string
  permissions: Record<string, string[]>
  shopId: number | null
  shop: {
    id: number
    name: string
    slug: string
    status: string
    accountBalance?: number
    smsBalance?: number
    orderFee?: number
  } | null
  createdAt?: string
  updatedAt?: string
}

export type ShopRegistrationInput = {
  shopName: string
  name: string
  email: string
  mobile: string
  address?: string
  password: string
}

type RegistrationOtpRequest = {
  expiresInSeconds: number
  developmentCode?: string
}

export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: AdminUser }
  | { status: "unauthenticated" }

type AuthContextValue = {
  state: AuthState
  login: (email: string, password: string) => Promise<void>
  loginSuperAdmin: (email: string, password: string) => Promise<void>
  /** Enters the same authenticated session path as password login after OTP verification. */
  loginWithOtp: (user: AdminUser) => void
  requestRegistrationOtp: (
    email: string,
    mobile: string
  ) => Promise<RegistrationOtpRequest>
  verifyRegistrationOtp: (
    mobile: string,
    code: string
  ) => Promise<{ verificationToken?: string }>
  registerShop: (
    input: ShopRegistrationInput & { verificationToken?: string }
  ) => Promise<void>
  logout: () => Promise<void>
  updateUser: (user: AdminUser) => void
}

/* ================================================================
   Idle session policy — mirrors the backend's sliding 30-minute
   `admin_token` window. User activity is throttled so mousemove
   cannot thrash localStorage; when the tab is idle for 30 minutes
   the session is dropped locally and a notice is shown on the
   login page.
   ================================================================ */

const IDLE_TIMEOUT_MS = 30 * 60 * 1000
const LAST_ACTIVITY_KEY = "dzkom_admin_last_activity"
const SESSION_KEY_STORAGE = "dzkom_admin_session_key"
const IDLE_LOGOUT_NOTICE_KEY = "dzkom_admin_idle_logout"
const ACTIVITY_THROTTLE_MS = 10 * 1000
const IDLE_POLL_INTERVAL_MS = 15 * 1000
const HEARTBEAT_ACTIVE_WINDOW_MS = 5 * 60 * 1000
const HEARTBEAT_MIN_GAP_MS = 10 * 60 * 1000
const ACTIVITY_EVENTS: readonly string[] = [
  "mousemove",
  "keydown",
  "mousedown",
  "touchstart",
  "scroll",
]

function readStoredLastActivity(): number | null {
  try {
    const raw = localStorage.getItem(LAST_ACTIVITY_KEY)
    if (!raw) return null
    const value = Number(raw)
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

function writeStoredLastActivity(value: number): void {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(value))
  } catch {
    // Storage may be unavailable (private mode/quota) — memory still tracks it.
  }
}

function clearStoredLastActivity(): void {
  try {
    localStorage.removeItem(LAST_ACTIVITY_KEY)
  } catch {
    // Ignore storage errors; the in-memory session is cleared regardless.
  }
}

function markIdleLogoutNotice(): void {
  try {
    sessionStorage.setItem(IDLE_LOGOUT_NOTICE_KEY, "1")
  } catch {
    // The notice is best-effort — auto-logout still proceeds.
  }
}

function clearIdleLogoutNotice(): void {
  try {
    sessionStorage.removeItem(IDLE_LOGOUT_NOTICE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

function writeStoredSessionKey(key: string): void {
  try {
    localStorage.setItem(SESSION_KEY_STORAGE, key)
  } catch {
    // Storage may be unavailable — cross-tab sync is best-effort.
  }
}

function clearStoredSessionKey(): void {
  try {
    localStorage.removeItem(SESSION_KEY_STORAGE)
  } catch {
    // Ignore storage errors.
  }
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<AuthState>({ status: "loading" })

  const lastActivityRef = useRef<number>(Date.now())
  const lastServerContactRef = useRef<number>(Date.now())
  const lastActivityStampRef = useRef<number>(0)
  const authenticatedRef = useRef(false)
  const lastSessionKeyRef = useRef<string | null>(null)

  const clearQueryCache = useCallback(() => {
    // Cancel first so an in-flight Shop A response cannot repopulate the
    // freshly cleared cache after Shop B's session starts.
    void queryClient.cancelQueries()
    queryClient.clear()
  }, [queryClient])

  const endSession = useCallback(async () => {
    authenticatedRef.current = false
    lastSessionKeyRef.current = null
    clearStoredSessionKey()
    clearQueryCache()
    setState({ status: "unauthenticated" })
    try {
      await apiRequest<void>("/auth/logout", { method: "POST" })
    } catch {
      // Session is already cleared locally — swallow network failures.
    }
  }, [clearQueryCache])

  const startSession = useCallback(
    (user: AdminUser) => {
      const now = Date.now()
      const nextKey = `${user.id}:${user.shopId ?? "platform"}`
      if (lastSessionKeyRef.current !== nextKey) {
        clearQueryCache()
        lastSessionKeyRef.current = nextKey
      }
      writeStoredSessionKey(nextKey)
      authenticatedRef.current = true
      lastActivityRef.current = now
      lastServerContactRef.current = now
      lastActivityStampRef.current = now
      writeStoredLastActivity(now)
      clearIdleLogoutNotice()
      setState({ status: "authenticated", user })
    },
    [clearQueryCache]
  )

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const unregister = registerOnUnauthorized(() => {
      if (!active) return
      authenticatedRef.current = false
      lastSessionKeyRef.current = null
      clearStoredSessionKey()
      clearQueryCache()
      clearStoredLastActivity()
      setState({ status: "unauthenticated" })
    })

    void apiRequest<AdminUser>("/auth/me", { signal: controller.signal })
      .then((user) => {
        if (!active) return

        const storedLastActivity = readStoredLastActivity()
        if (
          storedLastActivity !== null &&
          Date.now() - storedLastActivity >= IDLE_TIMEOUT_MS
        ) {
          // The backend cookie may still be valid (another tab kept it alive),
          // but this browser session was idle too long — drop it immediately.
          markIdleLogoutNotice()
          clearStoredLastActivity()
          clearStoredSessionKey()
          authenticatedRef.current = false
          lastSessionKeyRef.current = null
          clearQueryCache()
          setState({ status: "unauthenticated" })
          void apiRequest<void>("/auth/logout", { method: "POST" }).catch(
            () => undefined
          )
          return
        }

        startSession(user)
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return
        if (!(error instanceof ApiError)) {
          console.error("Failed to load the admin session", error)
        }
        setState({ status: "unauthenticated" })
      })

    return () => {
      active = false
      controller.abort()
      unregister()
    }
  }, [startSession, clearQueryCache])

  useEffect(() => {
    if (state.status !== "authenticated") return

    const storedLastActivity = readStoredLastActivity()
    lastServerContactRef.current = Date.now()
    if (
      storedLastActivity !== null &&
      storedLastActivity > lastActivityRef.current
    ) {
      lastActivityRef.current = storedLastActivity
    }

    let active = true
    let idleTriggered = false
    let heartbeatInFlight = false

    const handleIdleTimeout = async () => {
      if (idleTriggered) return
      idleTriggered = true
      markIdleLogoutNotice()
      clearStoredLastActivity()
      await endSession()
    }

    const recordActivity = () => {
      if (idleTriggered) return
      const timestamp = Date.now()
      if (timestamp - lastActivityStampRef.current < ACTIVITY_THROTTLE_MS) {
        return
      }
      lastActivityStampRef.current = timestamp
      lastActivityRef.current = timestamp
      writeStoredLastActivity(timestamp)
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === SESSION_KEY_STORAGE) {
        if (
          event.newValue === null ||
          event.newValue === lastSessionKeyRef.current
        ) {
          return
        }
        // Another tab logged into a different account — re-check /auth/me so
        // this tab mirrors the new cookie session instead of showing stale user data.
        void apiRequest<AdminUser>("/auth/me")
          .then((user) => {
            if (active && authenticatedRef.current) startSession(user)
          })
          .catch(() => undefined)
        return
      }
      if (event.key !== LAST_ACTIVITY_KEY) return
      if (event.newValue === null) {
        // Another tab ended the session — mirror it here.
        void handleIdleTimeout()
        return
      }
      const parsed = Number(event.newValue)
      if (Number.isFinite(parsed) && parsed > lastActivityRef.current) {
        lastActivityRef.current = parsed
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible" || idleTriggered) return
      if (Date.now() - lastActivityRef.current >= IDLE_TIMEOUT_MS) {
        void handleIdleTimeout()
        return
      }
      // Waking a sleeping laptop/tab counts as activity.
      recordActivity()
    }

    const poll = () => {
      if (idleTriggered) return
      const now = Date.now()
      const stored = readStoredLastActivity()
      if (stored !== null && stored > lastActivityRef.current) {
        lastActivityRef.current = stored
      }

      if (now - lastActivityRef.current >= IDLE_TIMEOUT_MS) {
        void handleIdleTimeout()
        return
      }

      const activeRecently =
        now - lastActivityRef.current <= HEARTBEAT_ACTIVE_WINDOW_MS
      const sinceServerContact = now - lastServerContactRef.current
      if (
        activeRecently &&
        sinceServerContact >= HEARTBEAT_MIN_GAP_MS &&
        !heartbeatInFlight
      ) {
        // Keep the backend sliding cookie alive for users who only type/scroll.
        heartbeatInFlight = true
        lastServerContactRef.current = now
        void apiRequest<AdminUser>("/auth/me")
          .then((user) => {
            if (active && authenticatedRef.current) {
              setState({ status: "authenticated", user })
            }
          })
          .catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 401 && active) {
              // The backend cookie is gone — drop the local session too.
              authenticatedRef.current = false
              lastSessionKeyRef.current = null
              clearStoredSessionKey()
              clearQueryCache()
              clearStoredLastActivity()
              setState({ status: "unauthenticated" })
            }
            // Other failures are transient; the next request will re-check.
          })
          .finally(() => {
            heartbeatInFlight = false
          })
      }
    }

    const interval = window.setInterval(poll, IDLE_POLL_INTERVAL_MS)
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, recordActivity, { passive: true })
    }
    window.addEventListener("storage", handleStorage)
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      active = false
      window.clearInterval(interval)
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, recordActivity)
      }
      window.removeEventListener("storage", handleStorage)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [state.status, endSession, clearQueryCache, startSession])

  const login = useCallback(
    async (email: string, password: string) => {
      const user = await apiRequest<AdminUser>("/auth/login", {
        method: "POST",
        body: { email, password },
      })
      startSession(user)
    },
    [startSession]
  )

  const loginSuperAdmin = useCallback(
    async (email: string, password: string) => {
      const user = await apiRequest<AdminUser>("/auth/admin/login", {
        method: "POST",
        body: { email, password },
      })
      startSession(user)
    },
    [startSession]
  )

  const loginWithOtp = useCallback(
    (user: AdminUser) => {
      startSession(user)
    },
    [startSession]
  )

  const requestRegistrationOtp = useCallback(
    (email: string, mobile: string) =>
      apiRequest<RegistrationOtpRequest>("/auth/register/mobile/request-code", {
        method: "POST",
        body: { email, mobile },
      }),
    []
  )

  const verifyRegistrationOtp = useCallback(
    (mobile: string, code: string) =>
      apiRequest<{ verificationToken: string }>(
        "/auth/register/mobile/verify-code",
        {
          method: "POST",
          body: { mobile, code },
        }
      ),
    []
  )

  const registerShop = useCallback(
    async (input: ShopRegistrationInput & { verificationToken?: string }) => {
      const user = await apiRequest<AdminUser>("/auth/register", {
        method: "POST",
        body: input,
      })
      startSession(user)
    },
    [startSession]
  )

  const logout = useCallback(async () => {
    clearStoredLastActivity()
    clearIdleLogoutNotice()
    await endSession()
  }, [endSession])

  const updateUser = useCallback((user: AdminUser) => {
    authenticatedRef.current = true
    setState({ status: "authenticated", user })
  }, [])

  const value = useMemo(
    () => ({
      state,
      login,
      loginSuperAdmin,
      loginWithOtp,
      requestRegistrationOtp,
      verifyRegistrationOtp,
      registerShop,
      logout,
      updateUser,
    }),
    [
      state,
      login,
      loginSuperAdmin,
      loginWithOtp,
      requestRegistrationOtp,
      verifyRegistrationOtp,
      registerShop,
      logout,
      updateUser,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
