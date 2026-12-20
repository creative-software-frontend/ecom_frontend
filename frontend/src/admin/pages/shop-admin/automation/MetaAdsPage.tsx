import { useState, type FormEvent } from "react"
import { useSearchParams } from "react-router"
import {
  FlaskConical,
  Link2,
  Megaphone,
  RefreshCw,
  Unplug,
} from "lucide-react"
import { DialogShell } from "../../../components/common/DialogShell"
import { EmptyState } from "../../../components/common/EmptyState"
import { AccountLimitsTab } from "./meta-ads/AccountLimitsTab"
import { AdCreativesTab } from "./meta-ads/AdCreativesTab"
import { AdPerformanceTab } from "./meta-ads/AdPerformanceTab"
import { ExpensesTab } from "./meta-ads/ExpensesTab"
import { SettingsTab } from "./meta-ads/SettingsTab"
import { SummaryTab } from "./meta-ads/SummaryTab"
import {
  DEFAULT_META_ACCOUNT_LIMITS,
  DEFAULT_META_ADS_SETTINGS,
  DEFAULT_USD_RATE,
  META_AD_TABS,
  META_CAMPAIGNS,
  META_CREATIVES,
  META_DAILY_TRENDS,
  META_EXPENSE_ENTRIES,
  type MetaAccountLimits,
  type MetaAdsSettings,
  type MetaAdsTab,
  type MetaCampaignRow,
  type MetaExpenseEntry,
} from "./meta-ads/metaAdsMock"

const inputClassName =
  "h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"

type ConnectValues = {
  accountName: string
  adAccountId: string
  pixelId: string
  usdRate: number
}

type ConnectMetaModalProps = {
  initial: ConnectValues
  onClose: () => void
  onConnected: (values: ConnectValues) => void
}

function isTab(value: string | null): value is MetaAdsTab {
  return META_AD_TABS.some((tab) => tab.key === value)
}

