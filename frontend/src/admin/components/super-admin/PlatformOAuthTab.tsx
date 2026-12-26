import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Copy, Globe, KeyRound, Link2, PlugZap } from "lucide-react"
import { ApiError } from "../../api/client"
import { platformOAuthApi } from "../../api/platformOAuthApi"
import { ConfirmationDialog } from "../common/ConfirmationDialog"
import { ErrorState } from "../common/ErrorState"
import { InlineNotice } from "../common/InlineNotice"
import { LoadingState } from "../common/LoadingState"
import { StatusBadge } from "../common/StatusBadge"
import { FormField, FormRow } from "../settings/SettingsField"
import { SettingsCard } from "../settings/SettingsLayout"
import { getErrorMessage } from "../../lib/errors"
import type {
  OAuthProviderKey,
  PlatformOAuthConfig,
  UpdatePlatformOAuthConfigInput,
} from "../../types/platformOAuth"

const QUERY_KEY = ["admin", "super", "oauth-config"] as const

const copyButtonClass =
  "inline-flex h-6 items-center gap-1 rounded border border-(--border-light) bg-(--bg-surface) px-2 text-[11px] font-medium text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"

type OAuthDraft = {
  publicBaseUrl?: string
  metaEnabled?: boolean
  metaAppId?: string | null
  metaAppSecret?: string
  metaGraphVersion?: string
  tiktokEnabled?: boolean
  tiktokClientKey?: string | null
  tiktokClientSecret?: string
  tiktokScopes?: string
}

type FieldErrors = Record<string, string>

function normalizePublicOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, "")
  if (trimmed === "") return null

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }

  if (parsed.protocol !== "https:") {
    if (import.meta.env.PROD || parsed.protocol !== "http:") return null
  }
  if (parsed.username !== "" || parsed.password !== "") return null
  if (parsed.search !== "" || parsed.hash !== "") return null
  if (parsed.pathname !== "" && parsed.pathname !== "/") return null
  if (parsed.hostname === "") return null

  return `${parsed.protocol}//${parsed.host}`
}

function validateOrigin(raw: string, errors: FieldErrors): boolean {
  const trimmed = raw.trim()
  if (trimmed.length > 255) {
    errors.publicBaseUrl = "Public base URL must be 255 characters or fewer"
    return false
  }
  if (trimmed !== "" && normalizePublicOrigin(trimmed) === null) {
    errors.publicBaseUrl =
      "Public base URL must be a valid origin without path, query, hash, or userinfo (HTTPS required in production)"
    return false
  }
  return true
}

function validateMeta(
  draft: OAuthDraft,
  config: PlatformOAuthConfig,
  errors: FieldErrors,
): boolean {
  const appId = draft.metaAppId ?? config.metaAppId ?? ""
  const appIdTrimmed = appId.trim()
  if (appIdTrimmed.length > 120) {
    errors.metaAppId = "Value must be 120 characters or fewer"
  }

  const secret = draft.metaAppSecret ?? ""
  if (secret.length > 500) {
    errors.metaAppSecret = "Secret must be 500 characters or fewer"
  }

  const version = draft.metaGraphVersion ?? config.metaGraphVersion
  const versionTrimmed = version.trim()
  if (versionTrimmed.length > 20 || !/^v\d+\.\d+$/.test(versionTrimmed)) {
    errors.metaGraphVersion = "Graph version must look like v21.0"
  }

  const enabled = draft.metaEnabled ?? config.metaEnabled
  if (
    enabled &&
    (appIdTrimmed === "" || (secret === "" && !config.hasMetaAppSecret))
  ) {
    errors.metaEnabled =
      "Configure the Meta App ID and App Secret before enabling Meta OAuth."
  }

  return Object.keys(errors).length === 0
}

