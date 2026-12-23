import { useEffect, useRef, useState, type FormEvent } from "react"
import { KeyRound, Plus, Send, ShieldCheck, Trash2 } from "lucide-react"
import { ApiError } from "../../api/client"
import { ConfirmationDialog } from "../common/ConfirmationDialog"
import { ErrorState } from "../common/ErrorState"
import { InlineNotice } from "../common/InlineNotice"
import { LoadingState } from "../common/LoadingState"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../common/StatusBadge"
import { FormToggle } from "../settings/SettingsField"
import { SettingsCard } from "../settings/SettingsLayout"
import {
  useDisconnectPlatformSmsMutation,
  usePlatformOtpSettingsMutation,
  usePlatformSmsQuery,
  useTestPlatformSmsMutation,
  useTogglePlatformSmsMutation,
  useUpdatePlatformSmsMutation,
} from "../../hooks/usePlatformSmsQuery"
import { getErrorMessage } from "../../lib/errors"
import { formatFixed } from "../../lib/formatNumber"
import type {
  PlatformOtpSettingsInput,
  PlatformSmsConfig,
  SmsGatewayAuthHeader,
  SmsGatewayRequestConfig,
  SmsGatewayStatus,
  SmsGatewayTestResult,
} from "../../types/smsGateway"

const STATUS_META: Record<
  SmsGatewayStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  connected: { label: "Connected", variant: "success" },
  ready: { label: "Ready", variant: "info" },
  not_connected: { label: "Not Configured", variant: "inactive" },
  error: { label: "Error", variant: "danger" },
}

const BD_MOBILE_PATTERN = /^01[3-9]\d{8}$/

const inputClass =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm text-(--text-primary) outline-none transition-colors placeholder:text-(--text-muted) focus:border-(--primary) disabled:cursor-not-allowed disabled:opacity-60"
const smallInputClass =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-xs text-(--text-primary) outline-none transition-colors placeholder:text-(--text-muted) focus:border-(--primary) disabled:cursor-not-allowed disabled:opacity-60"

const noticeClass = (
  variant: "success" | "error" | "warning"
): string => {
  if (variant === "success") {
    return "flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-text) bg-(--status-delivered-bg) px-3 py-2 text-xs text-(--status-delivered-text)"
  }
  if (variant === "warning") {
    return "flex items-center justify-between gap-3 rounded-md border border-(--status-pending-text) bg-(--status-pending-bg) px-3 py-2 text-xs text-(--status-pending-text)"
  }
  return "flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"
}

const DEFAULT_REQUEST_CONFIG: SmsGatewayRequestConfig = {
  allowHttp: false,
  httpMethod: "POST",
  contentType: "json",
  phoneFormat: "local",
  fieldMap: {
    to: "to",
    message: "message",
    senderId: "sender_id",
    apiKey: "api_key",
    secretKey: "secret_key",
  },
  extraParams: [],
  successCheck: {
    statusField: "",
    successValue: "",
    errorField: "",
  },
}

type SmsGatewayPresetId = "custom" | "digitalsquare"

const DIGITALSQUARE_ENDPOINT_URL = "http://isms.digitalsquare.ltd:5683/sendtext"

const DIGITALSQUARE_REQUEST_CONFIG: SmsGatewayRequestConfig = {
  allowHttp: true,
  httpMethod: "POST",
  contentType: "json",
  phoneFormat: "880",
  fieldMap: {
    to: "toUser",
    message: "messageContent",
    senderId: "callerID",
    apiKey: "apikey",
    secretKey: "secretkey",
  },
  extraParams: [],
  successCheck: {
    statusField: "Status",
    successValue: "0",
    errorField: "StatusDescription",
  },
}

const PRESET_META: Record<
  SmsGatewayPresetId,
  { label: string; description: string }
> = {
  digitalsquare: {
    label: "Digitalsquare (iSMS v5.3.0)",
    description:
      "Pre-filled endpoint, payload keys, 880 format & Status=0 check. Just enter your keys and Caller ID.",
  },
  custom: {
    label: "Custom HTTP REST",
    description:
      "Configure any provider with your own endpoint, auth mode, and payload mapping.",
  },
}

function cloneConfig(config: SmsGatewayRequestConfig): SmsGatewayRequestConfig {
  return {
    ...config,
    fieldMap: { ...config.fieldMap },
    extraParams: config.extraParams.map((param) => ({ ...param })),
    successCheck: { ...config.successCheck },
  }
}

