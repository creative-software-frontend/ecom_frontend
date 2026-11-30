import { useState } from "react"
import { useNavigate } from "react-router"
import {
  ArrowLeft,
  Key,
  Smartphone,
  Send,
  Eye,
  EyeOff,
  Copy,
  Check,
  Zap,
  Globe,
  Radio,
} from "lucide-react"
import { StatusBadge } from "../components/common/StatusBadge"
import { FormToggle } from "../components/settings/SettingsField"
import { InlineNotice } from "../components/common/InlineNotice"

type ProviderKey = "greenweb" | "bulksmsbd" | "alphasms" | "generic"

type ProviderMeta = {
  id: ProviderKey
  name: string
  tagline: string
  fields: {
    tokenLabel: string
    tokenPlaceholder: string
    senderLabel: string
    senderPlaceholder: string
    urlLabel?: string
    urlPlaceholder?: string
  }
}

const PROVIDERS: ProviderMeta[] = [
  {
    id: "greenweb",
    name: "Greenweb BD",
    tagline: "Popular low-cost SMS gateway in Bangladesh",
    fields: {
      tokenLabel: "Greenweb API Token",
      tokenPlaceholder: "Enter Greenweb token…",
      senderLabel: "Approved Sender ID (Masking)",
      senderPlaceholder: "e.g. PowerZenox",
    },
  },
  {
    id: "bulksmsbd",
    name: "BulkSMSBD",
    tagline: "High throughput API with delivery callbacks",
    fields: {
      tokenLabel: "API Key",
      tokenPlaceholder: "Enter BulkSMSBD API key…",
      senderLabel: "Sender ID",
      senderPlaceholder: "e.g. 8809612...",
    },
  },
  {
    id: "alphasms",
    name: "Alpha SMS",
    tagline: "Alpha Net telecom enterprise SMS gateway",
    fields: {
      tokenLabel: "API Key / Auth Token",
      tokenPlaceholder: "Enter Alpha SMS key…",
      senderLabel: "Sender ID / Masking",
      senderPlaceholder: "e.g. ALPHA_SMS",
    },
  },
  {
    id: "generic",
    name: "Custom / Generic HTTP REST",
    tagline: "Connect any custom provider via HTTP GET/POST",
    fields: {
      urlLabel: "Gateway Endpoint URL",
      urlPlaceholder: "https://api.provider.com/sms/send",
      tokenLabel: "Bearer Token / API Key",
      tokenPlaceholder: "Bearer token or secret…",
      senderLabel: "Sender ID parameter",
      senderPlaceholder: "sender / from parameter",
    },
  },
]

