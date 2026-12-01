import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router"
import {
  ArrowLeft,
  Check,
  Copy,
  Globe,
  Key,
  Lock,
  Send,
  Smartphone,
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
  SmsGatewayStatus,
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

function formattingAuthHeader(value: SmsGatewayAuthHeader): string {
  return value === "x-api-key" ? "X-API-Key" : "Bearer Token"
}

function formatTestedAt(value: string | null): string {
  if (!value) return "Never tested"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "Never tested" : date.toLocaleString()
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
    account?.endpointUrl || account?.hasApiKey || account?.senderId
  )
  const statusMeta =
    STATUS_META[account?.status ?? "not_connected"] ?? STATUS_META.not_connected

  const [endpointUrl, setEndpointUrl] = useState("")
  const [apiKey, setApiKey] = useState("")
  const [senderId, setSenderId] = useState("")
  const [authHeader, setAuthHeader] = useState<SmsGatewayAuthHeader>("bearer")
  const [endpointError, setEndpointError] = useState<string | null>(null)

  const [testMobile, setTestMobile] = useState("")
  const [testMessage, setTestMessage] = useState(
    "Power Zenox SMS gateway test message."
  )

  const [notice, setNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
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
    setApiKey("")
  }, [account])

  useEffect(() => {
    setLockedNoticeHidden(false)
  }, [isLocked])

  const webhookUrl = `${window.location.origin}/api/sms/webhook`
  const formDisabled = !canUpdate || isLocked

  function handleCopyWebhook() {
    void navigator.clipboard.writeText(webhookUrl)
    setCopiedWebhook(true)
    window.setTimeout(() => setCopiedWebhook(false), 1500)
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault()
    if (!canUpdate) return

    const trimmedEndpoint = endpointUrl.trim()
    if (trimmedEndpoint !== "" && !/^https:\/\/\S+$/i.test(trimmedEndpoint)) {
      setEndpointError("Enter a valid HTTPS endpoint URL")
      return
    }
    setEndpointError(null)
    setNotice(null)

    updateMutation.mutate(
      {
        endpointUrl: trimmedEndpoint === "" ? null : trimmedEndpoint,
        senderId: senderId.trim() === "" ? null : senderId.trim(),
        authHeader,
        ...(apiKey.length > 0 && { apiKey }),
      },
      {
        onSuccess: (saved) => {
          setEndpointUrl(saved.endpointUrl ?? "")
          setSenderId(saved.senderId ?? "")
          setAuthHeader(saved.authHeader)
          setApiKey("")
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

    testMutation.mutate(
      {
        mobile: testMobile.trim(),
        ...(testMessage.trim() !== "" && { message: testMessage.trim() }),
      },
      {
        onSuccess: (result) => {
          setNotice({
            variant: result.ok ? "success" : "error",
            message: result.message,
          })
        },
        onError: (error) => {
          setNotice({
            variant: "error",
            message: getErrorMessage(error, "Could not send the test SMS."),
          })
        },
      }
    )
  }

  function handleDisconnect() {
    disconnectMutation.mutate(undefined, {
      onSuccess: () => {
        setConfirmDisconnect(false)
        setEndpointUrl("")
        setSenderId("")
        setApiKey("")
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
              Custom HTTP REST gateway — credentials are encrypted with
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
              <span className="text-[11px] text-(--text-muted)">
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
          className={noticeClass(notice.variant)}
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
                    Custom HTTP REST SMS Gateway
                  </h2>
                  <p className="text-xs text-(--text-muted)">
                    POST JSON to your provider with an encrypted API key
                  </p>
                </div>
              </div>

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
                  <p className="mt-1 text-[11px] text-(--text-muted)">
                    Public HTTPS URLs only. Private, loopback and internal hosts
                    are rejected.
                  </p>
                )}
              </div>

              <div>
                <span className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  Auth Header
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(["bearer", "x-api-key"] as const).map((option) => {
                    const selected = authHeader === option
                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={formDisabled}
                        onClick={() => setAuthHeader(option)}
                        aria-pressed={selected}
                        className={`h-9 rounded-md border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                          selected
                            ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
                            : "border-(--border-light) bg-(--bg-app) text-(--text-muted) hover:bg-(--bg-surface-hover)"
                        }`}
                      >
                        {formattingAuthHeader(option)}
                      </button>
                    )
                  })}
                </div>
              </div>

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
                <p className="mt-1 text-[11px] text-(--text-muted)">
                  {account.hasApiKey && account.apiKeyPreview
                    ? `Saved ${account.apiKeyPreview}`
                    : "Write-only — the saved secret is never sent back to this page."}
                </p>
              </div>

              <div>
                <label
                  htmlFor="sms-sender"
                  className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                >
                  Sender ID (optional)
                </label>
                <input
                  id="sms-sender"
                  type="text"
                  value={senderId}
                  onChange={(event) => setSenderId(event.target.value)}
                  placeholder="e.g. PowerZenox"
                  disabled={formDisabled}
                  className={inputClass}
                />
              </div>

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
                    <dt className="text-(--text-muted)">Auth header</dt>
                    <dd className="text-(--text-primary)">
                      {formattingAuthHeader(account.authHeader)}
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
                  <p className="mt-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-2.5 py-2 text-[11px] leading-relaxed text-(--status-cancelled-text)">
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
                      className="mb-1 block text-[11px] font-semibold text-(--text-muted) uppercase"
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
                      className="mb-1 block text-[11px] font-semibold text-(--text-muted) uppercase"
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
                    <p className="text-[11px] text-(--text-muted)">
                      You need settings update permission to test the gateway.
                    </p>
                  ) : !isConfigured ? (
                    <p className="text-[11px] text-(--text-muted)">
                      Save Endpoint URL &amp; API Key first to send a test SMS.
                    </p>
                  ) : null}
                </div>
              </div>

              {canDelete && !isLocked && hasSavedData && (
                <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Disconnect Gateway
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-(--text-muted)">
                    Permanently clears the endpoint URL, API key and sender ID.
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
                <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-3 text-[11px] leading-relaxed text-(--text-muted)">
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
        description="This permanently clears the endpoint URL, API key and sender ID. You will need to re-enter them before sending SMS again."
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