function ConnectMetaModal({
  initial,
  onClose,
  onConnected,
}: ConnectMetaModalProps) {
  const [accountName, setAccountName] = useState(initial.accountName)
  const [adAccountId, setAdAccountId] = useState(initial.adAccountId)
  const [pixelId, setPixelId] = useState(initial.pixelId)
  const [usdRate, setUsdRate] = useState(String(initial.usdRate))

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsedRate = Number(usdRate)
    const safeRate =
      Number.isFinite(parsedRate) && parsedRate > 0
        ? parsedRate
        : DEFAULT_USD_RATE

    onConnected({
      accountName: accountName.trim(),
      adAccountId: adAccountId.trim(),
      pixelId: pixelId.trim(),
      usdRate: safeRate,
    })
  }

  return (
    <DialogShell
      title="Connect Meta Ad Account"
      subtitle={
        <p className="mt-0.5 text-xs text-(--text-muted)">
          Preview only — no API call is made and nothing is stored.
        </p>
      }
      icon={<Megaphone className="size-4" />}
      titleId="connect-meta-ads-title"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <div className="space-y-3 px-5 py-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-(--text-primary)">
              Ad Account Name
            </span>
            <input
              type="text"
              required
              value={accountName}
              onChange={(event) => setAccountName(event.target.value)}
              placeholder="e.g. DZKOM Demo Shop"
              className={inputClassName}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-(--text-primary)">
              Ad Account ID
            </span>
            <input
              type="text"
              required
              pattern="act_[A-Za-z0-9]+"
              title="Use the format act_ followed by account digits"
              value={adAccountId}
              onChange={(event) => setAdAccountId(event.target.value)}
              placeholder="act_1234567890"
              className={inputClassName}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-(--text-primary)">
              Pixel ID
            </span>
            <input
              type="text"
              required
              inputMode="numeric"
              value={pixelId}
              onChange={(event) => setPixelId(event.target.value)}
              placeholder="9876543210"
              className={inputClassName}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-(--text-primary)">
              USD → BDT Rate
            </span>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={usdRate}
              onChange={(event) => setUsdRate(event.target.value)}
              className={inputClassName}
            />
            <span className="block text-xs text-(--text-muted)">
              Used for Real CPA and BDT values across all tabs.
            </span>
          </label>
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
            className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
          >
            Connect account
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

  const [isPreviewActive, setIsPreviewActive] = useState(true)
  const [isConnectOpen, setIsConnectOpen] = useState(false)
  const [settings, setSettings] = useState<MetaAdsSettings>(
    DEFAULT_META_ADS_SETTINGS,
  )
  const [limits, setLimits] = useState<MetaAccountLimits>(
    DEFAULT_META_ACCOUNT_LIMITS,
  )
  const [expenses, setExpenses] = useState<MetaExpenseEntry[]>(
    META_EXPENSE_ENTRIES,
  )
  const [campaigns, setCampaigns] = useState<MetaCampaignRow[]>(META_CAMPAIGNS)
  const [lastSyncLabel, setLastSyncLabel] = useState("just now")

  const usdRate = settings.usdRate
  const accountName = settings.accountName
  const adAccountId = settings.adAccountId
  const pixelId = settings.pixelId

  const setTab = (tab: MetaAdsTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set("tab", tab)
      return next
    })
  }

  const handleSyncNow = () => {
    setLastSyncLabel(
      new Date().toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    )
  }

  const handleConnected = (values: ConnectValues) => {
    setSettings((current) => ({
      ...current,
      accountName: values.accountName,
      adAccountId: values.adAccountId,
      pixelId: values.pixelId,
      usdRate: values.usdRate,
    }))
    setLimits((current) => ({
      ...current,
      accountName: values.accountName,
      adAccountId: values.adAccountId,
    }))
    setIsPreviewActive(true)
    setIsConnectOpen(false)
    setLastSyncLabel("just now")
  }

  const handlePauseCampaign = (id: string) => {
    setCampaigns((current): MetaCampaignRow[] =>
      current.map((campaign) =>
        campaign.id === id
          ? { ...campaign, status: "paused" as const }
          : campaign,
      ),
    )
  }

  const handleResumeCampaign = (id: string) => {
    setCampaigns((current): MetaCampaignRow[] =>
      current.map((campaign) =>
        campaign.id === id
          ? { ...campaign, status: "active" as const }
          : campaign,
      ),
    )
  }

  const handleSaveLimits = (next: MetaAccountLimits) => {
    setLimits(next)
  }

  const handleSyncExpense = (id: string) => {
    setExpenses((current) =>
      current.map((entry) =>
        entry.id === id ? { ...entry, status: "synced" as const } : entry,
      ),
    )
  }

  const handleSyncAllPendingExpenses = () => {
    setExpenses((current) =>
      current.map((entry) =>
        entry.status === "pending" ? { ...entry, status: "synced" as const } : entry,
      ),
    )
  }

  const handleSaveSettings = (next: MetaAdsSettings) => {
    setSettings(next)
    setLimits((current) => ({
      ...current,
      accountName: next.accountName,
      adAccountId: next.adAccountId,
    }))
  }

  const handleDisconnect = () => {
    setIsPreviewActive(false)
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">Meta Ads</h1>
            <span className="inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
              UI Preview
            </span>
            <span className="inline-flex items-center rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-2 py-0.5 text-xs font-medium text-(--status-pending-text)">
              Beta
            </span>
          </div>
          <p className="mt-1 text-xs text-(--text-muted)">
            Track Meta ad spend alongside real COD deliveries, return rates,
            and true CPA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={[
              "inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-2.5 text-xs font-medium",
              isPreviewActive
                ? "bg-(--status-delivered-bg) text-(--status-delivered-text)"
                : "bg-(--bg-surface-hover) text-(--text-muted)",
            ].join(" ")}
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            {isPreviewActive
              ? `Connected: ${accountName} (${adAccountId})`
              : "Not connected"}
          </span>
          <span className="text-xs text-(--text-muted)">
            Last synced {lastSyncLabel}
          </span>
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={!isPreviewActive}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Sync now
          </button>
          <button
            type="button"
            aria-pressed={!isPreviewActive}
            onClick={() => setIsPreviewActive((current) => !current)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            <Unplug className="size-3.5" aria-hidden="true" />
            {isPreviewActive
              ? "View disconnected state"
              : "Preview sample data"}
          </button>
          <button
            type="button"
            onClick={() => setIsConnectOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
          >
            <Megaphone className="size-3.5" aria-hidden="true" />
            Connect account
          </button>
        </div>
      </div>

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

      {!isPreviewActive ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10">
          <EmptyState
            title="No Meta Ad Account connected"
            description="Connect your Meta Ad Account to sync campaigns and measure Real CPA against delivered COD orders."
            action={
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsConnectOpen(true)}
                  className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
                >
                  Connect Meta Ad Account
                </button>
                <button
                  type="button"
                  onClick={() => setIsPreviewActive(true)}
                  className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  Preview sample data
                </button>
              </div>
            }
          />
        </div>
      ) : (
        <>
          {activeTab === "summary" ? (
            <SummaryTab
              campaigns={campaigns}
              creatives={META_CREATIVES}
              dailyTrends={META_DAILY_TRENDS}
              usdRate={usdRate}
              onOpenTab={setTab}
            />
          ) : null}

          {activeTab === "performance" ? (
            <AdPerformanceTab
              campaigns={campaigns}
              usdRate={usdRate}
              onPauseCampaign={handlePauseCampaign}
              onResumeCampaign={handleResumeCampaign}
            />
          ) : null}

          {activeTab === "creatives" ? (
            <AdCreativesTab creatives={META_CREATIVES} usdRate={usdRate} />
          ) : null}

          {activeTab === "limits" ? (
            <AccountLimitsTab
              limits={limits}
              usdRate={usdRate}
              onSave={handleSaveLimits}
            />
          ) : null}

          {activeTab === "expenses" ? (
            <ExpensesTab
              expenses={expenses}
              usdRate={usdRate}
              onSyncOne={handleSyncExpense}
              onSyncAllPending={handleSyncAllPendingExpenses}
              onOpenSettings={() => setTab("settings")}
            />
          ) : null}

          {activeTab === "settings" ? (
            <SettingsTab
              settings={settings}
              isPreviewActive={isPreviewActive}
              onSave={handleSaveSettings}
              onDisconnect={handleDisconnect}
            />
          ) : null}
        </>
      )}

      <div className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-xs text-(--text-muted)">
        <FlaskConical className="size-4 shrink-0 text-(--primary)" aria-hidden="true" />
        <span>
          Preview mode: campaigns, creatives and currency values come from local
          sample data. No Meta API calls are made.
        </span>
      </div>

      {isConnectOpen ? (
        <ConnectMetaModal
          initial={{ accountName, adAccountId, pixelId, usdRate }}
          onClose={() => setIsConnectOpen(false)}
          onConnected={handleConnected}
        />
      ) : null}
    </div>
  )
}