function detectPreset(
  endpointUrl: string | null,
  authHeader: SmsGatewayAuthHeader,
  config: SmsGatewayRequestConfig
): SmsGatewayPresetId {
  const normalizedUrl = (endpointUrl ?? "").trim().toLowerCase()
  const isDigitalsquareHost =
    normalizedUrl === "http://isms.digitalsquare.ltd:5683/sendtext" ||
    normalizedUrl === "https://isms.digitalsquare.ltd:5684/sendtext"

  if (
    isDigitalsquareHost &&
    authHeader === "payload" &&
    config.fieldMap.to === "toUser" &&
    config.fieldMap.apiKey === "apikey"
  ) {
    return "digitalsquare"
  }
  return "custom"
}

function authHeaderLabel(value: SmsGatewayAuthHeader): string {
  if (value === "x-api-key") return "X-API-Key"
  if (value === "payload") return "Body / Query Params"
  return "Bearer Token"
}

function formatTestedAt(value: string | null): string {
  if (!value) return "Never tested"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "Never tested" : date.toLocaleString()
}

function endpointLooksHttp(url: string): boolean {
  return /^http:\/\//i.test(url.trim())
}

function endpointIsValid(url: string, allowHttp: boolean): boolean {
  const trimmed = url.trim()
  if (trimmed === "") return true
  if (/^https:\/\/\S+$/i.test(trimmed)) return true
  if (allowHttp && /^http:\/\/\S+$/i.test(trimmed)) return true
  return false
}

type LastTestDiagnostics = Pick<
  SmsGatewayTestResult,
  | "ok"
  | "message"
  | "httpStatus"
  | "responsePreview"
  | "errorCode"
  | "unverifiedSuccessCheck"
>

type MethodFormatOption = "post-json" | "post-form" | "get-query"

function methodFormatValue(
  config: SmsGatewayRequestConfig
): MethodFormatOption {
  if (config.httpMethod === "GET") return "get-query"
  return config.contentType === "form" ? "post-form" : "post-json"
}

function applyMethodFormat(
  config: SmsGatewayRequestConfig,
  value: MethodFormatOption
): SmsGatewayRequestConfig {
  if (value === "get-query") {
    return { ...config, httpMethod: "GET", contentType: "json" }
  }
  if (value === "post-form") {
    return { ...config, httpMethod: "POST", contentType: "form" }
  }
  return { ...config, httpMethod: "POST", contentType: "json" }
}