function validateTiktok(
  draft: OAuthDraft,
  config: PlatformOAuthConfig,
  errors: FieldErrors,
): boolean {
  const clientKey = draft.tiktokClientKey ?? config.tiktokClientKey ?? ""
  const clientKeyTrimmed = clientKey.trim()
  if (clientKeyTrimmed.length > 120) {
    errors.tiktokClientKey = "Value must be 120 characters or fewer"
  }

  const secret = draft.tiktokClientSecret ?? ""
  if (secret.length > 500) {
    errors.tiktokClientSecret = "Secret must be 500 characters or fewer"
  }

  const scopes = draft.tiktokScopes ?? config.tiktokScopes
  if (scopes.trim().length > 255) {
    errors.tiktokScopes = "Scopes must be 255 characters or fewer"
  }

  const enabled = draft.tiktokEnabled ?? config.tiktokEnabled
  if (
    enabled &&
    (clientKeyTrimmed === "" || (secret === "" && !config.hasTiktokClientSecret))
  ) {
    errors.tiktokEnabled =
      "Configure the TikTok Client Key and Client Secret before enabling TikTok OAuth."
  }

  return Object.keys(errors).length === 0
}

function applyServerErrors(error: unknown, setErrors: (errors: FieldErrors) => void, setNotice: (message: string) => void) {
  if (error instanceof ApiError && error.fieldErrors) {
    setErrors(error.fieldErrors)
    setNotice("Please fix the highlighted fields and try again.")
    return
  }
  setNotice(getErrorMessage(error, "Could not save OAuth configuration."))
}