export default function SmsGatewayPage() {
  const navigate = useNavigate()
  const [enabled, setEnabled] = useState(true)
  const [selectedProvider, setSelectedProvider] =
    useState<ProviderKey>("greenweb")
  const [showToken, setShowToken] = useState(false)
  const [copiedWebhook, setCopiedWebhook] = useState(false)

  // Form mock state (UI preview)
  const [token, setToken] = useState("gw_live_9f823a8bc7210e9f")
  const [senderId, setSenderId] = useState("PowerZenox")
  const [customUrl, setCustomUrl] = useState("")
  const [testMobile, setTestMobile] = useState("01780212230")
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    tone: "success" | "error"
    message: string
  } | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)

  const activeMeta =
    PROVIDERS.find((p) => p.id === selectedProvider) ?? PROVIDERS[0]
  const webhookUrl = `${window.location.origin}/api/sms/webhook`

  function handleCopyWebhook() {
    void navigator.clipboard.writeText(webhookUrl)
    setCopiedWebhook(true)
    setTimeout(() => setCopiedWebhook(false), 1500)
  }

  function handleSendTest() {
    setTesting(true)
    setTestResult(null)
    setTimeout(() => {
      setTesting(false)
      setTestResult({
        tone: "success",
        message: `Test SMS dispatched successfully to ${testMobile} via ${activeMeta.name}!`,
      })
    }, 800)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 3000)
  }

  return (
    <div className="flex flex-col gap-5 bg-(--bg-app) p-4 sm:p-6">
      {/* Header with back navigation */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex size-8 items-center justify-center bg-(--bg-surface) text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
          >
            <ArrowLeft className="size-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-(--text-primary)">
                SMS Gateway API Settings
              </h1>
              <StatusBadge
                variant={enabled ? "success" : "inactive"}
                label={enabled ? "Active" : "Disabled"}
              />
            </div>
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Configure API credentials to send transactional order OTPs and SMS
              notifications
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-(--text-muted)">Gateway Enabled</span>
          <FormToggle
            checked={enabled}
            onChange={setEnabled}
            aria-label="Toggle SMS Gateway"
          />
        </div>
      </header>

      {savedNotice && (
        <InlineNotice
          variant="success"
          message="SMS gateway credentials saved successfully."
          dismissLabel="dismiss"
          onDismiss={() => setSavedNotice(false)}
        />
      )}

      {/* Provider selection tabs/cards */}
      <section className="space-y-3">
        <label className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
          Select SMS Provider
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PROVIDERS.map((provider) => {
            const isSelected = selectedProvider === provider.id
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => setSelectedProvider(provider.id)}
                className={`flex flex-col items-start rounded-md border p-3.5 text-left transition-all ${
                  isSelected
                    ? "border-primary bg-(--primary-soft) ring-1 ring-primary"
                    : "border-(--border-light) bg-(--bg-surface) hover:bg-(--bg-surface-hover)"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-sm font-semibold text-(--text-primary)">
                    {provider.name}
                  </span>
                  <Radio
                    className={`size-4 ${
                      isSelected ? "text-primary" : "text-(--text-muted)"
                    }`}
                  />
                </div>
                <p className="mt-1 text-xs text-(--text-muted)">
                  {provider.tagline}
                </p>
              </button>
            )
          })}
        </div>
      </section>

      {/* Main Credentials & Simulation Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_360px]">
        {/* Credentials Form */}
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-md border border-(--border-light) bg-(--bg-surface) p-5"
        >
          <div className="flex items-center gap-2 border-b border-(--border-light) pb-3">
            <span className="flex size-7 items-center justify-center rounded bg-(--primary-soft) text-primary">
              <Key className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-(--text-primary)">
                {activeMeta.name} Credentials
              </h2>
              <p className="text-xs text-(--text-muted)">
                Secrets are encrypted using AES-256-GCM before storage
              </p>
            </div>
          </div>

          {activeMeta.fields.urlLabel && (
            <div>
              <label
                htmlFor="sms-url"
                className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
              >
                {activeMeta.fields.urlLabel}
              </label>
              <div className="flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3">
                <Globe className="mr-2 size-3.5 text-(--text-muted)" />
                <input
                  id="sms-url"
                  type="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder={activeMeta.fields.urlPlaceholder}
                  className="h-full min-w-0 flex-1 bg-transparent text-xs text-(--text-primary) outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="sms-token"
              className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
            >
              {activeMeta.fields.tokenLabel}
            </label>
            <div className="flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3">
              <Key className="mr-2 size-3.5 text-(--text-muted)" />
              <input
                id="sms-token"
                type={showToken ? "text" : "password"}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={activeMeta.fields.tokenPlaceholder}
                className="h-full min-w-0 flex-1 bg-transparent font-mono text-xs text-(--text-primary) outline-none"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="text-(--text-muted) hover:text-(--text-primary)"
              >
                {showToken ? (
                  <EyeOff className="size-3.5" />
                ) : (
                  <Eye className="size-3.5" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="sms-sender"
              className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
            >
              {activeMeta.fields.senderLabel}
            </label>
            <input
              id="sms-sender"
              type="text"
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              placeholder={activeMeta.fields.senderPlaceholder}
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-xs text-(--text-primary) outline-none focus:border-primary"
            />
            <p className="mt-1 text-[11px] text-(--text-muted)">
              Sender ID must be pre-approved by BTRC through your provider.
            </p>
          </div>

          {/* DLR Webhook */}
          <div>
            <label
              htmlFor="sms-webhook"
              className="mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
            >
              Delivery Status Webhook URL (Optional)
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
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                {copiedWebhook ? (
                  <Check className="size-3 text-emerald-600" />
                ) : (
                  <Copy className="size-3" />
                )}
                {copiedWebhook ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover)"
            >
              Save Credentials
            </button>
          </div>
        </form>

        {/* Sidebar: Test Box & Live Status Simulation */}
        <aside className="space-y-4">
          {/* Live Balance / Connection Card */}
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-center justify-between border-b border-(--border-light) pb-3">
              <span className="text-xs font-semibold text-(--text-primary)">
                Gateway Status
              </span>
              <span className="inline-flex items-center gap-1 rounded bg-(--status-delivered-bg) px-2 py-0.5 text-xs font-medium text-(--status-delivered-text)">
                <Zap className="size-3" /> Connected
              </span>
            </div>
            <div className="space-y-3 pt-3">
              <div>
                <p className="text-[11px] text-(--text-muted) uppercase">
                  Estimated Provider Balance
                </p>
                <p className="mt-0.5 text-2xl font-bold text-(--text-primary) tabular-nums">
                  ৳ 450.00
                </p>
                <p className="text-[11px] text-(--text-muted)">
                  ≈ 900 Non-masking SMS left
                </p>
              </div>
              <div className="border-t border-(--border-light) pt-2 text-xs text-(--text-muted)">
                Active Provider:{" "}
                <strong className="text-(--text-primary)">
                  {activeMeta.name}
                </strong>
              </div>
            </div>
          </div>

          {/* Test SMS Dispatcher */}
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-center gap-2 border-b border-(--border-light) pb-3">
              <Smartphone className="size-4 text-(--text-muted)" />
              <h3 className="text-xs font-semibold text-(--text-primary)">
                Send Test SMS
              </h3>
            </div>
            <div className="space-y-3 pt-3">
              <div>
                <label
                  htmlFor="test-phone"
                  className="mb-1 block text-[11px] font-semibold text-(--text-muted) uppercase"
                >
                  Test Mobile Number
                </label>
                <input
                  id="test-phone"
                  type="tel"
                  value={testMobile}
                  onChange={(e) => setTestMobile(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="h-8 w-full rounded border border-(--border-light) bg-(--bg-app) px-2.5 text-xs text-(--text-primary) outline-none focus:border-primary"
                />
              </div>

              {testResult && (
                <InlineNotice
                  variant={testResult.tone}
                  message={testResult.message}
                  onDismiss={() => setTestResult(null)}
                  dismissLabel="dismiss"
                />
              )}

              <button
                type="button"
                onClick={handleSendTest}
                disabled={testing || !testMobile.trim()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded bg-(--bg-surface-hover) text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--border-light) disabled:opacity-50"
              >
                <Send className="size-3" />
                {testing ? "Sending Test SMS…" : "Send Test Message"}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
