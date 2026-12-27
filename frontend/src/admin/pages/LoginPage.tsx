import { useEffect, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  type Location,
} from "react-router"
import { z } from "zod"
import { Layers, Loader2, AlertCircle, AlertTriangle } from "lucide-react"
import {
  fetchOtpPolicy,
  requestLoginOtp,
  verifyLoginOtp,
} from "../api/authApi"
import { ApiError } from "../api/client"
import { useAuth } from "../auth/AuthProvider"
import { InlineNotice } from "../components/common/InlineNotice"
import { PasswordShowHide } from "../components/PasswordShowHide"
import { APP_NAME } from "@/lib/appConfig"

const loginSchema = z.object({
  email: z.string().trim().email({ message: "Enter a valid email address." }),
  password: z.string().min(1, "Enter your password."),
})

type LoginFormValues = z.infer<typeof loginSchema>

type LoginNavigationState = {
  from?: Pick<Location, "pathname" | "search" | "hash">
}

type LoginMode = "password" | "otp"

const BD_MOBILE_PATTERN = /^01[3-9]\d{8}$/
const LOGIN_OTP_RESEND_SECONDS = 60

export function LoginPage() {
  const { state, login, loginWithOtp } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [passwordVisible, setPasswordVisible] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState("")
  const [isRateLimited, setIsRateLimited] = useState(false)
  const [showIdleNotice, setShowIdleNotice] = useState(false)
  const [loginOtpEnabled, setLoginOtpEnabled] = useState(false)
  const [loginMode, setLoginMode] = useState<LoginMode>("password")
  const [otpMobile, setOtpMobile] = useState("")
  const [otpCode, setOtpCode] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const [otpNotice, setOtpNotice] = useState("")
  const [otpResendSeconds, setOtpResendSeconds] = useState(0)
  const [otpSubmitting, setOtpSubmitting] = useState(false)
  const cooldownActive = otpResendSeconds > 0

  useEffect(() => {
    try {
      if (sessionStorage.getItem("dzkom_admin_idle_logout") === "1") {
        sessionStorage.removeItem("dzkom_admin_idle_logout")
        setShowIdleNotice(true)
      }
    } catch {
      // Storage may be unavailable — simply skip the notice.
    }
  }, [])

  // Policy failures silently keep the password-only experience.
  useEffect(() => {
    const controller = new AbortController()
    fetchOtpPolicy({ signal: controller.signal })
      .then((policy) => {
        if (controller.signal.aborted) return
        setLoginOtpEnabled(policy.loginOtpEnabled === true)
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!cooldownActive) return
    const timer = window.setInterval(() => {
      setOtpResendSeconds((seconds) => (seconds <= 1 ? 0 : seconds - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownActive])

  const {
    register,
    handleSubmit,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: import.meta.env.DEV
      ? {
          email: "test-admin@dzkom.com",
          password: "TestPassword123",
        }
      : { email: "", password: "" },
    mode: "onSubmit",
  })
  if (state.status === "authenticated") {
    if (state.user.role === "super_admin") {
      return <Navigate to="/admin/dashboard" replace />
    }
    return <Navigate to="/shop/dashboard" replace />
  }

  if (state.status === "loading") {
    return (
      <div
        className="admin-root flex min-h-screen items-center justify-center bg-(--bg-app) text-sm text-(--text-muted)"
        role="status"
      >
        Loading admin…
      </div>
    )
  }

  function navigateAfterLogin() {
    const from = (location.state as LoginNavigationState | null)?.from
    // Only honor `from` if it points into /shop/*. A stale /admin/*
    // path from a previous session would redirect into the super admin
    // area — and then bounce to /shop/dashboard on a second redirect.
    const safeFrom = from?.pathname?.startsWith("/shop/") ? from : null
    navigate(
      safeFrom
        ? {
            pathname: safeFrom.pathname,
            search: safeFrom.search,
            hash: safeFrom.hash,
          }
        : "/shop/dashboard",
      { replace: true }
    )
  }

  function reportAuthError(error: unknown, invalidMessage: string) {
    if (error instanceof ApiError) {
      if (error.status === 429) {
        setIsRateLimited(true)
        setErrorMessage(error.message)
      } else if (error.status === 401) {
        setErrorMessage(invalidMessage)
      } else if (error.status === 0) {
        setErrorMessage("Cannot reach the server. Check your connection.")
      } else {
        setErrorMessage(error.message || "Something went wrong.")
      }
    } else {
      setErrorMessage("Something went wrong. Please try again.")
    }
  }

  async function submitLogin(values: LoginFormValues) {
    setErrorMessage("")
    setIsRateLimited(false)
    clearErrors()

    try {
      await login(values.email, values.password)
      navigateAfterLogin()
    } catch (error: unknown) {
      reportAuthError(error, "Invalid email or password")
    }
  }

  function switchMode(mode: LoginMode) {
    setLoginMode(mode)
    setErrorMessage("")
    setIsRateLimited(false)
    setOtpNotice("")
  }

  function changeOtpMobile(value: string) {
    setOtpMobile(value)
    setOtpSent(false)
    setOtpCode("")
    setOtpNotice("")
    setOtpResendSeconds(0)
    setErrorMessage("")
    setIsRateLimited(false)
  }

  async function sendLoginCode() {
    setErrorMessage("")
    setIsRateLimited(false)
    setOtpNotice("")
    setOtpCode("")

    if (!BD_MOBILE_PATTERN.test(otpMobile.trim())) {
      setErrorMessage("Enter a valid BD mobile number.")
      return
    }

    setOtpSubmitting(true)
    try {
      const response = await requestLoginOtp({ mobile: otpMobile.trim() })
      setOtpSent(true)
      setOtpResendSeconds(LOGIN_OTP_RESEND_SECONDS)
      setOtpNotice(
        response.message ||
          "If an active shop account uses this mobile number, a login code has been sent."
      )
    } catch (error: unknown) {
      reportAuthError(error, "Invalid mobile number or verification code")
    } finally {
      setOtpSubmitting(false)
    }
  }

  async function verifyOtpLogin() {
    setErrorMessage("")
    setIsRateLimited(false)
    setOtpNotice("")

    if (!/^\d{6}$/.test(otpCode)) {
      setErrorMessage("Enter the 6-digit login code.")
      return
    }

    setOtpSubmitting(true)
    try {
      const user = await verifyLoginOtp({
        mobile: otpMobile.trim(),
        code: otpCode,
      })
      loginWithOtp(user)
      navigateAfterLogin()
    } catch (error: unknown) {
      reportAuthError(error, "Invalid mobile number or verification code")
    } finally {
      setOtpSubmitting(false)
    }
  }

  // Helper for input styling based on error state
  const inputErrorClass =
    errorMessage && !isRateLimited
      ? "border-red-400 focus:border-red-500 focus:ring-red-500/20"
      : "border-[var(--border-light)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/20"

  return (
    <div className="admin-root flex min-h-screen bg-(--bg-app)">
      {/* Left Panel - Dark Brand Section */}
      <div className="relative hidden w-1/2 max-w-2xl flex-col justify-between bg-(--text-primary) p-12 text-white lg:flex xl:p-16">
        {/* Top: Logo & Badge */}
        <div>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-md bg-primary">
              <Layers className="size-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">
                {APP_NAME}
              </h1>
              <p className="text-xs text-slate-400">Admin Console</p>
            </div>
          </div>

          <div className="mt-12">
            <span className="inline-flex items-center rounded border border-slate-700 bg-slate-800/50 px-3 py-1 text-xs font-medium text-slate-300">
              Internal Admin • BD Store Operations
            </span>
            <h2 className="mt-6 text-3xl leading-tight font-bold text-white xl:text-4xl">
              Manage orders and
              <br />
              products in one place.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              Authorized personnel access only. Single sign-on and
              administrative controls for central inventory, retail store
              dispatch, and customer order processing.
            </p>
          </div>
        </div>

        {/* Middle: Features List */}
        <div className="my-8 space-y-6">
          <div className="flex items-start gap-3">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
            <div>
              <p className="text-sm font-semibold text-white">Session Policy</p>
              <p className="text-xs text-slate-400">
                8h rolling timeout • Inactivity lock enabled
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
            <div>
              <p className="text-sm font-semibold text-white">
                Rate Limiting Protected
              </p>
              <p className="text-xs text-slate-400">
                Strict 5-attempt threshold with 15m cooldown
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
            <div>
              <p className="text-sm font-semibold text-white">
                Internal Domain Only
              </p>
              <p className="text-xs text-slate-400">
                Restricted to authorized @dzcom.com profiles
              </p>
            </div>
          </div>
        </div>

        {/* Bottom: Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 pt-6 text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span>v2.8.4</span>
          </div>
        </div>
      </div>

      {/* Right Panel - Login Form */}
      <div className="flex w-full flex-1 flex-col items-center justify-center p-6 lg:w-1/2">
        <div className="w-full max-w-105">
          {/* Mobile Header (Visible only on small screens) */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex size-10 items-center justify-center rounded-md bg-primary">
              <Layers className="size-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-(--text-primary)">
                {APP_NAME}
              </h1>
              <p className="text-xs text-(--text-muted)">Admin panel</p>
            </div>
          </div>

          {/* Form Card */}
          <div className="rounded-xl border border-(--border-light) bg-(--bg-surface) p-8 shadow-sm">
            <div className="mb-8">
              <h2 className="text-2xl font-bold tracking-tight text-(--text-primary)">
                Sign in
              </h2>
              <p className="mt-2 text-sm text-(--text-muted)">
                Use your admin account to manage orders and products.
              </p>
            </div>

            {/* Idle auto-logout notice */}
            {showIdleNotice && (
              <InlineNotice
                message="Your session expired after 30 minutes of inactivity. Please sign in again."
                variant="error"
                onDismiss={() => setShowIdleNotice(false)}
                dismissLabel="Dismiss idle session notice"
                className="mb-5 flex items-start justify-between gap-3 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) p-3 text-sm text-(--status-pending-text)"
                dismissClassName="shrink-0 text-(--status-pending-text) hover:opacity-70"
              />
            )}

            {/* Error Alert (Invalid Credentials) */}
            {errorMessage && !isRateLimited && (
              <div
                className="mb-5 flex items-start gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                role="alert"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                <p>{errorMessage}</p>
              </div>
            )}

            {/* Rate Limit Alert */}
            {isRateLimited && (
              <div
                className="mb-5 flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
                role="alert"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <p>{errorMessage}</p>
              </div>
            )}

            {loginOtpEnabled && (
              <div
                className="mb-6 flex rounded-md border border-(--border-light) bg-(--bg-surface-hover) p-1"
                role="tablist"
                aria-label="Sign-in method"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginMode === "password"}
                  onClick={() => switchMode("password")}
                  className={`flex-1 rounded-sm px-3 py-2 text-sm font-medium transition-colors focus:ring-2 focus:ring-(--primary) focus:outline-none ${
                    loginMode === "password"
                      ? "bg-(--bg-surface) text-(--text-primary) shadow-sm"
                      : "text-(--text-muted) hover:text-(--text-primary)"
                  }`}
                >
                  Email &amp; Password
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginMode === "otp"}
                  onClick={() => switchMode("otp")}
                  className={`flex-1 rounded-sm px-3 py-2 text-sm font-medium transition-colors focus:ring-2 focus:ring-(--primary) focus:outline-none ${
                    loginMode === "otp"
                      ? "bg-(--bg-surface) text-(--text-primary) shadow-sm"
                      : "text-(--text-muted) hover:text-(--text-primary)"
                  }`}
                >
                  Mobile OTP
                </button>
              </div>
            )}

            {loginMode === "password" ? (
            <form
              onSubmit={handleSubmit(submitLogin)}
              noValidate
              className="space-y-5"
            >
              {/* Email Field */}
              <div>
                <label
                  htmlFor="admin-email"
                  className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                >
                  Email
                </label>
                <input
                  {...register("email")}
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  placeholder="example@dzkom.com"
                  aria-invalid={Boolean(
                    errors.email || (errorMessage && !isRateLimited)
                  )}
                  disabled={isSubmitting || isRateLimited}
                  className={`block w-full rounded-md border bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) shadow-sm transition-all outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-70 ${inputErrorClass}`}
                />
                {errors.email?.message && (
                  <p className="mt-1.5 text-xs text-red-600" role="alert">
                    {errors.email.message}
                  </p>
                )}
              </div>

              {/* Password Field */}
              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    {...register("password")}
                    id="admin-password"
                    type={passwordVisible ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    aria-invalid={Boolean(
                      errors.password || (errorMessage && !isRateLimited)
                    )}
                    disabled={isSubmitting || isRateLimited}
                    className={`block w-full rounded-md border bg-(--bg-surface) px-3 py-2 pr-10 text-sm text-(--text-primary) shadow-sm transition-all outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-70 ${inputErrorClass}`}
                  />
                  <PasswordShowHide
                    setPasswordVisible={setPasswordVisible}
                    passwordVisible={passwordVisible}
                  />
                  {/* <button
                    type="button"
                    onClick={() => setPasswordVisible(!passwordVisible)}
                    disabled={isSubmitting || isRateLimited}
                    className="absolute inset-y-0 right-0 mr-3 flex items-center text-(--text-muted) hover:text-(--text-primary) disabled:opacity-50"
                    aria-label={
                      passwordVisible ? "Hide password" : "Show password"
                    }
                  >
                    {passwordVisible ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button> */}
                </div>
                {errors.password?.message && (
                  <p className="mt-1.5 text-xs text-red-600" role="alert">
                    {errors.password.message}
                  </p>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting || isRateLimited}
                className={`flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold text-white transition-all focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed ${
                  isRateLimited
                    ? "bg-slate-300"
                    : "bg-primary hover:bg-(--primary-hover)"
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign in"
                )}
              </button>
            </form>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  if (otpSent) void verifyOtpLogin()
                  else void sendLoginCode()
                }}
                noValidate
                className="space-y-5"
              >
                <div>
                  <label
                    htmlFor="login-otp-mobile"
                    className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                  >
                    Mobile number
                  </label>
                  <input
                    id="login-otp-mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    autoComplete="tel"
                    placeholder="01XXXXXXXXX"
                    value={otpMobile}
                    onChange={(event) => changeOtpMobile(event.target.value)}
                    disabled={otpSubmitting || isRateLimited || otpSent}
                    aria-invalid={Boolean(errorMessage && !isRateLimited)}
                    className={`block w-full rounded-md border bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) shadow-sm transition-all outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-70 ${inputErrorClass}`}
                  />
                  <p className="mt-1.5 text-xs text-(--text-muted)">
                    Use the mobile number registered to your shop account.
                  </p>
                </div>

                {otpSent && (
                  <div>
                    <label
                      htmlFor="login-otp-code"
                      className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                    >
                      Login code
                    </label>
                    <input
                      id="login-otp-code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      autoComplete="one-time-code"
                      placeholder="6-digit code"
                      value={otpCode}
                      onChange={(event) =>
                        setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      disabled={otpSubmitting || isRateLimited}
                      className={`block w-full rounded-md border bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) shadow-sm transition-all outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-70 ${inputErrorClass}`}
                    />
                  </div>
                )}

                {otpNotice && (
                  <InlineNotice
                    message={otpNotice}
                    variant="success"
                    onDismiss={() => setOtpNotice("")}
                    dismissLabel="Dismiss login code confirmation"
                    className="flex items-start justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg) p-3 text-sm text-(--status-delivered-text)"
                    dismissClassName="shrink-0 text-(--status-delivered-text) hover:opacity-70"
                  />
                )}

                <button
                  type="submit"
                  disabled={otpSubmitting || isRateLimited}
                  className={`flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold text-(--primary-foreground) transition-all focus:ring-2 focus:ring-(--primary) focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed ${
                    isRateLimited
                      ? "bg-(--border-hover)"
                      : "bg-primary hover:bg-(--primary-hover)"
                  }`}
                >
                  {otpSubmitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {otpSent ? "Verifying..." : "Sending code..."}
                    </>
                  ) : otpSent ? (
                    "Verify & Sign In"
                  ) : (
                    "Send Login Code"
                  )}
                </button>

                {otpSent && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <button
                      type="button"
                      onClick={() => void sendLoginCode()}
                      disabled={otpSubmitting || isRateLimited || cooldownActive}
                      className="font-medium text-(--primary) hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {cooldownActive
                        ? `Resend code in ${otpResendSeconds}s`
                        : "Resend code"}
                    </button>
                    <button
                      type="button"
                      onClick={() => changeOtpMobile("")}
                      disabled={otpSubmitting || isRateLimited}
                      className="text-(--text-muted) hover:underline"
                    >
                      Use a different number
                    </button>
                  </div>
                )}
              </form>
            )}
            <p className="mt-5 text-center text-sm text-(--text-muted)">
              New to {APP_NAME}?{" "}
              <Link
                to="/shop/register"
                className="font-semibold text-(--primary) hover:underline"
              >
                Register your shop
              </Link>
            </p>
          </div>

          {/* Footer Text */}
          <p className="mt-8 text-center text-xs text-(--text-muted)">
            © {APP_NAME}. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  )
}

export default LoginPage