export default function PlatformOAuthTab() {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<OAuthDraft | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [notice, setNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [providerToDisconnect, setProviderToDisconnect] =
    useState<OAuthProviderKey | null>(null)
  const [disconnectError, setDisconnectError] = useState<string | null>(null)

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: ({ signal }) => platformOAuthApi.get(signal),
    gcTime: 5 * 60 * 1000,
  })

  const updateMutation = useMutation({
    mutationFn: (input: UpdatePlatformOAuthConfigInput) =>
      platformOAuthApi.update(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(QUERY_KEY, updated)
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
      setDraft(null)
      setFieldErrors({})
      setNotice({ variant: "success", message: "OAuth configuration saved." })
    },
  })

  const disconnectMutation = useMutation({
    mutationFn: (provider: OAuthProviderKey) =>
      platformOAuthApi.disconnect(provider),
    onSuccess: (updated, provider) => {
      queryClient.setQueryData(QUERY_KEY, updated)
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
      setDraft(null)
      setFieldErrors({})
      setProviderToDisconnect(null)
      setDisconnectError(null)
      const label = provider === "meta" ? "Meta" : "TikTok"
      setNotice({
        variant: "success",
        message: `${label} app credentials cleared.`,
      })
    },
    onError: (error) =>
      setDisconnectError(getErrorMessage(error, "Could not disconnect provider.")),
  })

  const config = query.data

  function setField<K extends keyof OAuthDraft>(key: K, value: OAuthDraft[K]) {
    setDraft((current) => ({ ...(current ?? {}), [key]: value }))
    setFieldErrors({})
    setNotice(null)
  }

  function clearDraftField(key: keyof OAuthDraft) {
    setDraft((current) => {
      if (!current) return null
      const next: OAuthDraft = { ...current }
      delete next[key]
      return Object.keys(next).length > 0 ? next : null
    })
    setFieldErrors({})
  }

  function handleCopy(field: string, value: string) {
    void navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopiedField(field)
      })
      .catch(() => {
        setNotice({
          variant: "error",
          message: "Could not copy to clipboard.",
        })
      })
  }

  function saveBaseUrl() {
    if (!config) return
    setNotice(null)
    setFieldErrors({})
    const raw = draft?.publicBaseUrl ?? config.publicBaseUrl ?? ""
    const errors: FieldErrors = {}
    if (!validateOrigin(raw, errors)) {
      setFieldErrors(errors)
      return
    }
    const payload: UpdatePlatformOAuthConfigInput = {
      publicBaseUrl: raw.trim(),
    }
    updateMutation.mutate(payload, {
      onError: (error) => applyServerErrors(error, setFieldErrors, (message) =>
        setNotice({ variant: "error", message }),
      ),
    })
  }

  function saveMeta() {
    if (!config) return
    setNotice(null)
    setFieldErrors({})
    const errors: FieldErrors = {}
    if (!validateMeta(draft ?? {}, config, errors)) {
      setFieldErrors(errors)
      return
    }
    const payload: UpdatePlatformOAuthConfigInput = {
      metaEnabled: draft?.metaEnabled ?? config.metaEnabled,
      metaAppId: (draft?.metaAppId ?? config.metaAppId ?? "").trim(),
      metaGraphVersion: (draft?.metaGraphVersion ?? config.metaGraphVersion).trim(),
    }
    if (draft?.metaAppSecret !== undefined) {
      payload.metaAppSecret = draft.metaAppSecret
    }
    updateMutation.mutate(payload, {
      onSuccess: () => clearDraftField("metaAppSecret"),
      onError: (error) => applyServerErrors(error, setFieldErrors, (message) =>
        setNotice({ variant: "error", message }),
      ),
    })
  }

  function saveTiktok() {
    if (!config) return
    setNotice(null)
    setFieldErrors({})
    const errors: FieldErrors = {}
    if (!validateTiktok(draft ?? {}, config, errors)) {
      setFieldErrors(errors)
      return
    }
    const payload: UpdatePlatformOAuthConfigInput = {
      tiktokEnabled: draft?.tiktokEnabled ?? config.tiktokEnabled,
      tiktokClientKey: (draft?.tiktokClientKey ?? config.tiktokClientKey ?? "").trim(),
      tiktokScopes: (draft?.tiktokScopes ?? config.tiktokScopes).trim(),
    }
    if (draft?.tiktokClientSecret !== undefined) {
      payload.tiktokClientSecret = draft.tiktokClientSecret
    }
    updateMutation.mutate(payload, {
      onSuccess: () => clearDraftField("tiktokClientSecret"),
      onError: (error) => applyServerErrors(error, setFieldErrors, (message) =>
        setNotice({ variant: "error", message }),
      ),
    })
  }

  function confirmDisconnect() {
    if (!providerToDisconnect) return
    setDisconnectError(null)
    disconnectMutation.mutate(providerToDisconnect)
  }

  if (query.isPending) {
    return (
      <LoadingState className="flex min-h-60 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-sm text-(--text-muted)">
        Loading OAuth app configuration…
      </LoadingState>
    )
  }

  if (query.isError || !config) {
    return (
      <ErrorState
        className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4 text-sm text-(--status-cancelled-text)"
        message={`Failed to load OAuth app configuration: ${getErrorMessage(query.error, "Unknown error")}`}
        onRetry={() => void query.refetch()}
        buttonClassName="mt-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
      />
    )
  }

  const publicBaseUrl = draft?.publicBaseUrl ?? config.publicBaseUrl ?? ""
  const metaEnabled = draft?.metaEnabled ?? config.metaEnabled
  const metaAppId = draft?.metaAppId ?? config.metaAppId ?? ""
  const metaAppSecret = draft?.metaAppSecret ?? ""
  const metaGraphVersion = draft?.metaGraphVersion ?? config.metaGraphVersion
  const tiktokEnabled = draft?.tiktokEnabled ?? config.tiktokEnabled
  const tiktokClientKey = draft?.tiktokClientKey ?? config.tiktokClientKey ?? ""
  const tiktokClientSecret = draft?.tiktokClientSecret ?? ""
  const tiktokScopes = draft?.tiktokScopes ?? config.tiktokScopes

  const disconnectLabel =
    providerToDisconnect === "meta" ? "Meta App" : "TikTok App"

  return (
    <div className="space-y-4">
      {notice && (
        <InlineNotice
          message={notice.message}
          variant={notice.variant}
          ariaLive={notice.variant === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => setNotice(null)}
          className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
            notice.variant === "success"
              ? "border-(--status-delivered-text) bg-(--status-delivered-bg) text-(--status-delivered-text)"
              : "border-(--status-cancelled-text) bg-(--status-cancelled-bg) text-(--status-cancelled-text)"
          }`}
        />
      )}

      <SettingsCard
        title="Redirect Base URL"
        description="Public origin used to build the OAuth callback URLs. Leave blank to use the default platform origin."
        badge={<Globe className="size-4 text-(--text-muted)" aria-hidden="true" />}
      >
        <FormField
          label="Public base URL"
          placeholder="https://dzkom.demo-bd.com"
          icon={<Link2 className="size-4" />}
          error={fieldErrors.publicBaseUrl}
          help="Origin only (no path, query or hash). HTTPS is required in production."
          value={publicBaseUrl}
          onChange={(event) => setField("publicBaseUrl", event.target.value)}
        />

        <FormRow>
          <FormField
            label="Meta callback URL"
            readOnly
            value={config.metaCallbackUrl}
            className="font-mono text-xs tabular-nums"
            rightSlot={
              <button
                type="button"
                onClick={() => handleCopy("metaCallbackUrl", config.metaCallbackUrl)}
                aria-label="Copy Meta callback URL"
                className={copyButtonClass}
              >
                {copiedField === "metaCallbackUrl" ? (
                  <Check className="size-3" />
                ) : (
                  <Copy className="size-3" />
                )}
                {copiedField === "metaCallbackUrl" ? "Copied" : "Copy"}
              </button>
            }
          />
          <FormField
            label="TikTok callback URL"
            readOnly
            value={config.tiktokCallbackUrl}
            className="font-mono text-xs tabular-nums"
            rightSlot={
              <button
                type="button"
                onClick={() => handleCopy("tiktokCallbackUrl", config.tiktokCallbackUrl)}
                aria-label="Copy TikTok callback URL"
                className={copyButtonClass}
              >
                {copiedField === "tiktokCallbackUrl" ? (
                  <Check className="size-3" />
                ) : (
                  <Copy className="size-3" />
                )}
                {copiedField === "tiktokCallbackUrl" ? "Copied" : "Copy"}
              </button>
            }
          />
        </FormRow>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={saveBaseUrl}
            disabled={updateMutation.isPending}
            className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updateMutation.isPending ? "Saving…" : "Save base URL"}
          </button>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Meta App"
        description="Meta Ads, Messenger, Instagram & WhatsApp one-click OAuth credentials."
        badge={
          <StatusBadge
            variant={config.metaConfigured ? "success" : "inactive"}
            label={config.metaConfigured ? "Configured" : "Not configured"}
          />
        }
      >
        <label className="flex items-center gap-2 text-xs font-medium text-(--text-primary)">
          <input
            type="checkbox"
            checked={metaEnabled}
            onChange={(event) => setField("metaEnabled", event.target.checked)}
            className="size-4 accent-(--primary)"
          />
          Enable Meta OAuth for shops
        </label>
        {fieldErrors.metaEnabled ? (
          <p className="text-xs text-(--status-cancelled-text)">
            {fieldErrors.metaEnabled}
          </p>
        ) : null}

        <FormRow>
          <FormField
            label="Meta App ID"
            placeholder="1234567890"
            value={metaAppId}
            onChange={(event) => setField("metaAppId", event.target.value)}
            error={fieldErrors.metaAppId}
          />
          <FormField
            label="App Secret"
            type="password"
            autoComplete="new-password"
            placeholder={
              config.hasMetaAppSecret
                ? `Saved: ${config.metaAppSecretPreview} (leave blank to keep)`
                : "Enter Meta App Secret"
            }
            value={metaAppSecret}
            onChange={(event) => setField("metaAppSecret", event.target.value)}
            error={fieldErrors.metaAppSecret}
            help={
              config.hasMetaAppSecret
                ? `Current secret: ${config.metaAppSecretPreview}. Leave blank to preserve it.`
                : undefined
            }
          />
        </FormRow>

        <FormField
          label="Graph API version"
          placeholder="v21.0"
          value={metaGraphVersion}
          onChange={(event) => setField("metaGraphVersion", event.target.value)}
          error={fieldErrors.metaGraphVersion}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border-light) pt-4">
          <button
            type="button"
            disabled={!config.hasMetaAppSecret && !metaEnabled}
            onClick={() => {
              setDisconnectError(null)
              setProviderToDisconnect("meta")
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlugZap className="size-3.5" aria-hidden="true" />
            Disconnect Meta App
          </button>
          <button
            type="button"
            onClick={saveMeta}
            disabled={updateMutation.isPending}
            className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updateMutation.isPending ? "Saving…" : "Save Meta App"}
          </button>
        </div>
      </SettingsCard>

      <SettingsCard
        title="TikTok App"
        description="TikTok one-click OAuth credentials for Automation Inbox."
        badge={
          <StatusBadge
            variant={config.tiktokConfigured ? "success" : "inactive"}
            label={config.tiktokConfigured ? "Configured" : "Not configured"}
          />
        }
      >
        <label className="flex items-center gap-2 text-xs font-medium text-(--text-primary)">
          <input
            type="checkbox"
            checked={tiktokEnabled}
            onChange={(event) => setField("tiktokEnabled", event.target.checked)}
            className="size-4 accent-(--primary)"
          />
          Enable TikTok OAuth for shops
        </label>
        {fieldErrors.tiktokEnabled ? (
          <p className="text-xs text-(--status-cancelled-text)">
            {fieldErrors.tiktokEnabled}
          </p>
        ) : null}

        <FormRow>
          <FormField
            label="Client Key"
            placeholder="tt-client-key"
            value={tiktokClientKey}
            onChange={(event) => setField("tiktokClientKey", event.target.value)}
            error={fieldErrors.tiktokClientKey}
          />
          <FormField
            label="Client Secret"
            type="password"
            autoComplete="new-password"
            placeholder={
              config.hasTiktokClientSecret
                ? `Saved: ${config.tiktokClientSecretPreview} (leave blank to keep)`
                : "Enter TikTok Client Secret"
            }
            value={tiktokClientSecret}
            onChange={(event) => setField("tiktokClientSecret", event.target.value)}
            error={fieldErrors.tiktokClientSecret}
            help={
              config.hasTiktokClientSecret
                ? `Current secret: ${config.tiktokClientSecretPreview}. Leave blank to preserve it.`
                : undefined
            }
          />
        </FormRow>

        <FormField
          label="Scopes"
          placeholder="user.info.basic"
          icon={<KeyRound className="size-4" />}
          value={tiktokScopes}
          onChange={(event) => setField("tiktokScopes", event.target.value)}
          error={fieldErrors.tiktokScopes}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border-light) pt-4">
          <button
            type="button"
            disabled={!config.hasTiktokClientSecret && !tiktokEnabled}
            onClick={() => {
              setDisconnectError(null)
              setProviderToDisconnect("tiktok")
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlugZap className="size-3.5" aria-hidden="true" />
            Disconnect TikTok App
          </button>
          <button
            type="button"
            onClick={saveTiktok}
            disabled={updateMutation.isPending}
            className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updateMutation.isPending ? "Saving…" : "Save TikTok App"}
          </button>
        </div>
      </SettingsCard>

      <ConfirmationDialog
        open={providerToDisconnect !== null}
        title={`Disconnect ${disconnectLabel}?`}
        description={
          <span>
            This clears the saved credentials and disables one-click OAuth for
            this provider across all shops. Existing shop connections stay intact.
          </span>
        }
        confirmLabel="Disconnect app"
        cancelLabel="Keep credentials"
        variant="danger"
        icon={PlugZap}
        isPending={disconnectMutation.isPending}
        errorMessage={disconnectError}
        onCancel={() => {
          setProviderToDisconnect(null)
          setDisconnectError(null)
        }}
        onConfirm={confirmDisconnect}
      />
    </div>
  )
}
