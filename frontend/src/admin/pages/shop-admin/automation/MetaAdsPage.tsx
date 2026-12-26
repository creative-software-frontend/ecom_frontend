import { useEffect, useState, type FormEvent } from "react"
import { useSearchParams } from "react-router"
import {
  ExternalLink,
  FlaskConical,
  Megaphone,
  RefreshCw,
  Settings2,
} from "lucide-react"
import { useAuth } from "../../../auth/AuthProvider"
import { DialogShell } from "../../../components/common/DialogShell"
import { EmptyState } from "../../../components/common/EmptyState"
import { ErrorState } from "../../../components/common/ErrorState"
import { InlineNotice } from "../../../components/common/InlineNotice"
import { StatusBadge } from "../../../components/common/StatusBadge"
import { OAuthAccountPickerModal } from "../../../components/automation/OAuthAccountPickerModal"
import { useDebouncedValue } from "../../../hooks/useDebouncedValue"
import {
  useConnectMetaAdsMutation,
  useCreateMetaCampaignMutation,
  useCreateMetaCreativeMutation,
  useCreateMetaExpenseMutation,
  useDeleteMetaCampaignMutation,
  useDeleteMetaCreativeMutation,
  useDeleteMetaExpenseMutation,
  useDisconnectMetaAdsMutation,
  useMetaAdsLimitsQuery,
  useMetaAdsSettingsQuery,
  useMetaAdsSummaryQuery,
  useMetaCampaignsQuery,
  useMetaCreativesQuery,
  useMetaExpensesQuery,
  useSyncAllMetaExpensesMutation,
  useSyncMetaAdsMutation,
  useSyncMetaExpenseMutation,
  useUpdateMetaAdsLimitsMutation,
  useUpdateMetaAdsSettingsMutation,
  useUpdateMetaCampaignStatusMutation,
} from "../../../hooks/useMetaAdsQuery"
import {
  useCompleteOAuthSessionMutation,
  useOAuthProvidersQuery,
  useOAuthSessionQuery,
  useStartOAuthMutation,
} from "../../../hooks/useAutomationOAuthQuery"
import { getErrorMessage } from "../../../lib/errors"
import { can } from "../../../lib/permissions"
import { relativeTime } from "../../../lib/formatTime"
import {
  META_AD_TABS,
  type MetaAdsTab,
  type MetaConnectInput,
  type MetaCreateCampaignInput,
  type MetaCreateCreativeInput,
  type MetaCreateExpenseInput,
  type MetaExpenseFilter,
  type MetaFormatFilter,
  type MetaUpdateLimitsInput,
  type MetaUpdateSettingsInput,
  type MetaVerdictFilter,
} from "../../../types/metaAds"
import { AccountLimitsTab } from "./meta-ads/AccountLimitsTab"
import { AdCreativesTab } from "./meta-ads/AdCreativesTab"
import { AdPerformanceTab } from "./meta-ads/AdPerformanceTab"
import { ExpensesTab } from "./meta-ads/ExpensesTab"
import { SettingsTab } from "./meta-ads/SettingsTab"
import { SummaryTab } from "./meta-ads/SummaryTab"

const inputClassName =
  "h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"

const OAUTH_NOT_CONFIGURED_NOTE =
  "Meta OAuth is not configured yet — ask Platform Admin to set up Meta App credentials, or use Manual setup (Preview)."

const PREVIEW_DISCLAIMER =
  "Manual preview mode: live Meta OAuth and Graph API sync are not connected yet. Data is stored in your shop's database."

const EMPTY_COUNTS = { all: 0, scale: 0, watch: 0, pause: 0 }
const EMPTY_CREATIVE_COUNTS = {
  all: 0,
  "Image 1:1": 0,
  "Reel 9:16": 0,
  Carousel: 0,
}
const EMPTY_EXPENSE_COUNTS = { all: 0, pending: 0, synced: 0 }
const EMPTY_EXPENSE_TOTALS = {
  totalUsd: "0.00",
  totalBdt: "0.00",
  pendingCount: 0,
  pendingBdt: "0.00",
  syncedCount: 0,
  syncedBdt: "0.00",
}

