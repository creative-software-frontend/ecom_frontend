import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router"
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Globe,
  Key,
  Lock,
  Plus,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react"
import { useAuth } from "../auth/AuthProvider"
import { ApiError } from "../api/client"
import { ConfirmationDialog } from "../components/common/ConfirmationDialog"
import { ErrorState } from "../components/common/ErrorState"
import { InlineNotice } from "../components/common/InlineNotice"
import { LoadingState } from "../components/common/LoadingState"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../components/common/StatusBadge"
import { FormToggle } from "../components/settings/SettingsField"
import {
  useDisconnectSmsGatewayMutation,
  useSmsGatewayQuery,
  useTestSmsGatewayMutation,
  useToggleSmsGatewayMutation,
  useUpdateSmsGatewayMutation,
} from "../hooks/useSmsGatewayQuery"
import { getErrorMessage } from "../lib/errors"
import { can } from "../lib/permissions"
import type {
  SmsGatewayAuthHeader,
  SmsGatewayRequestConfig,
  SmsGatewayStatus,
  SmsGatewayTestResult,
} from "../types/smsGateway"

const STATUS_META: Record<
  SmsGatewayStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  connected: { label: "Connected", variant: "success" },
  ready: { label: "Ready", variant: "info" },
  not_connected: { label: "Not Configured", variant: "inactive" },
  error: { label: "Error", variant: "danger" },
}

const LOCKED_MESSAGE =
  "SMS gateway credentials are locked by platform administration. Contact support to unlock."

const BD_MOBILE_PATTERN = /^01[3-9]\d{8}$/

const successNoticeClass =
  "flex items-center justify-between gap-3 rounded border border-(--status-delivered-text) bg-(--status-delivered-bg) px-3 py-2 text-xs text-(--status-delivered-text)"
const errorNoticeClass =
  "flex items-center justify-between gap-3 rounded border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"
const warningNoticeClass =
  "flex items-center justify-between gap-3 rounded border border-(--status-pending-text) bg-(--status-pending-bg) px-3 py-2 text-xs text-(--status-pending-text)"

const noticeClass = (variant: "success" | "error") =>
  variant === "success" ? successNoticeClass : errorNoticeClass

const inputClass =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm text-(--text-primary) outline-none transition-colors placeholder:text-(--text-muted) focus:border-(--primary) disabled:cursor-not-allowed disabled:opacity-60"

const smallInputClass =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-xs text-(--text-primary) outline-none transition-colors placeholder:text-(--text-muted) focus:border-(--primary) disabled:cursor-not-allowed disabled:opacity-60"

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

