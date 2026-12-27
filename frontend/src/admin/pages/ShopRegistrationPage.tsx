import { useEffect, useRef, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { Link, Navigate } from "react-router"
import { z } from "zod"
import { AlertCircle, Loader2, Store } from "lucide-react"
import { ApiError } from "../api/client"
import {
  fetchOtpPolicy,
  requestRegistrationOtp,
  verifyRegistrationOtp,
  type OtpPolicy,
} from "../api/authApi"
import { useAuth } from "../auth/AuthProvider"
import { PasswordShowHide } from "../components/PasswordShowHide"
import { StatusBadge } from "../components/common/StatusBadge"
import { InlineNotice } from "../components/common/InlineNotice"
import { APP_NAME } from "@/lib/appConfig"
import { getErrorMessage } from "../lib/errors"

const registrationBaseSchema = z.object({
  shopName: z.string().trim().min(1, "Shop name is required").max(150),
  name: z.string().trim().min(1, "Your name is required").max(120),
  email: z.string().trim().email("Enter a valid email address"),
  mobile: z
    .string()
    .trim()
    .min(1, "Mobile number is required")
    .refine((value) => /^01[3-9]\d{8}$/.test(value), {
      message: "Enter a valid BD mobile number",
    }),
  address: z
    .string()
    .trim()
    .max(500, "Address must be 500 characters or fewer"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string().min(1, "Confirm your password"),
})

const registrationOtpRequestSchema = registrationBaseSchema.pick({
  email: true,
  mobile: true,
})

const registrationSchema = registrationBaseSchema.refine(
  (values) => values.password === values.confirmPassword,
  {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  }
)

type RegistrationFormValues = z.input<typeof registrationSchema>

const REGISTRATION_ATTEMPT_LIMIT = 3
const REGISTRATION_WINDOW_MINUTES = 5
const REGISTRATION_RATE_LIMIT_STORAGE_KEY = "shop-registration-rate-limit-until"

function getStoredRateLimitSeconds(): number {
  try {
    const storedExpiry = window.localStorage.getItem(
      REGISTRATION_RATE_LIMIT_STORAGE_KEY
    )
    if (!storedExpiry) return 0

    const expiresAt = Number(storedExpiry)
    if (!Number.isFinite(expiresAt)) {
      window.localStorage.removeItem(REGISTRATION_RATE_LIMIT_STORAGE_KEY)
      return 0
    }

    const secondsLeft = Math.ceil((expiresAt - Date.now()) / 1000)
    if (secondsLeft <= 0) {
      window.localStorage.removeItem(REGISTRATION_RATE_LIMIT_STORAGE_KEY)
      return 0
    }
    return secondsLeft
  } catch (error) {
    console.error("Unable to restore the registration rate-limit timer", error)
    return 0
  }
}

function persistRateLimit(seconds: number) {
  try {
    window.localStorage.setItem(
      REGISTRATION_RATE_LIMIT_STORAGE_KEY,
      String(Date.now() + seconds * 1000)
    )
  } catch (error) {
    console.error("Unable to save the registration rate-limit timer", error)
  }
}

function clearPersistedRateLimit() {
  try {
    window.localStorage.removeItem(REGISTRATION_RATE_LIMIT_STORAGE_KEY)
  } catch (error) {
    console.error("Unable to clear the registration rate-limit timer", error)
  }
}

export default function ShopRegistrationPage() {
  const { state, registerShop } = useAuth()
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(getStoredRateLimitSeconds)
  const [otpPolicy, setOtpPolicy] = useState<OtpPolicy>({
    registerOtpEnabled: false,
    loginOtpEnabled: false,
  })
  const [otpPolicyError, setOtpPolicyError] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState("")
  const [otpRequested, setOtpRequested] = useState(false)
  const [otpSending, setOtpSending] = useState(false)
  const [otpVerifying, setOtpVerifying] = useState(false)
  const [otpVerifiedMobile, setOtpVerifiedMobile] = useState<string | null>(
    null
  )
  const [verificationToken, setVerificationToken] = useState<string | null>(
    null
  )
  const [otpNotice, setOtpNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
  const [otpResendSeconds, setOtpResendSeconds] = useState(0)
  const lastVerifiedMobileRef = useRef<string | null>(null)
  const lastOtpMobileRef = useRef<string | null>(null)

  useEffect(() => {
    if (secondsLeft <= 0) {
      clearPersistedRateLimit()
      return
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [secondsLeft])

  useEffect(() => {
    let active = true
    void fetchOtpPolicy()
      .then((policy) => {
        if (!active) return
        setOtpPolicy(policy)
      })
      .catch((error: unknown) => {
        if (!active) return
        setOtpPolicyError(
          getErrorMessage(error, "Unable to load verification settings.")
        )
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (otpResendSeconds <= 0) return
    const timer = window.setInterval(() => {
      setOtpResendSeconds((current) => Math.max(0, current - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [otpResendSeconds])

  const isRateLimited = secondsLeft > 0
  const retryCountdown = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    watch,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      shopName: "",
      name: "",
      email: "",
      mobile: "",
      address: "",
      password: "",
      confirmPassword: "",
    },
  })

  const mobileValue = watch("mobile")
  const emailValue = watch("email")

  useEffect(() => {
    if (!otpPolicy.registerOtpEnabled) return
    const normalizedMobile = mobileValue.trim()
    const trackedMobile =
      lastVerifiedMobileRef.current ?? lastOtpMobileRef.current
    if (trackedMobile && normalizedMobile !== trackedMobile) {
      lastVerifiedMobileRef.current = null
      lastOtpMobileRef.current = null
      setOtpVerifiedMobile(null)
      setVerificationToken(null)
      setOtpRequested(false)
      setOtpCode("")
      setOtpNotice(null)
      setOtpResendSeconds(0)
    }
  }, [mobileValue, otpPolicy.registerOtpEnabled])

  if (state.status === "authenticated") {
    return (
      <Navigate
        to={
          state.user.role === "super_admin"
            ? "/admin/dashboard"
            : "/shop/dashboard"
        }
        replace
      />
    )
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

  async function handleSendOtp() {
    const email = getValues("email").trim()
    const mobile = getValues("mobile").trim()
    const parsed = registrationOtpRequestSchema.safeParse({ email, mobile })
    clearErrors(["email", "mobile"])
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (field === "email" || field === "mobile") {
          setError(field, { type: "manual", message: issue.message })
        }
      }
      return
    }

    try {
      setOtpSending(true)
      setOtpNotice(null)
      const result = await requestRegistrationOtp({ email, mobile })
      setOtpRequested(true)
      lastOtpMobileRef.current = mobile
      setOtpCode("")
      setVerificationToken(null)
      setOtpVerifiedMobile(null)
      lastVerifiedMobileRef.current = null
      setOtpResendSeconds(60)
      setOtpNotice({
        variant: "success",
        message: `Verification code sent. It expires in ${Math.max(1, Math.round(result.expiresInSeconds / 60))} minutes.`,
      })
    } catch (error: unknown) {
      setOtpNotice({
        variant: "error",
        message: getErrorMessage(error, "Unable to send verification code."),
      })
    } finally {
      setOtpSending(false)
    }
  }

  async function handleVerifyOtp() {
    const mobile = getValues("mobile").trim()
    const code = otpCode.trim()
    if (!/^01[3-9]\d{8}$/.test(mobile)) {
      setError("mobile", {
        type: "manual",
        message: "Enter a valid BD mobile number",
      })
      return
    }

    if (!/^\d{6}$/.test(code)) {
      setOtpNotice({
        variant: "error",
        message: "Enter the 6-digit verification code.",
      })
      return
    }

    try {
      setOtpVerifying(true)
      setOtpResendSeconds(0)
      lastOtpMobileRef.current = mobile
      setOtpNotice(null)
      const result = await verifyRegistrationOtp({ mobile, code })
      setVerificationToken(result.verificationToken)
      setOtpVerifiedMobile(mobile)
      lastVerifiedMobileRef.current = mobile
      setOtpNotice({ variant: "success", message: "Mobile number verified." })
    } catch (error: unknown) {
      setVerificationToken(null)
      setOtpVerifiedMobile(null)
      lastVerifiedMobileRef.current = null
      setOtpNotice({
        variant: "error",
        message: getErrorMessage(error, "Unable to verify the code."),
      })
    } finally {
      setOtpVerifying(false)
    }
  }

  async function submitRegistration(values: RegistrationFormValues) {
    if (otpPolicy.registerOtpEnabled && !verificationToken) {
      setOtpNotice({
        variant: "error",
        message: "Verify your mobile number before creating the shop.",
      })
      return
    }

    try {
      await registerShop({
        shopName: values.shopName,
        name: values.name,
        email: values.email,
        mobile: values.mobile,
        address: values.address || undefined,
        password: values.password,
        ...(verificationToken ? { verificationToken } : {}),
      })
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 429) {
        const retryAfterSeconds =
          error.retryAfterSeconds ?? REGISTRATION_WINDOW_MINUTES * 60
        persistRateLimit(retryAfterSeconds)
        setSecondsLeft(retryAfterSeconds)
        clearErrors("root")
        return
      }

      if (error instanceof ApiError && error.fieldErrors) {
        const fieldNames = [
          "shopName",
          "name",
          "email",
          "mobile",
          "address",
          "password",
        ] as const
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          const fieldName = fieldNames.find((name) => name === field)
          if (fieldName) {
            setError(fieldName, {
              type: "server",
              message,
            })
          } else {
            setError("root", { type: "server", message })
          }
        }
        return
      }

      setError("root", {
        type: "server",
        message:
          error instanceof ApiError
            ? error.message
            : "Unable to register your shop. Please try again.",
      })
    }
  }

  const inputClass =
    "block h-10 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm text-(--text-primary) outline-none transition focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:opacity-60"
  const passwordInputClass = `${inputClass} pr-10`

  return (
    <main className="admin-root flex min-h-screen items-center justify-center bg-(--bg-app) px-4 py-8">
      <section className="w-full max-w-2xl">
        <div className="mb-6 flex items-center justify-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-lg bg-primary text-white">
            <Store className="size-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-bold text-(--text-primary)">
              {APP_NAME}
            </p>
            <p className="text-xs text-(--text-muted)">Shop Admin</p>
          </div>
        </div>

        <div className="rounded-xl border border-(--border-light) bg-(--bg-surface) p-6 shadow-sm sm:p-8">
          <header className="mb-6">
            <h1 className="text-xl font-bold tracking-tight text-(--text-primary)">
              Register your shop
            </h1>
            <p className="mt-2 text-sm text-(--text-muted)">
              Create your shop and owner account to start managing your store.
            </p>
          </header>

          {isRateLimited && (
            <div
              className="mb-5 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
              role="alert"
              aria-live="polite"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Too many attempts</p>
                <p className="mt-0.5">
                  Please try again in{" "}
                  <span className="font-semibold tabular-nums">
                    {retryCountdown}
                  </span>
                  . Your form data is still here.
                </p>
              </div>
            </div>
          )}

          {!isRateLimited && errors.root?.message && (
            <div
              className="mb-5 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              role="alert"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <p>{errors.root.message}</p>
            </div>
          )}

          <form
            onSubmit={handleSubmit(submitRegistration)}
            noValidate
            className="space-y-5"
          >
            <fieldset
              disabled={isSubmitting || isRateLimited}
              className="space-y-5"
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="registration-shop-name"
                    className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                  >
                    Business name <span className="text-red-500">*</span>
                  </label>
                  <input
                    {...register("shopName")}
                    id="registration-shop-name"
                    autoComplete="organization"
                    placeholder="Enter Shop/Business Name"
                    className={inputClass}
                    aria-invalid={Boolean(errors.shopName)}
                    aria-describedby={
                      errors.shopName
                        ? "registration-shop-name-error"
                        : undefined
                    }
                  />
                  {errors.shopName?.message && (
                    <p
                      id="registration-shop-name-error"
                      className="mt-1 text-xs text-red-600"
                      role="alert"
                    >
                      {errors.shopName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="registration-owner-name"
                    className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                  >
                    Your name <span className="text-red-500">*</span>
                  </label>
                  <input
                    {...register("name")}
                    id="registration-owner-name"
                    placeholder="Enter Your Name"
                    autoComplete="name"
                    className={inputClass}
                    aria-invalid={Boolean(errors.name)}
                  />
                  {errors.name?.message && (
                    <p className="mt-1 text-xs text-red-600" role="alert">
                      {errors.name.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="registration-mobile"
                    className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                  >
                    Mobile number <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      {...register("mobile")}
                      id="registration-mobile"
                      type="tel"
                      autoComplete="tel"
                      required
                      placeholder="01XXXXXXXXX"
                      className={inputClass}
                      aria-invalid={Boolean(errors.mobile)}
                    />
                    {otpPolicy.registerOtpEnabled && !otpVerifiedMobile ? (
                      <button
                        type="button"
                        onClick={() => void handleSendOtp()}
                        disabled={
                          otpSending ||
                          isSubmitting ||
                          isRateLimited ||
                          otpResendSeconds > 0 ||
                          !mobileValue.trim() ||
                          !emailValue.trim()
                        }
                        className="inline-flex h-10 shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition hover:bg-(--bg-app) disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {otpSending
                          ? "Sending..."
                          : otpResendSeconds > 0
                            ? `Resend ${otpResendSeconds}s`
                            : otpRequested
                              ? "Resend OTP"
                              : "Send OTP"}
                      </button>
                    ) : null}
                  </div>
                  {errors.mobile?.message && (
                    <p className="mt-1 text-xs text-red-600" role="alert">
                      {errors.mobile.message}
                    </p>
                  )}
                  {otpPolicy.registerOtpEnabled ? (
                    <div className="mt-3 space-y-2">
                      {!otpVerifiedMobile ? (
                        <p className="text-xs text-(--text-muted)">
                          Verify this mobile number to continue registration.
                        </p>
                      ) : null}
                      {otpRequested && !otpVerifiedMobile ? (
                        <div className="flex gap-2">
                          <input
                            id="registration-otp-code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={otpCode}
                            onChange={(event) =>
                              setOtpCode(
                                event.target.value
                                  .replace(/\D/g, "")
                                  .slice(0, 6)
                              )
                            }
                            placeholder="6-digit code"
                            className={inputClass}
                            aria-label="Verification code"
                          />
                          <button
                            type="button"
                            onClick={() => void handleVerifyOtp()}
                            disabled={
                              otpVerifying ||
                              isSubmitting ||
                              otpCode.length !== 6
                            }
                            className="inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-primary px-3 text-sm font-semibold text-white transition hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {otpVerifying ? "Verifying..." : "Verify"}
                          </button>
                        </div>
                      ) : null}
                      {otpVerifiedMobile ? (
                        <div className="flex items-center gap-2">
                          <StatusBadge variant="success" label="Verified" />
                          <span className="text-xs text-(--text-muted)">
                            {otpVerifiedMobile}
                          </span>
                        </div>
                      ) : null}
                      {otpNotice ? (
                        <InlineNotice
                          message={otpNotice.message}
                          variant={otpNotice.variant}
                          onDismiss={() => setOtpNotice(null)}
                          dismissLabel="Dismiss verification notice"
                          className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
                            otpNotice.variant === "error"
                              ? "border-red-200 bg-red-50 text-red-800"
                              : "border-emerald-200 bg-emerald-50 text-emerald-800"
                          }`}
                          dismissClassName="text-xs font-medium underline"
                        />
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="registration-email"
                    className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                  >
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    {...register("email")}
                    id="registration-email"
                    type="email"
                    placeholder="example@email.com"
                    autoComplete="email"
                    className={inputClass}
                    aria-invalid={Boolean(errors.email)}
                  />
                  {errors.email?.message && (
                    <p className="mt-1 text-xs text-red-600" role="alert">
                      {errors.email.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="registration-address"
                  className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                >
                  Address
                </label>
                <input
                  {...register("address")}
                  id="registration-address"
                  placeholder="Enter Your Full Address"
                  autoComplete="street-address"
                  className={inputClass}
                  aria-invalid={Boolean(errors.address)}
                />
                {errors.address?.message && (
                  <p className="mt-1 text-xs text-red-600" role="alert">
                    {errors.address.message}
                  </p>
                )}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="registration-password"
                    className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                  >
                    Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      {...register("password")}
                      id="registration-password"
                      placeholder="Enter Your Password"
                      type={passwordVisible ? "text" : "password"}
                      autoComplete="new-password"
                      className={passwordInputClass}
                      aria-invalid={Boolean(errors.password)}
                    />
                    <PasswordShowHide
                      passwordVisible={passwordVisible}
                      setPasswordVisible={setPasswordVisible}
                    />
                  </div>
                  {errors.password?.message && (
                    <p className="mt-1 text-xs text-red-600" role="alert">
                      {errors.password.message}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-(--text-muted)">
                    Use at least 8 characters.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="registration-confirm-password"
                    className="mb-1.5 block text-sm font-medium text-(--text-primary)"
                  >
                    Confirm password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      {...register("confirmPassword")}
                      id="registration-confirm-password"
                      placeholder="Confirm Your Password"
                      type={confirmPasswordVisible ? "text" : "password"}
                      autoComplete="new-password"
                      className={passwordInputClass}
                      aria-invalid={Boolean(errors.confirmPassword)}
                    />
                    <PasswordShowHide
                      passwordVisible={confirmPasswordVisible}
                      setPasswordVisible={setConfirmPasswordVisible}
                    />
                  </div>
                  {errors.confirmPassword?.message && (
                    <p className="mt-1 text-xs text-red-600" role="alert">
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>
              </div>
              {otpPolicyError && !otpPolicy.registerOtpEnabled ? (
                <p className="text-xs text-amber-700" role="status">
                  {otpPolicyError}
                </p>
              ) : null}
            </fieldset>

            <button
              type="submit"
              disabled={
                isSubmitting ||
                isRateLimited ||
                (otpPolicy.registerOtpEnabled && !verificationToken)
              }
              className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-(--primary-hover) focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Please wait...
                </>
              ) : isRateLimited ? (
                `Try again in ${retryCountdown}`
              ) : (
                "Create shop account"
              )}
            </button>

            <p className="text-center text-xs text-(--text-muted)">
              Only {REGISTRATION_ATTEMPT_LIMIT} registration attempts are
              allowed every {REGISTRATION_WINDOW_MINUTES} minutes.
            </p>
          </form>
        </div>

        <p className="mt-5 text-center text-sm text-(--text-muted)">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-semibold text-(--primary) hover:underline"
          >
            Sign in
          </Link>
        </p>
      </section>
    </main>
  )
}