type ConnectValues = {
  accountName: string
  adAccountId: string
  usdRate: string
}

type ConnectMetaModalProps = {
  initial: ConnectValues
  isPending: boolean
  errorMessage: string | null
  onClose: () => void
  onConnected: (input: MetaConnectInput) => void
}

function isTab(value: string | null): value is MetaAdsTab {
  return META_AD_TABS.some((tab) => tab.key === value)
}

function ConnectMetaModal({
  initial,
  isPending,
  errorMessage,
  onClose,
  onConnected,
}: ConnectMetaModalProps) {
  const [accountName, setAccountName] = useState(initial.accountName)
  const [adAccountId, setAdAccountId] = useState(initial.adAccountId)
  const [usdRate, setUsdRate] = useState(initial.usdRate)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    const trimmedName = accountName.trim()
    const trimmedId = adAccountId.trim()
    const trimmedRate = usdRate.trim()

    if (!trimmedName) nextErrors.accountName = "Account name is required."
    else if (trimmedName.length > 150)
      nextErrors.accountName = "Account name must be 150 characters or fewer."
    if (!/^act_[A-Za-z0-9]+$/.test(trimmedId)) {
      nextErrors.adAccountId = "Use the format act_ followed by account digits."
    }
    if (trimmedRate) {
      if (!/^\d+(\.\d{1,4})?$/.test(trimmedRate)) {
        nextErrors.usdRate = "Enter a decimal rate with up to 4 decimal places."
      } else {
        const [whole, fraction = ""] = trimmedRate.split(".")
        const scaled = BigInt(whole + fraction.padEnd(4, "0").slice(0, 4))
        if (scaled === 0n || scaled > 100000000n) {
          nextErrors.usdRate = "Enter a rate greater than 0 and up to 10,000."
        }
      }
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const input: MetaConnectInput = {
      accountName: trimmedName,
      adAccountId: trimmedId,
    }
    if (trimmedRate) input.usdRate = trimmedRate
    onConnected(input)
  }

  return (
    <DialogShell
      title="Connect Meta Ad Account"
      subtitle={
        <p className="mt-0.5 text-xs text-(--text-muted)">
          Manual setup (Preview) — saved to your shop database. No live Meta
          OAuth or Graph API call is made.
        </p>
      }
      icon={<Megaphone className="size-4" />}
      titleId="connect-meta-ads-title"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="space-y-3 px-5 py-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-(--text-primary)">
              Ad Account Name *
            </span>
            <input
              type="text"
              value={accountName}
              onChange={(event) => setAccountName(event.target.value)}
              placeholder="e.g. DZKOM Demo Shop"
              className={inputClassName}
            />
            {errors.accountName ? (
              <span className="text-xs text-(--status-cancelled-text)">
                {errors.accountName}
              </span>
            ) : null}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-(--text-primary)">
              Ad Account ID *
            </span>
            <input
              type="text"
              value={adAccountId}
              onChange={(event) => setAdAccountId(event.target.value)}
              pattern="act_[A-Za-z0-9]+"
              title="Use the format act_ followed by account digits"
              placeholder="act_1234567890"
              className={inputClassName}
            />
            {errors.adAccountId ? (
              <span className="text-xs text-(--status-cancelled-text)">
                {errors.adAccountId}
              </span>
            ) : null}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-(--text-primary)">
              USD → BDT Rate (optional)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={usdRate}
              onChange={(event) => setUsdRate(event.target.value)}
              className={inputClassName}
            />
            <span className="block text-xs text-(--text-muted)">
              Used for Real CPA and BDT values across all tabs. Leave blank to
              keep the current rate.
            </span>
            {errors.usdRate ? (
              <span className="text-xs text-(--status-cancelled-text)">
                {errors.usdRate}
              </span>
            ) : null}
          </label>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 p-2 text-xs text-(--status-cancelled-text)"
            >
              {errorMessage}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:opacity-50"
          >
            {isPending ? "Connecting..." : "Connect account"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

export default function MetaAdsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get("tab")
  const activeTab: MetaAdsTab = isTab(tabParam) ? tabParam : "summary"
  const oauthSessionId = searchParams.get("oauthSession")
  const [oauthErrorNotice, setOauthErrorNotice] = useState<string | null>(
    () => searchParams.get("oauthError"),
  )
  const [oauthSuccessNotice, setOauthSuccessNotice] = useState<string | null>(null)
  const [oauthPickerError, setOauthPickerError] = useState<string | null>(null)
  const [oauthStartError, setOauthStartError] = useState<string | null>(null)

  useEffect(() => {
    if (!searchParams.has("oauthError")) return
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete("oauthError")
      return next
    }, { replace: true })
  }, [searchParams, setSearchParams])

  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canRead = can(user, "marketing", "read")
  const canCreate = can(user, "marketing", "create")
  const canUpdate = can(user, "marketing", "update")
  const canDelete = can(user, "marketing", "delete")
  const canSyncExpenses = canUpdate && can(user, "expenses", "create")

  const [campaignSearch, setCampaignSearch] = useState("")
  const debouncedCampaignSearch = useDebouncedValue(campaignSearch, 300)
  const [verdictFilter, setVerdictFilter] = useState<MetaVerdictFilter>("all")
  const [formatFilter, setFormatFilter] = useState<MetaFormatFilter>("all")
  const [expenseFilter, setExpenseFilter] = useState<MetaExpenseFilter>("all")

  const [isConnectOpen, setIsConnectOpen] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [settingsSaveError, setSettingsSaveError] = useState<string | null>(null)
  const [settingsSaveSuccess, setSettingsSaveSuccess] = useState(false)
  const [disconnectError, setDisconnectError] = useState<string | null>(null)
  const [limitsSaveError, setLimitsSaveError] = useState<string | null>(null)
  const [limitsSaveSuccess, setLimitsSaveSuccess] = useState(false)
  const [campaignCreateError, setCampaignCreateError] = useState<string | null>(null)
  const [campaignActionError, setCampaignActionError] = useState<string | null>(null)
  const [creativeCreateError, setCreativeCreateError] = useState<string | null>(null)
  const [creativeActionError, setCreativeActionError] = useState<string | null>(null)
  const [expenseCreateError, setExpenseCreateError] = useState<string | null>(null)
  const [expenseActionError, setExpenseActionError] = useState<string | null>(null)
  const [expenseActionNotice, setExpenseActionNotice] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)

  const summaryQuery = useMetaAdsSummaryQuery(canRead)
  const settingsQuery = useMetaAdsSettingsQuery(canRead)
  const oauthProvidersQuery = useOAuthProvidersQuery(canRead)
  const oauthSessionQuery = useOAuthSessionQuery(oauthSessionId, canRead)
  const startOAuthMutation = useStartOAuthMutation()
  const completeOAuthMutation = useCompleteOAuthSessionMutation()
  const metaOAuthConfigured = oauthProvidersQuery.data?.meta.configured ?? false
  const showCampaigns =
    activeTab === "performance" ||
    activeTab === "creatives" ||
    activeTab === "expenses"
  const limitsQuery = useMetaAdsLimitsQuery(canRead && activeTab === "limits")
  const campaignsQuery = useMetaCampaignsQuery(
    debouncedCampaignSearch,
    verdictFilter,
    canRead && showCampaigns,
  )
  const creativesQuery = useMetaCreativesQuery(
    formatFilter,
    canRead && activeTab === "creatives",
  )
  const expensesQuery = useMetaExpensesQuery(
    expenseFilter,
    canRead && activeTab === "expenses",
  )

  const connectMutation = useConnectMetaAdsMutation()
  const disconnectMutation = useDisconnectMetaAdsMutation()
  const syncMutation = useSyncMetaAdsMutation()
  const updateSettingsMutation = useUpdateMetaAdsSettingsMutation()
  const updateLimitsMutation = useUpdateMetaAdsLimitsMutation()
  const createCampaignMutation = useCreateMetaCampaignMutation()
  const updateCampaignStatusMutation = useUpdateMetaCampaignStatusMutation()
  const deleteCampaignMutation = useDeleteMetaCampaignMutation()
  const createCreativeMutation = useCreateMetaCreativeMutation()
  const deleteCreativeMutation = useDeleteMetaCreativeMutation()
  const createExpenseMutation = useCreateMetaExpenseMutation()
  const syncExpenseMutation = useSyncMetaExpenseMutation()
  const syncAllExpensesMutation = useSyncAllMetaExpensesMutation()
  const deleteExpenseMutation = useDeleteMetaExpenseMutation()

  const setTab = (tab: MetaAdsTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set("tab", tab)
      return next
    })
  }

  const clearOAuthSessionParam = () => {
    setSearchParams((prev) => {
      if (!prev.has("oauthSession")) return prev
      const next = new URLSearchParams(prev)
      next.delete("oauthSession")
      return next
    }, { replace: true })
  }

  const handleStartOAuth = () => {
    setOauthStartError(null)
    setOauthSuccessNotice(null)
    startOAuthMutation.mutate("meta_ads", {
      onSuccess: (result) => window.location.assign(result.authorizeUrl),
      onError: (error) =>
        setOauthStartError(getErrorMessage(error, "Could not start Meta OAuth.")),
    })
  }

  const handleCompleteOAuth = (sessionId: string, candidateId?: string) => {
    setOauthPickerError(null)
    completeOAuthMutation.mutate(
      { sessionId, candidateId },
      {
        onSuccess: (result) => {
          setOauthSuccessNotice(
            `Connected ${result.candidate.name} (${result.candidate.externalId}).`,
          )
          clearOAuthSessionParam()
        },
        onError: (error) =>
          setOauthPickerError(
            getErrorMessage(error, "Could not complete the OAuth connection."),
          ),
      },
    )
  }

  const settings = settingsQuery.data
  const summary = summaryQuery.data
  const connected = settings?.connected ?? summary?.connection.connected ?? false
  const accountName = settings?.accountName ?? summary?.connection.accountName ?? ""
  const adAccountId =
    settings?.adAccountId ?? summary?.connection.adAccountId ?? ""
  const usdRate = settings?.usdRate ?? summary?.usdRate ?? "122.0000"
  const lastSyncedAt =
    settings?.lastSyncedAt ?? summary?.connection.lastSyncedAt ?? null

  const openConnectModal = () => {
    setConnectError(null)
    setIsConnectOpen(true)
  }

  const closeConnectModal = () => {
    setConnectError(null)
    setIsConnectOpen(false)
  }

  const handleConnect = (input: MetaConnectInput) => {
    setConnectError(null)
    connectMutation.mutate(input, {
      onSuccess: () => {
        setIsConnectOpen(false)
        setSettingsSaveSuccess(false)
      },
      onError: (error) =>
        setConnectError(getErrorMessage(error, "Could not connect the ad account.")),
    })
  }

  const handleSaveSettings = (
    input: MetaUpdateSettingsInput,
    onDone?: () => void,
  ) => {
    setSettingsSaveError(null)
    setSettingsSaveSuccess(false)
    updateSettingsMutation.mutate(input, {
      onSuccess: () => {
        setSettingsSaveSuccess(true)
        onDone?.()
      },
      onError: (error) =>
        setSettingsSaveError(getErrorMessage(error, "Could not save settings.")),
    })
  }

  const handleDisconnect = (onDone?: () => void) => {
    setDisconnectError(null)
    disconnectMutation.mutate(undefined, {
      onSuccess: () => onDone?.(),
      onError: (error) =>
        setDisconnectError(getErrorMessage(error, "Could not disconnect.")),
    })
  }

  const handleSyncNow = () => {
    setSyncError(null)
    syncMutation.mutate(undefined, {
      onError: (error) =>
        setSyncError(getErrorMessage(error, "Could not sync Meta Ads.")),
    })
  }

  const handleSaveLimits = (
    input: MetaUpdateLimitsInput,
    onDone?: () => void,
  ) => {
    setLimitsSaveError(null)
    setLimitsSaveSuccess(false)
    updateLimitsMutation.mutate(input, {
      onSuccess: () => {
        setLimitsSaveSuccess(true)
        onDone?.()
      },
      onError: (error) =>
        setLimitsSaveError(getErrorMessage(error, "Could not save limits.")),
    })
  }

  const handleCreateCampaign = (
    input: MetaCreateCampaignInput,
    onDone?: () => void,
  ) => {
    setCampaignCreateError(null)
    createCampaignMutation.mutate(input, {
      onSuccess: () => onDone?.(),
      onError: (error) =>
        setCampaignCreateError(getErrorMessage(error, "Could not create campaign.")),
    })
  }

  const handlePauseCampaign = (id: number, onDone?: () => void) => {
    setCampaignActionError(null)
    updateCampaignStatusMutation.mutate(
      { id, status: "paused" },
      {
        onSuccess: () => onDone?.(),
        onError: (error) =>
          setCampaignActionError(getErrorMessage(error, "Could not pause campaign.")),
      },
    )
  }

  const handleResumeCampaign = (id: number) => {
    setCampaignActionError(null)
    updateCampaignStatusMutation.mutate(
      { id, status: "active" },
      {
        onError: (error) =>
          setCampaignActionError(getErrorMessage(error, "Could not resume campaign.")),
      },
    )
  }

  const handleDeleteCampaign = (id: number, onDone?: () => void) => {
    setCampaignActionError(null)
    deleteCampaignMutation.mutate(id, {
      onSuccess: () => onDone?.(),
      onError: (error) =>
        setCampaignActionError(getErrorMessage(error, "Could not delete campaign.")),
    })
  }

  const handleCreateCreative = (
    input: MetaCreateCreativeInput,
    onDone?: () => void,
  ) => {
    setCreativeCreateError(null)
    createCreativeMutation.mutate(input, {
      onSuccess: () => onDone?.(),
      onError: (error) =>
        setCreativeCreateError(getErrorMessage(error, "Could not create creative.")),
    })
  }

  const handleDeleteCreative = (id: number, onDone?: () => void) => {
    setCreativeActionError(null)
    deleteCreativeMutation.mutate(id, {
      onSuccess: () => onDone?.(),
      onError: (error) =>
        setCreativeActionError(getErrorMessage(error, "Could not delete creative.")),
    })
  }

  const handleCreateExpense = (
    input: MetaCreateExpenseInput,
    onDone?: () => void,
  ) => {
    setExpenseCreateError(null)
    setExpenseActionNotice(null)
    createExpenseMutation.mutate(input, {
      onSuccess: () => onDone?.(),
      onError: (error) =>
        setExpenseCreateError(getErrorMessage(error, "Could not create expense.")),
    })
  }

  const handleSyncExpense = (id: number) => {
    setExpenseActionError(null)
    setExpenseActionNotice(null)
    syncExpenseMutation.mutate(id, {
      onSuccess: (result) =>
        setExpenseActionNotice(
          `Expense synced to Shop Expenses (voucher #${result.voucher.id}).`,
        ),
      onError: (error) =>
        setExpenseActionError(
          getErrorMessage(error, "Could not sync this expense."),
        ),
    })
  }

  const handleSyncAllPending = () => {
    setExpenseActionError(null)
    setExpenseActionNotice(null)
    syncAllExpensesMutation.mutate(undefined, {
      onSuccess: (result) =>
        setExpenseActionNotice(
          `${result.syncedCount} expense(s) synced to Shop Expenses.`,
        ),
      onError: (error) =>
        setExpenseActionError(
          getErrorMessage(error, "Could not sync pending expenses."),
        ),
    })
  }

  const handleDeleteExpense = (id: number, onDone?: () => void) => {
    setExpenseActionError(null)
    deleteExpenseMutation.mutate(id, {
      onSuccess: () => onDone?.(),
      onError: (error) =>
        setExpenseActionError(getErrorMessage(error, "Could not delete expense.")),
    })
  }

  if (!canRead) {
    return (
      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-8">
          <EmptyState
            title="Access denied"
            description="You need marketing read permission to view Meta Ads."
          />
        </div>
      </div>
    )
  }

  const showDisconnectedEmptyState =
    !connected &&
    activeTab !== "settings" &&
    !settingsQuery.isPending &&
    !settingsQuery.isError

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">Meta Ads</h1>
            <StatusBadge
              variant={settings?.connectionMode === "oauth" ? "success" : "info"}
              label={
                settings?.connectionMode === "oauth"
                  ? "Facebook OAuth"
                  : "Manual preview"
              }
            />
          </div>
          <p className="mt-1 text-xs text-(--text-muted)">
            Track Meta ad spend alongside real COD deliveries, return rates,
            and true CPA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            variant={connected ? "success" : "inactive"}
            label={
              connected
                ? `Connected: ${accountName} (${adAccountId})`
                : "Not connected"
            }
          />
          <span className="text-xs text-(--text-muted)">
            Last synced: {lastSyncedAt ? relativeTime(lastSyncedAt) : "Never"}
          </span>
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={!connected || !canUpdate || syncMutation.isPending}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {syncMutation.isPending ? "Syncing..." : "Sync now"}
          </button>
          <button
            type="button"
            onClick={handleStartOAuth}
            disabled={!canUpdate || !metaOAuthConfigured || startOAuthMutation.isPending}
            aria-disabled={!canUpdate || !metaOAuthConfigured || startOAuthMutation.isPending}
            title={metaOAuthConfigured ? undefined : OAUTH_NOT_CONFIGURED_NOTE}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {startOAuthMutation.isPending ? "Connecting…" : "Continue with Facebook"}
          </button>
          {canUpdate ? (
            <button
              type="button"
              onClick={openConnectModal}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              <Megaphone className="size-3.5" aria-hidden="true" />
              Manual setup (Preview)
            </button>
          ) : null}
        </div>
      </div>

      {!metaOAuthConfigured ? (
        <p className="text-xs text-(--text-muted)">
          {OAUTH_NOT_CONFIGURED_NOTE}
        </p>
      ) : null}

      {oauthErrorNotice ? (
        <InlineNotice
          message={oauthErrorNotice}
          variant="error"
          ariaLive="assertive"
          dismissLabel="Dismiss OAuth error"
          onDismiss={() => setOauthErrorNotice(null)}
          className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"
        />
      ) : null}
      {oauthStartError ? (
        <InlineNotice
          message={oauthStartError}
          variant="error"
          ariaLive="assertive"
          dismissLabel="Dismiss OAuth error"
          onDismiss={() => setOauthStartError(null)}
          className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"
        />
      ) : null}
      {oauthSuccessNotice ? (
        <InlineNotice
          message={oauthSuccessNotice}
          variant="success"
          dismissLabel="Dismiss success notice"
          onDismiss={() => setOauthSuccessNotice(null)}
          className="flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-text) bg-(--status-delivered-bg) px-3 py-2 text-xs text-(--status-delivered-text)"
        />
      ) : null}

      {syncError ? (
        <ErrorState
          className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2"
          message={syncError}
          onRetry={handleSyncNow}
          messageClassName="text-xs text-(--status-cancelled-text)"
          buttonClassName="ml-3 text-xs font-medium text-(--text-primary) hover:underline"
          wrapMessage={false}
          role="alert"
        />
      ) : null}
      {disconnectError ? (
        <p
          role="alert"
          className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
        >
          {disconnectError}
        </p>
      ) : null}

      <div className="border-b border-(--border-light)">
        <nav className="-mb-px flex gap-5 overflow-x-auto" aria-label="Meta Ads tabs">
          {META_AD_TABS.map((tab) => {
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTab(tab.key)}
                className={[
                  "whitespace-nowrap border-b-2 px-0.5 pb-3 text-sm font-medium transition-colors",
                  active
                    ? "border-(--primary) text-(--primary)"
                    : "border-transparent text-(--text-muted) hover:text-(--text-primary)",
                ].join(" ")}
                aria-current={active ? "page" : undefined}
              >
                {tab.label}
              </button>
            )
          })}
        </nav>
      </div>

      {showDisconnectedEmptyState ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10">
          <EmptyState
            title="No Meta Ad Account connected"
            description="Connect your Meta Ad Account to track spend and measure Real CPA against delivered COD orders."
            action={
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handleStartOAuth}
                  disabled={!canUpdate || !metaOAuthConfigured || startOAuthMutation.isPending}
                  aria-disabled={!canUpdate || !metaOAuthConfigured || startOAuthMutation.isPending}
                  title={metaOAuthConfigured ? undefined : OAUTH_NOT_CONFIGURED_NOTE}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  {startOAuthMutation.isPending ? "Connecting…" : "Continue with Facebook"}
                </button>
                {canUpdate ? (
                  <button
                    type="button"
                    onClick={openConnectModal}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <Megaphone className="size-3.5" aria-hidden="true" />
                    Manual setup (Preview)
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setTab("settings")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  <Settings2 className="size-3.5" aria-hidden="true" />
                  Open Settings
                </button>
              </div>
            }
          />
          {!metaOAuthConfigured ? (
            <p className="mt-3 text-center text-xs text-(--text-muted)">
              {OAUTH_NOT_CONFIGURED_NOTE}
            </p>
          ) : null}
        </div>
      ) : (
        <>
          {activeTab === "summary" ? (
            <SummaryTab
              summary={summary}
              isLoading={summaryQuery.isPending}
              errorMessage={
                summaryQuery.isError
                  ? getErrorMessage(summaryQuery.error, "Could not load summary.")
                  : null
              }
              onRetry={() => void summaryQuery.refetch()}
              onOpenTab={setTab}
            />
          ) : null}

          {activeTab === "performance" ? (
            <AdPerformanceTab
              items={campaignsQuery.data?.items ?? []}
              counts={campaignsQuery.data?.counts ?? EMPTY_COUNTS}
              search={campaignSearch}
              onSearchChange={setCampaignSearch}
              verdictFilter={verdictFilter}
              onVerdictFilterChange={setVerdictFilter}
              usdRate={usdRate}
              isLoading={campaignsQuery.isPending}
              errorMessage={
                campaignsQuery.isError
                  ? getErrorMessage(campaignsQuery.error, "Could not load campaigns.")
                  : null
              }
              onRetry={() => void campaignsQuery.refetch()}
              canCreate={canCreate}
              canUpdate={canUpdate}
              canDelete={canDelete}
              isCreating={createCampaignMutation.isPending}
              isUpdatingStatus={updateCampaignStatusMutation.isPending}
              isDeleting={deleteCampaignMutation.isPending}
              createError={campaignCreateError}
              actionError={campaignActionError}
              onCreateCampaign={handleCreateCampaign}
              onPauseCampaign={handlePauseCampaign}
              onResumeCampaign={handleResumeCampaign}
              onDeleteCampaign={handleDeleteCampaign}
              onClearActionError={() => setCampaignActionError(null)}
            />
          ) : null}

          {activeTab === "creatives" ? (
            <AdCreativesTab
              items={creativesQuery.data?.items ?? []}
              counts={creativesQuery.data?.counts ?? EMPTY_CREATIVE_COUNTS}
              formatFilter={formatFilter}
              onFormatFilterChange={setFormatFilter}
              campaigns={campaignsQuery.data?.items ?? []}
              usdRate={usdRate}
              isLoading={creativesQuery.isPending}
              errorMessage={
                creativesQuery.isError
                  ? getErrorMessage(creativesQuery.error, "Could not load creatives.")
                  : null
              }
              onRetry={() => void creativesQuery.refetch()}
              canCreate={canCreate}
              canDelete={canDelete}
              isCreating={createCreativeMutation.isPending}
              isDeleting={deleteCreativeMutation.isPending}
              createError={creativeCreateError}
              actionError={creativeActionError}
              onCreateCreative={handleCreateCreative}
              onDeleteCreative={handleDeleteCreative}
              onClearActionError={() => setCreativeActionError(null)}
            />
          ) : null}

          {activeTab === "limits" ? (
            <AccountLimitsTab
              limits={limitsQuery.data}
              usdRate={usdRate}
              isLoading={limitsQuery.isPending}
              errorMessage={
                limitsQuery.isError
                  ? getErrorMessage(limitsQuery.error, "Could not load account limits.")
                  : null
              }
              onRetry={() => void limitsQuery.refetch()}
              canUpdate={canUpdate}
              isSaving={updateLimitsMutation.isPending}
              saveError={limitsSaveError}
              saveSuccess={limitsSaveSuccess}
              onSave={handleSaveLimits}
            />
          ) : null}

          {activeTab === "expenses" ? (
            <ExpensesTab
              expenses={expensesQuery.data?.items ?? []}
              counts={expensesQuery.data?.counts ?? EMPTY_EXPENSE_COUNTS}
              totals={expensesQuery.data?.totals ?? EMPTY_EXPENSE_TOTALS}
              usdRate={expensesQuery.data?.usdRate ?? usdRate}
              filter={expenseFilter}
              onFilterChange={setExpenseFilter}
              campaigns={campaignsQuery.data?.items ?? []}
              isLoading={expensesQuery.isPending}
              errorMessage={
                expensesQuery.isError
                  ? getErrorMessage(expensesQuery.error, "Could not load expenses.")
                  : null
              }
              onRetry={() => void expensesQuery.refetch()}
              canCreate={canCreate}
              canDelete={canDelete}
              canSyncExpenses={canSyncExpenses}
              isSyncing={
                syncExpenseMutation.isPending || syncAllExpensesMutation.isPending
              }
              isCreating={createExpenseMutation.isPending}
              isDeleting={deleteExpenseMutation.isPending}
              createError={expenseCreateError}
              actionError={expenseActionError}
              actionNotice={expenseActionNotice}
              onCreateExpense={handleCreateExpense}
              onSyncOne={handleSyncExpense}
              onSyncAllPending={handleSyncAllPending}
              onDeleteConfirm={handleDeleteExpense}
              onClearDeleteError={() => setExpenseActionError(null)}
              onOpenSettings={() => setTab("settings")}
            />
          ) : null}

          {activeTab === "settings" ? (
            <SettingsTab
              settings={settings}
              isLoading={settingsQuery.isPending}
              errorMessage={
                settingsQuery.isError
                  ? getErrorMessage(settingsQuery.error, "Could not load settings.")
                  : null
              }
              onRetry={() => void settingsQuery.refetch()}
              canUpdate={canUpdate}
              isSaving={updateSettingsMutation.isPending}
              isDisconnecting={disconnectMutation.isPending}
              saveError={settingsSaveError ?? disconnectError}
              saveSuccess={settingsSaveSuccess}
              onSave={handleSaveSettings}
              onDisconnect={handleDisconnect}
              onOpenManualConnect={openConnectModal}
              metaOAuthConfigured={metaOAuthConfigured}
              isStartingOAuth={startOAuthMutation.isPending}
              onStartOAuth={handleStartOAuth}
            />
          ) : null}
        </>
      )}

      <div className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-xs text-(--text-muted)">
        <FlaskConical className="size-4 shrink-0 text-(--primary)" aria-hidden="true" />
        <span>{PREVIEW_DISCLAIMER}</span>
      </div>

      {isConnectOpen ? (
        <ConnectMetaModal
          initial={{
            accountName,
            adAccountId,
            usdRate: usdRate === "122.0000" ? "" : usdRate,
          }}
          isPending={connectMutation.isPending}
          errorMessage={connectError}
          onClose={closeConnectModal}
          onConnected={handleConnect}
        />
      ) : null}

      {oauthSessionId ? (
        <OAuthAccountPickerModal
          session={oauthSessionQuery.data}
          isPending={oauthSessionQuery.isPending}
          isError={oauthSessionQuery.isError}
          error={oauthSessionQuery.error}
          isCompleting={completeOAuthMutation.isPending}
          errorMessage={oauthPickerError}
          onRetry={() => void oauthSessionQuery.refetch()}
          onClose={() => {
            setOauthPickerError(null)
            clearOAuthSessionParam()
          }}
          onComplete={handleCompleteOAuth}
        />
      ) : null}
    </div>
  )
}