export default function SmsGatewayPage() {
  const navigate = useNavigate()
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canUpdate = can(user, "settings", "update")
  const canDelete = can(user, "settings", "delete")

  const gatewayQuery = useSmsGatewayQuery()
  const updateMutation = useUpdateSmsGatewayMutation()
  const toggleMutation = useToggleSmsGatewayMutation()
  const testMutation = useTestSmsGatewayMutation()
  const disconnectMutation = useDisconnectSmsGatewayMutation()

  const account = gatewayQuery.data
  const isLocked = account?.isLocked === true
  const isConfigured = Boolean(account?.endpointUrl && account?.hasApiKey)
  const hasSavedData = Boolean(
    account?.endpointUrl ||
    account?.hasApiKey ||
    account?.hasSecretKey ||
    account?.senderId
  )
  const statusMeta =
    STATUS_META[account?.status ?? "not_connected"] ?? STATUS_META.not_connected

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
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [mappingOpen, setMappingOpen] = useState(false)

  const [testMobile, setTestMobile] = useState("")
  const [testMessage, setTestMessage] = useState(
    "DZKOM SMS gateway test message."
  )

  const [notice, setNotice] = useState<{
    variant: "success" | "error"
    warning?: boolean
    message: string
  } | null>(null)
  const [lastTestResult, setLastTestResult] =
    useState<LastTestDiagnostics | null>(null)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)
  const [lockedNoticeHidden, setLockedNoticeHidden] = useState(false)
  const seededAccountId = useRef<number | null>(null)

  // Seed the form once per loaded account. Saved secrets are never echoed back.
  useEffect(() => {
    if (!account || seededAccountId.current === account.id) return
    seededAccountId.current = account.id
    setEndpointUrl(account.endpointUrl ?? "")
    setSenderId(account.senderId ?? "")
    setAuthHeader(account.authHeader)
    setRequestConfig(cloneConfig(account.requestConfig))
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

  useEffect(() => {
    setLockedNoticeHidden(false)
  }, [isLocked])

  const webhookUrl = `${window.location.origin}/api/sms/webhook`
  const formDisabled = !canUpdate || isLocked
  const isDigitalsquarePreset = preset === "digitalsquare"
  const showTechnicalFields = !isDigitalsquarePreset || advancedOpen
  const showHttpWarning =
    requestConfig.allowHttp || endpointLooksHttp(endpointUrl)

  function handleSelectPreset(nextPreset: SmsGatewayPresetId) {
    if (formDisabled || nextPreset === preset) return
    setPreset(nextPreset)
    setEndpointError(null)
    setNotice(null)

    if (nextPreset === "digitalsquare") {
      setEndpointUrl(DIGITALSQUARE_ENDPOINT_URL)
      setAuthHeader("payload")
      setRequestConfig(cloneConfig(DIGITALSQUARE_REQUEST_CONFIG))
      setAdvancedOpen(false)
      setMappingOpen(false)
      return
    }

    // Switching back to Custom: restore saved config if already custom, else clean defaults.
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
    setAdvancedOpen(true)
  }

  function handleCopyWebhook() {
    void navigator.clipboard.writeText(webhookUrl)
    setCopiedWebhook(true)
    window.setTimeout(() => setCopiedWebhook(false), 1500)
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
    setRequestConfig((prev) => {
      const extraParams = prev.extraParams.map((param, i) =>
        i === index ? { ...param, [key]: value } : param
      )
      return { ...prev, extraParams }
    })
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

  function handleSave(event: React.FormEvent) {
    event.preventDefault()
    if (!canUpdate) return

    const trimmedEndpoint = endpointUrl.trim()
    if (!endpointIsValid(trimmedEndpoint, requestConfig.allowHttp)) {
      setEndpointError(
        requestConfig.allowHttp
          ? "Enter a valid HTTP or HTTPS endpoint URL"
          : "Enter a valid HTTPS endpoint URL (or enable Allow HTTP for HTTP endpoints)"
      )
      return
    }

    if (isDigitalsquarePreset) {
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
            message: "SMS gateway credentials saved successfully.",
          })
        },
        onError: (error) => {
          if (error instanceof ApiError && error.fieldErrors?.endpointUrl) {
            setEndpointError(error.fieldErrors.endpointUrl)
          }
          setNotice({
            variant: "error",
            message: getErrorMessage(error, "Could not save SMS gateway."),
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
          message: `SMS gateway ${saved.enabled ? "enabled" : "disabled"}.`,
        })
      },
      onError: (error) => {
        setNotice({
          variant: "error",
          message: getErrorMessage(error, "Could not update SMS gateway."),
        })
      },
    })
  }

  function handleSendTest() {
    if (!canUpdate) return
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
            warning: unverified,
            message: result.message,
          })
        },
        onError: (error) => {
          const message = getErrorMessage(
            error,
            "Could not send the test SMS."
          )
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
        setAdvancedOpen(false)
        setMappingOpen(false)
        setEndpointError(null)
        setLastTestResult(null)
        setNotice({
          variant: "success",
          message: "SMS gateway credentials disconnected.",
        })
      },
      onError: (error) => {
        setConfirmDisconnect(false)
        setNotice({
          variant: "error",
          message: getErrorMessage(error, "Could not disconnect SMS gateway."),
        })
      },
    })
  }

  const methodFormat = methodFormatValue(requestConfig)

  return (
    <div className="flex flex-col gap-5 bg-(--bg-app) p-4 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/shop/settings/sms")}
            aria-label="Back to SMS settings"
            className="flex size-8 items-center justify-center rounded-md bg-(--bg-surface) text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
          >
            <ArrowLeft className="size-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-(--text-primary)">
                SMS Gateway API Settings
              </h1>
              <StatusBadge
                variant={statusMeta.variant}
                label={statusMeta.label}
              />
              {isLocked && <StatusBadge variant="warning" label="Locked" />}
            </div>
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Universal HTTP SMS gateway — credentials are encrypted with
              AES-256-GCM before storage
            </p>
          </div>
        </div>

        {account && (
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2">
              <span className="text-xs text-(--text-muted)">
                Gateway {account.enabled ? "Enabled" : "Disabled"}
              </span>
              <FormToggle
                checked={account.enabled}
                disabled={
                  !canUpdate || !isConfigured || toggleMutation.isPending
                }
                onChange={handleToggle}
                aria-label="Toggle SMS gateway"
              />
            </div>
            {!isConfigured && (
              <span className="text-xs text-(--text-muted)">
                Save Endpoint URL &amp; API Key first to enable
              </span>
            )}
          </div>
        )}
      </header>

      {notice && (
        <InlineNotice
          variant={notice.variant}
          message={notice.message}
          dismissLabel="Dismiss notice"
          className={
            notice.warning ? warningNoticeClass : noticeClass(notice.variant)
          }
          onDismiss={() => setNotice(null)}
        />
      )}

      {gatewayQuery.isLoading && (
        <LoadingState className="py-16 text-center text-sm text-(--text-muted)">
          Loading SMS gateway settings…
        </LoadingState>
      )}

      {gatewayQuery.isError && (
        <ErrorState
          message={`Failed to load SMS gateway: ${getErrorMessage(
            gatewayQuery.error,
            "Unknown error"
          )}`}
          onRetry={() => void gatewayQuery.refetch()}
          className="rounded-md border border-(--border-light) bg-(--bg-surface) py-10 text-center text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
        />
      )}

      {account && (
        <>
          {isLocked && !lockedNoticeHidden && (
            <InlineNotice
              variant="error"
              message={LOCKED_MESSAGE}
              dismissLabel="Dismiss lock notice"
              className={warningNoticeClass}
              onDismiss={() => setLockedNoticeHidden(true)}
            />
          )}

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_360px]">
            <form
              onSubmit={handleSave}
              className="space-y-4 rounded-md border border-(--border-light) bg-(--bg-surface) p-5"
            >
              <div className="flex items-center gap-2 border-b border-(--border-light) pb-3">
                <span className="flex size-7 items-center justify-center rounded-md bg-(--primary-soft) text-(--primary)">
                  <Key className="size-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-(--text-primary)">
                    SMS Gateway Configuration
                  </h2>
                  <p className="text-xs text-(--text-muted)">
                    Pick a quick preset or configure any custom HTTP SMS
                    provider
                  </p>
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  Gateway Preset
                </span>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(["digitalsquare", "custom"] as const).map((option) => {
                    const selected = preset === option
                    const meta = PRESET_META[option]
                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={formDisabled}
                        onClick={() => handleSelectPreset(option)}
                        aria-pressed={selected}
                        className={`rounded-md border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                          selected
                            ? "border-(--primary) bg-(--primary-soft)"
                            : "border-(--border-light) bg-(--bg-app) hover:bg-(--bg-surface-hover)"
                        }`}
                      >
                        <p
                          className={`text-xs font-semibold ${
                            selected
                              ? "text-(--primary)"
                              : "text-(--text-primary)"
                          }`}
                        >
                          {meta.label}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">
                          {meta.description}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>

              {isDigitalsquarePreset && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-(--text-primary)">
                      Digitalsquare auto-configured
                    </p>
                    <p className="truncate font-mono text-(--text-muted)">
                      {endpointUrl || DIGITALSQUARE_ENDPOINT_URL} · POST JSON ·
                      8801XXXXXXXXX · Status=0
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((open) => !open)}
                    className="shrink-0 font-medium text-(--primary) hover:underline"
                  >
                    {advancedOpen
                      ? "Hide technical settings"
                      : "Customize technical settings"}
                  </button>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sms-api-key"
                    className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                  >
                    API Key / Token
                  </label>
                  <div className="flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3">
                    <Key className="mr-2 size-3.5 shrink-0 text-(--text-muted)" />
                    <input
                      id="sms-api-key"
                      type="password"
                      value={apiKey}
                      onChange={(event) => setApiKey(event.target.value)}
                      placeholder={
                        account.hasApiKey
                          ? "Leave blank to keep the saved key"
                          : "Enter API key or token"
                      }
                      disabled={formDisabled}
                      autoComplete="new-password"
                      className="h-full min-w-0 flex-1 bg-transparent font-mono text-sm text-(--text-primary) outline-none disabled:cursor-not-allowed"
                    />
                  </div>
                  <p className="mt-1 text-xs text-(--text-muted)">
                    {account.hasApiKey && account.apiKeyPreview
                      ? `Saved ${account.apiKeyPreview}`
                      : "Write-only — the saved secret is never sent back to this page."}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="sms-secret-key"
                    className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                  >
                    {isDigitalsquarePreset
                      ? "Secret Key *"
                      : "Secret Key (optional)"}
                  </label>
                  <div className="flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3">
                    <Key className="mr-2 size-3.5 shrink-0 text-(--text-muted)" />
                    <input
                      id="sms-secret-key"
                      type="password"
                      value={secretKey}
                      onChange={(event) => setSecretKey(event.target.value)}
                      placeholder={
                        account.hasSecretKey
                          ? "Leave blank to keep the saved key"
                          : isDigitalsquarePreset
                            ? "Enter Digitalsquare secretkey"
                            : "Enter secret key (if required)"
                      }
                      disabled={formDisabled}
                      autoComplete="new-password"
                      className="h-full min-w-0 flex-1 bg-transparent font-mono text-sm text-(--text-primary) outline-none disabled:cursor-not-allowed"
                    />
                  </div>
                  <p className="mt-1 text-xs text-(--text-muted)">
                    {account.hasSecretKey && account.secretKeyPreview
                      ? `Saved ${account.secretKeyPreview}`
                      : isDigitalsquarePreset
                        ? "Required by Digitalsquare (encrypted at rest)."
                        : "Optional. Used only when your provider requires it."}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="sms-sender"
                  className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                >
                  {isDigitalsquarePreset
                    ? "Sender ID / Caller ID *"
                    : "Sender ID (optional)"}
                </label>
                <input
                  id="sms-sender"
                  type="text"
                  value={senderId}
                  onChange={(event) => setSenderId(event.target.value)}
                  placeholder={
                    isDigitalsquarePreset
                      ? "e.g. approved Caller ID (8801... or masking)"
                      : "e.g. DZKOM"
                  }
                  disabled={formDisabled}
                  className={inputClass}
                />
              </div>

              {showTechnicalFields && (
                <div className="space-y-4 border-t border-(--border-light) pt-4">
                  <div>
                    <label
                      htmlFor="sms-endpoint"
                      className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                    >
                      Endpoint URL
                    </label>
                    <div className="flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3">
                      <Globe className="mr-2 size-3.5 shrink-0 text-(--text-muted)" />
                      <input
                        id="sms-endpoint"
                        type="url"
                        value={endpointUrl}
                        onChange={(event) => {
                          setEndpointUrl(event.target.value)
                          setEndpointError(null)
                        }}
                        placeholder="https://api.provider.com/sms/send"
                        disabled={formDisabled}
                        className="h-full min-w-0 flex-1 bg-transparent text-sm text-(--text-primary) outline-none disabled:cursor-not-allowed"
                      />
                    </div>
                    {endpointError ? (
                      <p className="mt-1 text-xs font-medium text-(--status-cancelled-text)">
                        {endpointError}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-(--text-muted)">
                        Public endpoints only. Private, loopback, localhost and
                        internal hosts are rejected.
                      </p>
                    )}
                  </div>

                  <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-(--text-primary)">
                          Allow HTTP (unencrypted)
                        </p>
                        <p className="mt-0.5 text-xs text-(--text-muted)">
                          Use only for providers that do not support HTTPS.
                        </p>
                      </div>
                      <FormToggle
                        checked={requestConfig.allowHttp}
                        disabled={formDisabled}
                        onChange={(next) => {
                          updateConfig({ allowHttp: next })
                          setEndpointError(null)
                        }}
                        aria-label="Allow HTTP endpoint"
                      />
                    </div>
                    {showHttpWarning && (
                      <p className="mt-2 rounded border border-(--status-pending-text) bg-(--status-pending-bg) px-2.5 py-2 text-xs text-(--status-pending-text)">
                        Prefer HTTPS if your provider supports it. HTTP sends
                        credentials without TLS.
                      </p>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <span className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                        Auth Mode
                      </span>
                      <div className="grid grid-cols-1 gap-2">
                        {(["bearer", "x-api-key", "payload"] as const).map(
                          (option) => {
                            const selected = authHeader === option
                            return (
                              <button
                                key={option}
                                type="button"
                                disabled={formDisabled}
                                onClick={() => setAuthHeader(option)}
                                aria-pressed={selected}
                                className={`h-9 rounded-md border px-3 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                  selected
                                    ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
                                    : "border-(--border-light) bg-(--bg-app) text-(--text-muted) hover:bg-(--bg-surface-hover)"
                                }`}
                              >
                                {authHeaderLabel(option)}
                              </button>
                            )
                          }
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="sms-method-format"
                          className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                        >
                          HTTP Method &amp; Format
                        </label>
                        <select
                          id="sms-method-format"
                          value={methodFormat}
                          disabled={formDisabled}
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
                          <option value="post-json">POST (JSON)</option>
                          <option value="post-form">POST (Form)</option>
                          <option value="get-query">GET (Query)</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="sms-phone-format"
                          className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                        >
                          Mobile Number Format
                        </label>
                        <select
                          id="sms-phone-format"
                          value={requestConfig.phoneFormat}
                          disabled={formDisabled}
                          onChange={(event) =>
                            updateConfig({
                              phoneFormat: event.target
                                .value as SmsGatewayRequestConfig["phoneFormat"],
                            })
                          }
                          className={inputClass}
                        >
                          <option value="local">01XXXXXXXXX</option>
                          <option value="880">8801XXXXXXXXX</option>
                          <option value="plus880">+8801XXXXXXXXX</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md border border-(--border-light)">
                    <button
                      type="button"
                      onClick={() => setMappingOpen((open) => !open)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                      aria-expanded={mappingOpen}
                    >
                      <div>
                        <p className="text-sm font-semibold text-(--text-primary)">
                          Payload &amp; Response Mapping
                        </p>
                        <p className="text-xs text-(--text-muted)">
                          Match provider parameter names and success response
                          fields
                        </p>
                      </div>
                      <ChevronDown
                        className={`size-4 shrink-0 text-(--text-muted) transition-transform ${
                          mappingOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {mappingOpen && (
                      <div className="space-y-4 border-t border-(--border-light) p-4">
                        <div>
                          <p className="text-xs font-semibold text-(--text-primary)">
                            Parameter Keys
                          </p>
                          <p className="mt-0.5 text-xs text-(--text-muted)">
                            Leave empty to omit a field from the request.
                          </p>
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <label className="block">
                              <span className="mb-1 block text-xs text-(--text-muted)">
                                To (mobile number)
                              </span>
                              <input
                                value={requestConfig.fieldMap.to}
                                onChange={(e) =>
                                  updateFieldMap("to", e.target.value)
                                }
                                disabled={formDisabled}
                                className={smallInputClass}
                                placeholder="to"
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs text-(--text-muted)">
                                Message
                              </span>
                              <input
                                value={requestConfig.fieldMap.message}
                                onChange={(e) =>
                                  updateFieldMap("message", e.target.value)
                                }
                                disabled={formDisabled}
                                className={smallInputClass}
                                placeholder="message"
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs text-(--text-muted)">
                                Sender ID
                              </span>
                              <input
                                value={requestConfig.fieldMap.senderId}
                                onChange={(e) =>
                                  updateFieldMap("senderId", e.target.value)
                                }
                                disabled={formDisabled}
                                className={smallInputClass}
                                placeholder="sender_id"
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs text-(--text-muted)">
                                API Key
                              </span>
                              <input
                                value={requestConfig.fieldMap.apiKey}
                                onChange={(e) =>
                                  updateFieldMap("apiKey", e.target.value)
                                }
                                disabled={formDisabled}
                                className={smallInputClass}
                                placeholder="api_key"
                              />
                            </label>
                            <label className="block sm:col-span-2">
                              <span className="mb-1 block text-xs text-(--text-muted)">
                                Secret Key
                              </span>
                              <input
                                value={requestConfig.fieldMap.secretKey}
                                onChange={(e) =>
                                  updateFieldMap("secretKey", e.target.value)
                                }
                                disabled={formDisabled}
                                className={smallInputClass}
                                placeholder="secret_key"
                              />
                            </label>
                          </div>
                        </div>

                        <div className="border-t border-(--border-light) pt-4">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-semibold text-(--text-primary)">
                                Extra Static Params
                              </p>
                              <p className="mt-0.5 text-xs text-(--text-muted)">
                                Add fixed key/value params (max 5).
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={addExtraParam}
                              disabled={
                                formDisabled ||
                                requestConfig.extraParams.length >= 5
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Plus className="size-3.5" />
                              Add param
                            </button>
                          </div>

                          {requestConfig.extraParams.length > 0 && (
                            <div className="mt-3 space-y-2">
                              {requestConfig.extraParams.map((param, index) => (
                                <div
                                  key={index}
                                  className="grid grid-cols-[1fr_1fr_auto] gap-2"
                                >
                                  <input
                                    value={param.key}
                                    onChange={(e) =>
                                      updateExtraParam(
                                        index,
                                        "key",
                                        e.target.value
                                      )
                                    }
                                    disabled={formDisabled}
                                    className={smallInputClass}
                                    placeholder="Key"
                                    aria-label={`Extra param ${index + 1} key`}
                                  />
                                  <input
                                    value={param.value}
                                    onChange={(e) =>
                                      updateExtraParam(
                                        index,
                                        "value",
                                        e.target.value
                                      )
                                    }
                                    disabled={formDisabled}
                                    className={smallInputClass}
                                    placeholder="Value"
                                    aria-label={`Extra param ${index + 1} value`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeExtraParam(index)}
                                    disabled={formDisabled}
                                    aria-label={`Remove extra param ${index + 1}`}
                                    className="inline-flex size-9 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--status-cancelled-text) disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="border-t border-(--border-light) pt-4">
                          <p className="text-xs font-semibold text-(--text-primary)">
                            Optional Response Success Check
                          </p>
                          <p className="mt-0.5 text-xs text-(--text-muted)">
                            If set, a 200 response is treated as success only
                            when the JSON field matches the expected value.
                          </p>
                          <div className="mt-3 grid gap-3 sm:grid-cols-3">
                            <label className="block">
                              <span className="mb-1 block text-xs text-(--text-muted)">
                                Status Field Path
                              </span>
                              <input
                                value={requestConfig.successCheck.statusField}
                                onChange={(e) =>
                                  updateSuccessCheck(
                                    "statusField",
                                    e.target.value
                                  )
                                }
                                disabled={formDisabled}
                                className={smallInputClass}
                                placeholder="status"
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs text-(--text-muted)">
                                Success Value
                              </span>
                              <input
                                value={requestConfig.successCheck.successValue}
                                onChange={(e) =>
                                  updateSuccessCheck(
                                    "successValue",
                                    e.target.value
                                  )
                                }
                                disabled={formDisabled}
                                className={smallInputClass}
                                placeholder="0"
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-xs text-(--text-muted)">
                                Error Field Path
                              </span>
                              <input
                                value={requestConfig.successCheck.errorField}
                                onChange={(e) =>
                                  updateSuccessCheck(
                                    "errorField",
                                    e.target.value
                                  )
                                }
                                disabled={formDisabled}
                                className={smallInputClass}
                                placeholder="message"
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="sms-webhook"
                  className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                >
                  DLR Webhook URL
                </label>
                <div className="flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3">
                  <input
                    id="sms-webhook"
                    type="text"
                    readOnly
                    value={webhookUrl}
                    className="h-full min-w-0 flex-1 bg-transparent font-mono text-xs text-(--text-muted) outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyWebhook}
                    className="inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
                  >
                    {copiedWebhook ? (
                      <Check className="size-3" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    {copiedWebhook ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              {canUpdate && !isLocked && (
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={updateMutation.isPending}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {updateMutation.isPending ? "Saving…" : "Save Credentials"}
                  </button>
                </div>
              )}

              {isLocked && (
                <p className="flex items-center gap-1.5 rounded-md border border-(--status-pending-text) bg-(--status-pending-bg) px-3 py-2 text-xs text-(--status-pending-text)">
                  <Lock className="size-3.5" />
                  Credential changes are disabled while this gateway is locked
                  by platform administration.
                </p>
              )}
            </form>

            <aside className="space-y-4">
              <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
                <div className="flex items-center justify-between border-b border-(--border-light) pb-3">
                  <span className="text-xs font-semibold text-(--text-primary)">
                    Gateway Status &amp; Test SMS
                  </span>
                  <StatusBadge
                    variant={statusMeta.variant}
                    label={statusMeta.label}
                  />
                </div>

                <dl className="space-y-2 pt-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-(--text-muted)">Endpoint</dt>
                    <dd className="max-w-[180px] truncate font-mono text-(--text-primary)">
                      {account.endpointUrl ?? "Not configured"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-(--text-muted)">Auth mode</dt>
                    <dd className="text-(--text-primary)">
                      {authHeaderLabel(account.authHeader)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-(--text-muted)">Method</dt>
                    <dd className="text-(--text-primary)">
                      {account.requestConfig.httpMethod === "GET"
                        ? "GET (Query)"
                        : account.requestConfig.contentType === "form"
                          ? "POST (Form)"
                          : "POST (JSON)"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-(--text-muted)">Last tested</dt>
                    <dd className="text-(--text-primary)">
                      {formatTestedAt(account.testedAt)}
                    </dd>
                  </div>
                </dl>

                {account.statusMessage && (
                  <p className="mt-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-2.5 py-2 text-xs leading-relaxed text-(--status-cancelled-text)">
                    {account.statusMessage}
                  </p>
                )}

                <div className="mt-4 space-y-3 border-t border-(--border-light) pt-3">
                  <div className="flex items-center gap-2">
                    <Smartphone className="size-4 text-(--text-muted)" />
                    <h3 className="text-xs font-semibold text-(--text-primary)">
                      Send Test Message
                    </h3>
                  </div>

                  <div>
                    <label
                      htmlFor="test-mobile"
                      className="mb-1 block text-xs font-semibold text-(--text-muted) uppercase"
                    >
                      Test Mobile Number
                    </label>
                    <input
                      id="test-mobile"
                      type="tel"
                      value={testMobile}
                      onChange={(event) => setTestMobile(event.target.value)}
                      placeholder="01XXXXXXXXX"
                      disabled={!canUpdate}
                      className={`${inputClass} h-8`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="test-message"
                      className="mb-1 block text-xs font-semibold text-(--text-muted) uppercase"
                    >
                      Message
                    </label>
                    <textarea
                      id="test-message"
                      rows={3}
                      maxLength={320}
                      value={testMessage}
                      onChange={(event) => setTestMessage(event.target.value)}
                      disabled={!canUpdate}
                      className="w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary) transition-colors outline-none placeholder:text-(--text-muted) focus:border-(--primary) disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={
                      !canUpdate ||
                      !isConfigured ||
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

                  {!canUpdate ? (
                    <p className="text-xs text-(--text-muted)">
                      You need settings update permission to test the gateway.
                    </p>
                  ) : !isConfigured ? (
                    <p className="text-xs text-(--text-muted)">
                      Save Endpoint URL &amp; API Key first to send a test SMS.
                    </p>
                  ) : null}

                  {lastTestResult && (
                    <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                      <p className="text-xs font-semibold text-(--text-primary)">
                        Last Test Diagnostics
                      </p>
                      <dl className="mt-2 space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <dt className="shrink-0 text-(--text-muted)">
                            Result
                          </dt>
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
                          <dt className="shrink-0 text-(--text-muted)">
                            Message
                          </dt>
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
              </div>

              {canDelete && !isLocked && hasSavedData && (
                <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Disconnect Gateway
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">
                    Permanently clears the endpoint URL, API key, secret key,
                    sender ID, and request config.
                  </p>
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(true)}
                    className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) text-xs font-medium text-(--status-cancelled-text) transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Disconnect Credentials
                  </button>
                </div>
              )}

              {isLocked && (
                <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-3 text-xs leading-relaxed text-(--text-muted)">
                  Locked gateways can still be enabled, disabled and tested.
                  Only credential changes and disconnects are blocked.
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      <ConfirmationDialog
        open={confirmDisconnect}
        title="Disconnect SMS gateway?"
        description="This permanently clears the endpoint URL, API key, secret key, sender ID, and request config. You will need to re-enter them before sending SMS again."
        confirmLabel="Disconnect"
        variant="danger"
        icon={Lock}
        isPending={disconnectMutation.isPending}
        onCancel={() => setConfirmDisconnect(false)}
        onConfirm={handleDisconnect}
      />
    </div>
  )
}