export default function PlatformSmsTab() {
  const gatewayQuery = usePlatformSmsQuery()
  const updateMutation = useUpdatePlatformSmsMutation()
  const toggleMutation = useTogglePlatformSmsMutation()
  const otpMutation = usePlatformOtpSettingsMutation()
  const testMutation = useTestPlatformSmsMutation()
  const disconnectMutation = useDisconnectPlatformSmsMutation()

  const account: PlatformSmsConfig | undefined = gatewayQuery.data

  const [preset, setPreset] = useState<SmsGatewayPresetId>("custom")
  const [endpointUrl, setEndpointUrl] = useState("")
  const [apiKey, setApiKey] = useState("")
  const [secretKey, setSecretKey] = useState("")
  const [senderId, setSenderId] = useState("")
  const [authHeader, setAuthHeader] = useState<SmsGatewayAuthHeader>("bearer")
  const [requestConfig, setRequestConfig] = useState<SmsGatewayRequestConfig>(
    cloneConfig(DEFAULT_REQUEST_CONFIG)
  )
  const [endpointError, setEndpointError] = useState<string | null>(null)
  const [mappingOpen, setMappingOpen] = useState(false)
  const [shopSmsEnabled, setShopSmsEnabled] = useState(false)
  const [smsRatePerPart, setSmsRatePerPart] = useState("0.50")

  const [testMobile, setTestMobile] = useState("")
  const [testMessage, setTestMessage] = useState(
    "DZKOM SMS gateway test message."
  )
  const [notice, setNotice] = useState<{
    variant: "success" | "error" | "warning"
    message: string
  } | null>(null)
  const [lastTestResult, setLastTestResult] =
    useState<LastTestDiagnostics | null>(null)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const seededConfigId = useRef<number | null>(null)

  useEffect(() => {
    if (!account || seededConfigId.current === account.id) return
    seededConfigId.current = account.id
    setEndpointUrl(account.endpointUrl ?? "")
    setSenderId(account.senderId ?? "")
    setAuthHeader(account.authHeader)
    setRequestConfig(cloneConfig(account.requestConfig))
    setShopSmsEnabled(account.shopSmsEnabled)
    setSmsRatePerPart(formatFixed(account.smsRatePerPart, 2, 0.5))
    setPreset(
      detectPreset(
        account.endpointUrl,
        account.authHeader,
        account.requestConfig
      )
    )
    setApiKey("")
    setSecretKey("")
  }, [account])

  const isConfigured = Boolean(account?.endpointUrl && account?.hasApiKey)
  const otpAvailable = isConfigured && account?.enabled === true
  const showHttpWarning =
    requestConfig.allowHttp || endpointLooksHttp(endpointUrl)
  const statusMeta =
    STATUS_META[account?.status ?? "not_connected"] ?? STATUS_META.not_connected

  function handleSelectPreset(nextPreset: SmsGatewayPresetId) {
    if (nextPreset === preset) return
    setPreset(nextPreset)
    setEndpointError(null)
    setNotice(null)

    if (nextPreset === "digitalsquare") {
      setEndpointUrl(DIGITALSQUARE_ENDPOINT_URL)
      setAuthHeader("payload")
      setRequestConfig(cloneConfig(DIGITALSQUARE_REQUEST_CONFIG))
      setMappingOpen(false)
      return
    }

    if (
      account &&
      detectPreset(
        account.endpointUrl,
        account.authHeader,
        account.requestConfig
      ) === "custom" &&
      account.endpointUrl
    ) {
      setEndpointUrl(account.endpointUrl)
      setAuthHeader(account.authHeader)
      setRequestConfig(cloneConfig(account.requestConfig))
    } else {
      setEndpointUrl("")
      setAuthHeader("bearer")
      setRequestConfig(cloneConfig(DEFAULT_REQUEST_CONFIG))
    }
    setMappingOpen(true)
  }

  function updateConfig(patch: Partial<SmsGatewayRequestConfig>) {
    setRequestConfig((prev) => ({ ...prev, ...patch }))
  }

  function updateFieldMap(
    key: keyof SmsGatewayRequestConfig["fieldMap"],
    value: string
  ) {
    setRequestConfig((prev) => ({
      ...prev,
      fieldMap: { ...prev.fieldMap, [key]: value },
    }))
  }

  function updateSuccessCheck(
    key: keyof SmsGatewayRequestConfig["successCheck"],
    value: string
  ) {
    setRequestConfig((prev) => ({
      ...prev,
      successCheck: { ...prev.successCheck, [key]: value },
    }))
  }

  function updateExtraParam(
    index: number,
    key: "key" | "value",
    value: string
  ) {
    setRequestConfig((prev) => ({
      ...prev,
      extraParams: prev.extraParams.map((param, i) =>
        i === index ? { ...param, [key]: value } : param
      ),
    }))
  }

  function addExtraParam() {
    setRequestConfig((prev) => {
      if (prev.extraParams.length >= 5) return prev
      return {
        ...prev,
        extraParams: [...prev.extraParams, { key: "", value: "" }],
      }
    })
  }

  function removeExtraParam(index: number) {
    setRequestConfig((prev) => ({
      ...prev,
      extraParams: prev.extraParams.filter((_, i) => i !== index),
    }))
  }

  function handleSave(event: FormEvent) {
    event.preventDefault()

    const trimmedEndpoint = endpointUrl.trim()
    if (!endpointIsValid(trimmedEndpoint, requestConfig.allowHttp)) {
      setEndpointError(
        requestConfig.allowHttp
          ? "Enter a valid HTTP or HTTPS endpoint URL"
          : "Enter a valid HTTPS endpoint URL (or enable Allow HTTP for HTTP endpoints)"
      )
      return
    }

    if (preset === "digitalsquare") {
      if (!account?.hasApiKey && apiKey.trim() === "") {
        setNotice({
          variant: "error",
          message: "Enter your Digitalsquare API Key.",
        })
        return
      }
      if (!account?.hasSecretKey && secretKey.trim() === "") {
        setNotice({
          variant: "error",
          message: "Enter your Digitalsquare Secret Key.",
        })
        return
      }
      if (senderId.trim() === "") {
        setNotice({
          variant: "error",
          message: "Enter your approved Digitalsquare Sender ID (Caller ID).",
        })
        return
      }
    }

    setEndpointError(null)
    setNotice(null)

    updateMutation.mutate(
      {
        endpointUrl: trimmedEndpoint === "" ? null : trimmedEndpoint,
        senderId: senderId.trim() === "" ? null : senderId.trim(),
        authHeader,
        requestConfig,
        ...(apiKey.length > 0 && { apiKey }),
        ...(secretKey.length > 0 && { secretKey }),
      },
      {
        onSuccess: (saved) => {
          setEndpointUrl(saved.endpointUrl ?? "")
          setSenderId(saved.senderId ?? "")
          setAuthHeader(saved.authHeader)
          setRequestConfig(cloneConfig(saved.requestConfig))
          setPreset(
            detectPreset(
              saved.endpointUrl,
              saved.authHeader,
              saved.requestConfig
            )
          )
          setApiKey("")
          setSecretKey("")
          setLastTestResult(null)
          setNotice({
            variant: "success",
            message: "Platform SMS gateway credentials saved successfully.",
          })
        },
        onError: (error) => {
          if (error instanceof ApiError && error.fieldErrors?.endpointUrl) {
            setEndpointError(error.fieldErrors.endpointUrl)
          }
          setNotice({
            variant: "error",
            message: getErrorMessage(error, "Could not save platform SMS gateway."),
          })
        },
      }
    )
  }

  function handleToggle(next: boolean) {
    toggleMutation.mutate(next, {
      onSuccess: (saved) => {
        setNotice({
          variant: "success",
          message: `Platform SMS gateway ${saved.enabled ? "enabled" : "disabled"}.`,
        })
      },
      onError: (error) => {
        setNotice({
          variant: "error",
          message: getErrorMessage(error, "Could not update platform SMS gateway."),
        })
      },
    })
  }

  function handleOtpChange(
    field: keyof PlatformOtpSettingsInput,
    next: boolean
  ) {
    const payload: PlatformOtpSettingsInput =
      field === "registerOtpEnabled"
        ? { registerOtpEnabled: next }
        : { loginOtpEnabled: next }

    otpMutation.mutate(payload, {
      onSuccess: () => {
        setNotice({
          variant: "success",
          message: "OTP policy updated.",
        })
      },
      onError: (error) => {
        setNotice({
          variant: "error",
          message: getErrorMessage(error, "Could not update OTP policy."),
        })
      },
    })
  }

  function handleSaveShopSmsBilling() {
    const rate = Number(smsRatePerPart)
    if (!Number.isFinite(rate) || rate < 0.01 || rate > 50) {
      setNotice({ variant: "error", message: "Rate must be between 0.01 and 50.00." })
      return
    }
    const rounded = Math.round(rate * 100) / 100
    if (Math.abs(rounded - rate) > 0.000001) {
      setNotice({ variant: "error", message: "Rate must have at most 2 decimal places." })
      return
    }

    otpMutation.mutate(
      { shopSmsEnabled, smsRatePerPart: rounded },
      {
        onSuccess: (saved) => {
          setShopSmsEnabled(saved.shopSmsEnabled)
          setSmsRatePerPart(formatFixed(saved.smsRatePerPart, 2, 0.5))
          setNotice({ variant: "success", message: "Shop platform SMS billing settings saved." })
        },
        onError: (error) => {
          setNotice({
            variant: "error",
            message: getErrorMessage(error, "Could not update shop platform SMS settings."),
          })
        },
      }
    )
  }

  function handleSendTest() {
    setNotice(null)
    setLastTestResult(null)

    testMutation.mutate(
      {
        mobile: testMobile.trim(),
        ...(testMessage.trim() !== "" && { message: testMessage.trim() }),
      },
      {
        onSuccess: (result) => {
          const unverified = result.ok && result.unverifiedSuccessCheck === true
          setLastTestResult({
            ok: result.ok,
            message: result.message,
            httpStatus: result.httpStatus ?? null,
            responsePreview: result.responsePreview ?? null,
            errorCode: result.errorCode ?? null,
            unverifiedSuccessCheck: result.unverifiedSuccessCheck === true,
          })
          setNotice({
            variant: !result.ok || unverified ? "error" : "success",
            message: result.message,
          })
        },
        onError: (error) => {
          const message = getErrorMessage(error, "Could not send the test SMS.")
          setLastTestResult({
            ok: false,
            message,
            httpStatus: null,
            responsePreview: null,
            errorCode: "REQUEST_FAILED",
            unverifiedSuccessCheck: false,
          })
          setNotice({ variant: "error", message })
        },
      }
    )
  }

  function handleDisconnect() {
    disconnectMutation.mutate(undefined, {
      onSuccess: () => {
        setConfirmDisconnect(false)
        setPreset("custom")
        setEndpointUrl("")
        setSenderId("")
        setApiKey("")
        setSecretKey("")
        setAuthHeader("bearer")
        setRequestConfig(cloneConfig(DEFAULT_REQUEST_CONFIG))
        setMappingOpen(false)
        setEndpointError(null)
        setLastTestResult(null)
        setNotice({
          variant: "success",
          message: "Platform SMS gateway credentials disconnected.",
        })
      },
      onError: (error) => {
        setConfirmDisconnect(false)
        setNotice({
          variant: "error",
          message: getErrorMessage(
            error,
            "Could not disconnect platform SMS gateway."
          ),
        })
      },
    })
  }

  if (gatewayQuery.isLoading) {
    return (
      <LoadingState className="flex min-h-60 items-center justify-center text-sm text-(--text-muted)">
        Loading platform SMS gateway…
      </LoadingState>
    )
  }

  if (gatewayQuery.isError || !account) {
    return (
      <ErrorState
        message={`Failed to load platform SMS gateway: ${getErrorMessage(gatewayQuery.error, "Unknown error")}`}
        onRetry={() => void gatewayQuery.refetch()}
        className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4 text-sm text-(--status-cancelled-text)"
        buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
      />
    )
  }

  const methodFormat = methodFormatValue(requestConfig)

  return (
    <div className="flex flex-col gap-5">
      {notice && (
        <InlineNotice
          message={notice.message}
          variant={notice.variant === "error" ? "error" : "success"}
          ariaLive={notice.variant === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => setNotice(null)}
          className={noticeClass(notice.variant)}
        />
      )}

      <SettingsCard
        title="OTP Policies"
        description="Platform-wide mobile OTP rules for shop customers."
        badge={
          <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
        }
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-(--text-primary)">
                Registration Mobile OTP
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-(--text-muted)">
                Require customers to verify their mobile number with an OTP
                when they register.
              </p>
            </div>
            <FormToggle
              checked={account.registerOtpEnabled}
              disabled={!otpAvailable}
              onChange={(next) => handleOtpChange("registerOtpEnabled", next)}
              aria-label="Registration Mobile OTP"
            />
          </div>

          <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-(--text-primary)">
                Login Mobile OTP
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-(--text-muted)">
                Offer Mobile + OTP on the login page alongside Email + Password.
                Super Admin password login always stays available as
                break-glass access.
              </p>
            </div>
            <FormToggle
              checked={account.loginOtpEnabled}
              disabled={!otpAvailable}
              onChange={(next) => handleOtpChange("loginOtpEnabled", next)}
              aria-label="Login Mobile OTP"
            />
          </div>
        </div>

        {!otpAvailable && (
          <p className="flex items-center gap-1.5 text-xs text-(--text-muted)">
            <ShieldCheck className="size-3.5 shrink-0" />
            Configure, save and enable the platform SMS gateway before turning
            on mobile OTP. Toggles are disabled until then.
          </p>
        )}
      </SettingsCard>

      <SettingsCard
        title="Shop Platform SMS (Wallet Billing)"
        description="Allow shops to send SMS via the platform gateway and deduct from each shop's SMS balance."
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-(--text-primary)">
                Enable Platform SMS for Shops
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-(--text-muted)">
                Shops can switch to Platform SMS mode only when this is enabled and the platform gateway is ready.
              </p>
            </div>
            <FormToggle
              checked={shopSmsEnabled}
              disabled={!otpAvailable && !shopSmsEnabled}
              onChange={(next) => setShopSmsEnabled(next)}
              aria-label="Enable platform SMS for shops"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,220px)_auto] sm:items-end">
            <div>
              <label
                htmlFor="platform-sms-rate"
                className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
              >
                Rate per SMS part (BDT)
              </label>
              <input
                id="platform-sms-rate"
                type="number"
                min="0.01"
                max="50"
                step="0.01"
                value={smsRatePerPart}
                onChange={(event) => setSmsRatePerPart(event.target.value)}
                className={`${inputClass} tabular-nums`}
              />
              <p className="mt-1 text-xs text-(--text-muted)">
                Charged per SMS part when shops use Platform SMS mode.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveShopSmsBilling}
              disabled={otpMutation.isPending}
              className="inline-flex h-9 items-center justify-center rounded-md bg-(--primary) px-4 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
            >
              {otpMutation.isPending ? "Saving…" : "Save Billing Settings"}
            </button>
          </div>
        </div>
      </SettingsCard>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <form onSubmit={handleSave}>
          <SettingsCard
            title="Platform SMS Gateway Configuration"
            description="Credentials are encrypted at rest and never shown again after saving."
            badge={<KeyRound className="size-4 text-(--text-muted)" />}
          >
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-(--text-primary)">
                  Quick setup
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(["custom", "digitalsquare"] as const).map((option) => {
                    const selected = preset === option
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => handleSelectPreset(option)}
                        aria-pressed={selected}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
                            : "border-(--border-light) bg-(--bg-app) text-(--text-muted) hover:text-(--text-primary)"
                        }`}
                      >
                        {PRESET_META[option].label}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1.5 text-xs text-(--text-muted)">
                  {PRESET_META[preset].description}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="platform-sms-endpoint"
                    className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
                  >
                    Endpoint URL
                  </label>
                  <input
                    id="platform-sms-endpoint"
                    value={endpointUrl}
                    onChange={(event) => {
                      setEndpointUrl(event.target.value)
                      setEndpointError(null)
                    }}
                    placeholder="https://sms.provider.com/send"
                    className={inputClass}
                  />
                  {endpointError && (
                    <p className="mt-1 text-xs text-(--status-cancelled-text)">
                      {endpointError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="platform-sms-sender"
                    className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
                  >
                    Sender ID
                  </label>
                  <input
                    id="platform-sms-sender"
                    value={senderId}
                    onChange={(event) => setSenderId(event.target.value)}
                    placeholder="DZKOM"
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-(--text-muted)">
                    Some providers call this Caller ID.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="platform-sms-api-key"
                    className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
                  >
                    API Key
                  </label>
                  <input
                    id="platform-sms-api-key"
                    type="password"
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    placeholder="Leave blank to keep the saved key"
                    autoComplete="new-password"
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-(--text-muted)">
                    Saved: {account.apiKeyPreview ?? "None"} — leave blank to
                    keep the current key.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="platform-sms-secret-key"
                    className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
                  >
                    Secret Key
                  </label>
                  <input
                    id="platform-sms-secret-key"
                    type="password"
                    value={secretKey}
                    onChange={(event) => setSecretKey(event.target.value)}
                    placeholder="Leave blank to keep the saved secret"
                    autoComplete="new-password"
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-(--text-muted)">
                    Saved: {account.secretKeyPreview ?? "None"} — leave blank to
                    keep the current secret.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="platform-sms-auth-header"
                    className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
                  >
                    Auth Header
                  </label>
                  <select
                    id="platform-sms-auth-header"
                    value={authHeader}
                    onChange={(event) =>
                      setAuthHeader(event.target.value as SmsGatewayAuthHeader)
                    }
                    className={inputClass}
                  >
                    {(["bearer", "x-api-key", "payload"] as const).map(
                      (option) => (
                        <option key={option} value={option}>
                          {authHeaderLabel(option)}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="platform-sms-method-format"
                    className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
                  >
                    HTTP Method &amp; Format
                  </label>
                  <select
                    id="platform-sms-method-format"
                    value={methodFormat}
                    onChange={(event) =>
                      setRequestConfig((prev) =>
                        applyMethodFormat(
                          prev,
                          event.target.value as MethodFormatOption
                        )
                      )
                    }
                    className={inputClass}
                  >
                    <option value="post-json">POST — JSON body</option>
                    <option value="post-form">POST — Form body</option>
                    <option value="get-query">GET — Query params</option>
                  </select>
                </div>
              </div>

              <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Allow HTTP (unencrypted)
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-(--text-muted)">
                    Use only for providers that do not support HTTPS. Prefer
                    HTTPS whenever possible.
                  </p>
                </div>
                <FormToggle
                  checked={requestConfig.allowHttp}
                  onChange={(next) => updateConfig({ allowHttp: next })}
                  aria-label="Allow HTTP endpoint"
                />
              </div>

              {showHttpWarning && (
                <p className="text-xs text-(--status-pending-text)">
                  This gateway will send credentials over unencrypted HTTP.
                  Only continue if your provider requires it.
                </p>
              )}

              <div>
                <p className="mb-2 text-xs font-semibold text-(--text-primary)">
                  Success Check
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    aria-label="Success status field"
                    value={requestConfig.successCheck.statusField}
                    onChange={(event) =>
                      updateSuccessCheck("statusField", event.target.value)
                    }
                    placeholder="Status field"
                    className={smallInputClass}
                  />
                  <input
                    aria-label="Success value"
                    value={requestConfig.successCheck.successValue}
                    onChange={(event) =>
                      updateSuccessCheck("successValue", event.target.value)
                    }
                    placeholder="Success value"
                    className={smallInputClass}
                  />
                  <input
                    aria-label="Error field"
                    value={requestConfig.successCheck.errorField}
                    onChange={(event) =>
                      updateSuccessCheck("errorField", event.target.value)
                    }
                    placeholder="Error field"
                    className={smallInputClass}
                  />
                </div>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Leave blank to accept any HTTP 2xx response. That result is
                  reported as unverified in the test diagnostics.
                </p>
              </div>

              <div className="rounded-md border border-(--border-light) bg-(--bg-app)">
                <button
                  type="button"
                  onClick={() => setMappingOpen((open) => !open)}
                  aria-expanded={mappingOpen}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-(--text-primary)"
                >
                  Payload Mapping &amp; Extra Parameters
                  <span className="text-(--text-muted)">
                    {mappingOpen ? "Hide" : "Show"}
                  </span>
                </button>
                {mappingOpen && (
                  <div className="space-y-3 border-t border-(--border-light) p-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          ["to", "Recipient field"],
                          ["message", "Message field"],
                          ["senderId", "Sender field"],
                          ["apiKey", "API key field"],
                          ["secretKey", "Secret key field"],
                        ] as const
                      ).map(([key, label]) => (
                        <div key={key}>
                          <label
                            htmlFor={`platform-sms-map-${key}`}
                            className="mb-1 block text-xs font-medium text-(--text-muted)"
                          >
                            {label}
                          </label>
                          <input
                            id={`platform-sms-map-${key}`}
                            value={requestConfig.fieldMap[key]}
                            onChange={(event) =>
                              updateFieldMap(key, event.target.value)
                            }
                            className={smallInputClass}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-(--text-primary)">
                          Extra Parameters
                        </p>
                        <button
                          type="button"
                          onClick={addExtraParam}
                          disabled={requestConfig.extraParams.length >= 5}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Plus className="size-3" /> Add
                        </button>
                      </div>
                      {requestConfig.extraParams.map((param, index) => (
                        <div
                          key={`extra-${index}`}
                          className="flex items-center gap-2"
                        >
                          <input
                            aria-label={`Extra parameter ${index + 1} key`}
                            value={param.key}
                            onChange={(event) =>
                              updateExtraParam(index, "key", event.target.value)
                            }
                            placeholder="Key"
                            className={smallInputClass}
                          />
                          <input
                            aria-label={`Extra parameter ${index + 1} value`}
                            value={param.value}
                            onChange={(event) =>
                              updateExtraParam(
                                index,
                                "value",
                                event.target.value
                              )
                            }
                            placeholder="Value"
                            className={smallInputClass}
                          />
                          <button
                            type="button"
                            onClick={() => removeExtraParam(index)}
                            aria-label={`Remove extra parameter ${index + 1}`}
                            className="flex size-8 shrink-0 items-center justify-center rounded-md border border-(--border-light) text-(--text-muted) hover:text-(--status-cancelled-text)"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-(--text-primary)">
                    Enable Platform SMS Gateway
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-(--text-muted)">
                    Required before OTP policies can be enabled. Disabling
                    automatically turns both OTP policies off.
                  </p>
                </div>
                <FormToggle
                  checked={account.enabled}
                  disabled={!isConfigured}
                  onChange={handleToggle}
                  aria-label="Enable platform SMS gateway"
                />
              </div>

              {!isConfigured && (
                <p className="text-xs text-(--text-muted)">
                  Save an endpoint URL and API key before enabling the gateway.
                </p>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-(--border-light) pt-4">
                <span className="text-xs text-(--text-muted)">
                  Last tested: {formatTestedAt(account.testedAt)}
                </span>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="inline-flex h-9 items-center rounded-md bg-(--primary) px-4 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {updateMutation.isPending ? "Saving…" : "Save Gateway"}
                </button>
              </div>
            </div>
          </SettingsCard>
        </form>

        <aside className="flex flex-col gap-5">
          <SettingsCard
            title="Test SMS"
            description="Send one live message with the saved platform credentials."
          >
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="platform-sms-test-mobile"
                  className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
                >
                  Mobile Number
                </label>
                <input
                  id="platform-sms-test-mobile"
                  value={testMobile}
                  onChange={(event) => setTestMobile(event.target.value)}
                  placeholder="01712345678"
                  inputMode="numeric"
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="platform-sms-test-message"
                  className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
                >
                  Message
                </label>
                <textarea
                  id="platform-sms-test-message"
                  value={testMessage}
                  onChange={(event) => setTestMessage(event.target.value)}
                  rows={3}
                  maxLength={320}
                  className="w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
                />
              </div>

              <button
                type="button"
                onClick={handleSendTest}
                disabled={
                  testMutation.isPending ||
                  !BD_MOBILE_PATTERN.test(testMobile.trim())
                }
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-(--primary) text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="size-3" />
                {testMutation.isPending
                  ? "Sending Test SMS…"
                  : "Send Test Message"}
              </button>

              {!isConfigured && (
                <p className="text-xs text-(--text-muted)">
                  Save Endpoint URL &amp; API Key first to send a test SMS.
                </p>
              )}

              {lastTestResult && (
                <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Last Test Diagnostics
                  </p>
                  <dl className="mt-2 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <dt className="shrink-0 text-(--text-muted)">Result</dt>
                      <dd className="text-right font-medium text-(--text-primary)">
                        {!lastTestResult.ok
                          ? "Failed"
                          : lastTestResult.unverifiedSuccessCheck === true
                            ? "Unverified HTTP 200"
                            : "Accepted"}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <dt className="shrink-0 text-(--text-muted)">
                        HTTP Status
                      </dt>
                      <dd className="text-right font-mono tabular-nums text-(--text-primary)">
                        {lastTestResult.httpStatus !== null
                          ? lastTestResult.httpStatus
                          : "Network Error"}
                      </dd>
                    </div>
                    {lastTestResult.errorCode &&
                      lastTestResult.errorCode.trim() !== "" && (
                        <div className="flex items-start justify-between gap-2">
                          <dt className="shrink-0 text-(--text-muted)">
                            Error Code
                          </dt>
                          <dd className="max-w-[220px] break-all text-right font-mono text-(--text-primary)">
                            {lastTestResult.errorCode}
                          </dd>
                        </div>
                      )}
                    <div className="flex items-start justify-between gap-2">
                      <dt className="shrink-0 text-(--text-muted)">Message</dt>
                      <dd className="max-w-[220px] break-words text-right text-(--text-primary)">
                        {lastTestResult.message}
                      </dd>
                    </div>
                  </dl>
                  {(lastTestResult.responsePreview ||
                    lastTestResult.httpStatus !== null) && (
                    <div className="mt-3 border-t border-(--border-light) pt-2">
                      <p className="text-xs font-semibold text-(--text-muted)">
                        Provider Response
                      </p>
                      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded border border-(--border-light) bg-(--bg-app) p-2 font-mono text-xs text-(--text-primary)">
                        {lastTestResult.responsePreview &&
                        lastTestResult.responsePreview.trim() !== ""
                          ? lastTestResult.responsePreview
                          : "Empty response body"}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </SettingsCard>

          <SettingsCard
            title="Disconnect Gateway"
            description="Permanently clears credentials, request config and OTP policy toggles."
          >
            <button
              type="button"
              onClick={() => setConfirmDisconnect(true)}
              disabled={!isConfigured}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) text-xs font-medium text-(--status-cancelled-text) transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <KeyRound className="size-3" />
              Disconnect Credentials
            </button>
          </SettingsCard>
        </aside>
      </div>

      <ConfirmationDialog
        open={confirmDisconnect}
        title="Disconnect platform SMS gateway?"
        description="This clears the endpoint URL, API key, secret key, sender ID, request config and both OTP policy toggles. The platform gateway will be disabled."
        confirmLabel="Disconnect"
        variant="danger"
        icon={KeyRound}
        isPending={disconnectMutation.isPending}
        onCancel={() => setConfirmDisconnect(false)}
        onConfirm={handleDisconnect}
      />
    </div>
  )
}
