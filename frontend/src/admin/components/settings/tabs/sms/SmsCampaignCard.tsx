import { useEffect, useState } from "react"
import {
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react"
import { apiRequest } from "../../../../api/client"
import { useAuth } from "../../../../auth/AuthProvider"
import { can } from "../../../../lib/permissions"
import { getErrorMessage } from "../../../../lib/errors"
import { useDebouncedValue } from "../../../../hooks/useDebouncedValue"
import {
  useBroadcastSmsCampaignMutation,
  useSmsAudienceQuery,
  useSmsGatewayQuery,
  useTestSmsGatewayMutation,
} from "../../../../hooks/useSmsGatewayQuery"
import type {
  SmsAudienceDaysFilter,
  SmsAudienceSourceFilter,
} from "../../../../types/smsGateway"
import { ConfirmationDialog } from "../../../common/ConfirmationDialog"
import { InlineNotice } from "../../../common/InlineNotice"

function formatCost(value: unknown): string {
  const amount = Number(value ?? 0)
  return (Number.isFinite(amount) ? amount : 0).toFixed(2)
}

const VARIABLES = [
  "{name}",
  "{shop_name}",
  "{order_id}",
  "{product_name}",
  "{tracking_code}",
  "{total}",
]

type SmsTemplate = {
  id: string | number
  name: string
  message: string
}

const DEFAULT_TEMPLATES: SmsTemplate[] = [
  {
    id: "pending",
    name: "Pending Orders",
    message:
      "প্রিয় {name}, আপনার অর্ডার #{order_id} পেন্ডিং অবস্থায় আছে। দ্রুত নিশ্চিত করতে আমাদের সাথে যোগাযোগ করুন।",
  },
  {
    id: "confirmed",
    name: "Confirmed Orders",
    message: "প্রিয় {name}, আপনার অর্ডার #{order_id} কনফার্ম হয়েছে।",
  },
  {
    id: "delivery",
    name: "Delivery Update",
    message: "প্রিয় {name}, আপনার {product_name} পাঠানো হয়েছে।",
  },
  {
    id: "delivered",
    name: "Delivered Orders",
    message:
      "প্রিয় {name}, আপনার অর্ডার #{order_id} সফলভাবে ডেলিভারি হয়েছে। ধন্যবাদ।",
  },
  {
    id: "cancelled",
    name: "Cancelled Orders",
    message:
      "প্রিয় {name}, আপনার অর্ডার #{order_id} বাতিল করা হয়েছে। সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।",
  },
  {
    id: "returned",
    name: "Returned Orders",
    message:
      "প্রিয় {name}, আপনার অর্ডার #{order_id} রিটার্ন করা হয়েছে। সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।",
  },
]

type SmsEncoding = "GSM-7" | "Unicode"

const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
const GSM7_BASIC_SET = new Set(Array.from(GSM7_BASIC))
const GSM7_EXTENDED_SET = new Set(["^", "{", "}", "\\", "[", "~", "]", "|", "€"])

function getSmsEncodingStats(message: string): { encoding: SmsEncoding; chars: number; parts: number } {
  const charsArr = Array.from(message)
  const isGsm7 = charsArr.every((char) => GSM7_BASIC_SET.has(char) || GSM7_EXTENDED_SET.has(char))
  if (isGsm7) {
    let septets = 0
    for (const char of charsArr) {
      septets += GSM7_EXTENDED_SET.has(char) ? 2 : 1
    }
    const parts = septets === 0 ? 1 : septets <= 160 ? 1 : Math.ceil(septets / 153)
    return { encoding: "GSM-7", chars: septets, parts }
  }
  const chars = charsArr.length
  const parts = chars === 0 ? 1 : chars <= 70 ? 1 : Math.ceil(chars / 67)
  return { encoding: "Unicode", chars, parts }
}

function renderPreview(
  template: string,
  shopName: string,
  sample: {
    name: string
    orderNumber: string
    productName: string
    trackingCode: string
  } | null
): string {
  const name = sample?.name?.trim() || "Customer"
  const orderId = sample?.orderNumber?.trim() || "#100001"
  const productName = sample?.productName?.trim() || "your product"
  const trackingCode = sample?.trackingCode?.trim() || ""

  let rendered = template
    .replaceAll("{name}", name)
    .replaceAll("{shop_name}", shopName || "Your Shop")
    .replaceAll("{order_id}", orderId)
    .replaceAll("{product_name}", productName)
    .replaceAll("{total}", "0")

  if (trackingCode) {
    rendered = rendered.replaceAll("{tracking_code}", trackingCode)
  } else {
    rendered = rendered
      .replace(
        /(?:[।.!?,]?\s*)?(?:অর্ডারের\s*)?ট্র্যাকিং\s*কোড[:：]?\s*\{tracking_code\}\s*[।.!?]?/gi,
        ""
      )
      .replaceAll("{tracking_code}", "")
  }

  return rendered.replace(/\s{2,}/g, " ").replace(/\s+([।.!?,])/g, "$1").trim()
}

export function SmsCampaignCard() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canUpdate = can(user, "settings", "update")

  const [templates, setTemplates] = useState<SmsTemplate[]>(DEFAULT_TEMPLATES)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | number>(
    DEFAULT_TEMPLATES[0].id
  )
  const [template, setTemplate] = useState(DEFAULT_TEMPLATES[0].message)
  const [showSaveTemplate, setShowSaveTemplate] = useState(false)
  const [templateName, setTemplateName] = useState("")
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deletingTemplate, setDeletingTemplate] = useState(false)
  const [deleteError, setDeleteError] = useState("")

  const [productSearch, setProductSearch] = useState("")
  const [source, setSource] = useState<SmsAudienceSourceFilter>("all")
  const [days, setDays] = useState<SmsAudienceDaysFilter>("7")
  const [testMobile, setTestMobile] = useState("")
  const [showBroadcastConfirm, setShowBroadcastConfirm] = useState(false)
  const [broadcastNotice, setBroadcastNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
  const [testNotice, setTestNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)

  const debouncedQ = useDebouncedValue(productSearch, 300)
  const audienceQuery = useSmsAudienceQuery({
    q: debouncedQ.trim() || undefined,
    source,
    days,
  })
  const gatewayQuery = useSmsGatewayQuery()
  const testSmsMutation = useTestSmsGatewayMutation()
  const broadcastMutation = useBroadcastSmsCampaignMutation()

  useEffect(() => {
    const controller = new AbortController()

    void apiRequest<SmsTemplate[]>("/shop/settings/sms/templates", {
      signal: controller.signal,
    })
      .then((savedTemplates) => {
        setTemplates([...DEFAULT_TEMPLATES, ...savedTemplates])
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return
        setSaveError(getErrorMessage(error, "Failed to load SMS templates."))
      })

    return () => controller.abort()
  }, [])

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId)
    const selected = templates.find((item) => String(item.id) === templateId)
    if (selected) setTemplate(selected.message)
  }

  const openCreateTemplate = () => {
    setEditingTemplateId(null)
    setTemplateName("")
    setSaveError("")
    setShowSaveTemplate(true)
  }

  const openUpdateTemplate = () => {
    const selected = templates.find(
      (item) => String(item.id) === String(selectedTemplateId)
    )
    if (!selected || typeof selected.id !== "number") return

    setEditingTemplateId(selected.id)
    setTemplateName(selected.name)
    setTemplate(selected.message)
    setSaveError("")
    setShowSaveTemplate(true)
  }

  const saveTemplate = async () => {
    const name = templateName.trim()
    if (!name || !template.trim()) return

    setSavingTemplate(true)
    setSaveError("")

    try {
      const savedTemplate =
        editingTemplateId === null
          ? await apiRequest<SmsTemplate>("/shop/settings/sms/templates", {
              method: "POST",
              body: { name, message: template },
            })
          : await apiRequest<SmsTemplate>(
              `/shop/settings/sms/templates/${editingTemplateId}`,
              {
                method: "PUT",
                body: { name, message: template },
              }
            )

      setTemplates((current) =>
        editingTemplateId === null
          ? [...current, savedTemplate]
          : current.map((item) =>
              String(item.id) === String(editingTemplateId)
                ? savedTemplate
                : item
            )
      )
      setSelectedTemplateId(String(savedTemplate.id))
      setEditingTemplateId(null)
      setTemplateName("")
      setShowSaveTemplate(false)
    } catch (error) {
      setSaveError(getErrorMessage(error, "Failed to save template. Please try again."))
    } finally {
      setSavingTemplate(false)
    }
  }

  const openDeleteTemplate = () => {
    setDeleteError("")
    setShowDeleteConfirm(true)
  }

  const confirmDeleteTemplate = async () => {
    if (!selectedTemplate || typeof selectedTemplate.id !== "number") return

    setDeletingTemplate(true)
    setDeleteError("")

    try {
      await apiRequest(`/shop/settings/sms/templates/${selectedTemplate.id}`, {
        method: "DELETE",
      })

      const remaining = templates.filter(
        (item) => String(item.id) !== String(selectedTemplate.id)
      )
      setTemplates(remaining)

      const nextTemplate = remaining[0] ?? DEFAULT_TEMPLATES[0]
      setSelectedTemplateId(String(nextTemplate.id))
      setTemplate(nextTemplate.message)
      setShowDeleteConfirm(false)
    } catch (error) {
      setDeleteError(getErrorMessage(error, "Failed to delete template. Please try again."))
    } finally {
      setDeletingTemplate(false)
    }
  }

  const shopName =
    state.status === "authenticated" ? (state.user.shop?.name ?? "") : ""
  const gateway = gatewayQuery.data
  const audience = audienceQuery.data
  const selectedTemplate = templates.find(
    (item) => String(item.id) === String(selectedTemplateId)
  )
  const canUpdateSelectedTemplate =
    selectedTemplate && typeof selectedTemplate.id === "number"

  const previewText = renderPreview(template, shopName, audience?.sample ?? null)
  const smsStats = getSmsEncodingStats(template)
  const charCount = smsStats.chars
  const smsCount = smsStats.parts
  const totalRecipients = audience?.totalRecipients ?? 0
  const exceedsLimit = audience?.exceedsLimit ?? false
  const isPlatformMode = gateway?.smsMode === "platform_sms"
  const platformSmsAvailable = gateway?.platformSmsAvailable === true
  const rawSmsBalance = Number(gateway?.smsBalance ?? 0)
  const smsBalance = Number.isFinite(rawSmsBalance) ? rawSmsBalance : 0
  const rawPlatformRate = Number(gateway?.platformSmsRatePerPart ?? 0)
  const platformRate = Number.isFinite(rawPlatformRate) ? rawPlatformRate : 0
  const estimatedCost = Number(formatCost(totalRecipients * smsCount * platformRate))
  const insufficientBalance = isPlatformMode && estimatedCost > smsBalance
  const senderLabel = isPlatformMode
    ? shopName || "Platform SMS"
    : gateway?.senderId?.trim() || shopName || "Shop SMS"
  const gatewayStatusLabel = isPlatformMode
    ? platformSmsAvailable
      ? "Platform SMS Ready"
      : "Platform SMS Unavailable"
    : gateway?.enabled
      ? "Custom SMS Gateway Ready"
      : "Enable SMS Gateway in Gateway API"
  const audienceSynced = productSearch.trim() === debouncedQ.trim()
  const canBroadcast =
    canUpdate &&
    !broadcastMutation.isPending &&
    !audienceQuery.isLoading &&
    audienceSynced &&
    totalRecipients > 0 &&
    !exceedsLimit &&
    template.trim().length > 0 &&
    (isPlatformMode
      ? platformSmsAvailable && !insufficientBalance
      : Boolean(gateway?.enabled))

  const resetFilters = () => {
    setProductSearch("")
    setSource("all")
    setDays("7")
  }

  const handleSendTestSms = async () => {
    const mobile = testMobile.trim()
    if (!mobile) {
      setTestNotice({ variant: "error", message: "Enter a BD mobile number." })
      return
    }
    if (!template.trim()) {
      setTestNotice({ variant: "error", message: "Message is required." })
      return
    }

    setTestNotice(null)
    try {
      const result = await testSmsMutation.mutateAsync({
        mobile,
        message: previewText,
      })
      setTestNotice({
        variant: result.ok ? "success" : "error",
        message: result.message,
      })
    } catch (error) {
      setTestNotice({
        variant: "error",
        message: getErrorMessage(error, "Failed to send test SMS."),
      })
    }
  }

  const handleBroadcast = async () => {
    setBroadcastNotice(null)
    try {
      const result = await broadcastMutation.mutateAsync({
        title: selectedTemplate?.name,
        message: template,
        q: productSearch.trim() || undefined,
        source,
        days,
      })
      const chargedText =
        typeof result.chargedAmount === "number" &&
        Number.isFinite(result.chargedAmount) &&
        result.chargedAmount > 0
          ? ` Charged: ৳${formatCost(result.chargedAmount)}.`
          : ""
      setBroadcastNotice({
        variant: result.failedCount > 0 ? "error" : "success",
        message: `Broadcast complete: ${result.sentCount}/${result.totalRecipients} sent${result.failedCount > 0 ? `, ${result.failedCount} failed` : ""}.${chargedText}`,
      })
      setShowBroadcastConfirm(false)
    } catch (error) {
      setBroadcastNotice({
        variant: "error",
        message: getErrorMessage(error, "Failed to broadcast SMS campaign."),
      })
    }
  }

  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
      <div className="flex items-center justify-between border-b border-(--border-light) p-4">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-md bg-(--primary-soft) text-(--primary)">
            <MessageSquare className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">
              Send Bulk SMS Campaign
            </h2>
            <p className="text-xs text-(--text-muted)">
              Filter target segment and compose template with dynamic data tags
            </p>
          </div>
        </div>
        <span
          className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
            (isPlatformMode ? platformSmsAvailable : gateway?.enabled)
              ? "bg-(--status-delivered-bg) text-(--status-delivered-text)"
              : "bg-(--status-pending-bg) text-(--status-pending-text)"
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${
              (isPlatformMode ? platformSmsAvailable : gateway?.enabled)
                ? "bg-(--status-delivered-text)"
                : "bg-(--status-pending-text)"
            }`}
          />
          {isPlatformMode
            ? platformSmsAvailable
              ? "Platform SMS Ready"
              : "Platform SMS Unavailable"
            : gateway?.enabled
              ? "Ready to Broadcast"
              : "Gateway Not Ready"}
        </span>
      </div>

      <div className="space-y-5 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-(--text-muted)" />
            <input
              type="text"
              value={productSearch}
              onChange={(event) => setProductSearch(event.target.value)}
              placeholder="Search by product name"
              aria-label="Filter by product name"
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) pr-3 pl-9 text-sm outline-none focus:border-(--primary)"
            />
          </div>
          <select
            value={String(selectedTemplateId)}
            onChange={(event) => handleTemplateChange(event.target.value)}
            className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
            aria-label="Message template"
          >
            {templates.map((item) => (
              <option key={String(item.id)} value={String(item.id)}>
                {item.name}
              </option>
            ))}
          </select>
          <select
            value={source}
            onChange={(event) => setSource(event.target.value as SmsAudienceSourceFilter)}
            className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
            aria-label="Order source filter"
          >
            <option value="all">All Sources</option>
            <option value="website">Website</option>
            <option value="manual">Manual</option>
          </select>
          <select
            value={days}
            onChange={(event) => setDays(event.target.value as SmsAudienceDaysFilter)}
            className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
            aria-label="Date range filter"
          >
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="all">All Time</option>
          </select>
        </div>

        <div className="flex items-center justify-between rounded-md bg-(--bg-app) px-3 py-2 text-xs">
          <span className="text-(--text-muted)">
            Current target match:{" "}
            <strong className="text-(--text-primary)">
              {audienceQuery.isLoading ? "..." : totalRecipients} customers
            </strong>{" "}
            filtered
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="flex items-center gap-1 text-(--primary) hover:underline"
          >
            <RotateCcw className="size-3" /> Reset filters
          </button>
        </div>

        {exceedsLimit ? (
          <InlineNotice
            variant="error"
            message={`Audience exceeds the ${audience?.maxBatchSize ?? 100}-recipient batch limit. Narrow your filters before broadcasting.`}
            onDismiss={() => undefined}
            dismissLabel="Dismiss audience limit warning"
            className="flex items-start justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 px-3 py-2 text-xs text-(--status-cancelled-text)"
            dismissClassName="hidden"
          />
        ) : null}

        {isPlatformMode && insufficientBalance ? (
          <InlineNotice
            variant="error"
            message={`Insufficient SMS balance for this campaign. Estimated cost: ৳${formatCost(estimatedCost)} · Available: ৳${formatCost(smsBalance)}.`}
            onDismiss={() => undefined}
            dismissLabel="Dismiss insufficient balance warning"
            className="flex items-start justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 px-3 py-2 text-xs text-(--status-cancelled-text)"
            dismissClassName="hidden"
          />
        ) : null}

        {!audienceSynced ? (
          <InlineNotice
            variant="error"
            message="Audience is updating for the current product filter. Wait a moment before broadcasting."
            onDismiss={() => undefined}
            dismissLabel="Dismiss audience sync warning"
            className="flex items-start justify-between gap-3 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg)/40 px-3 py-2 text-xs text-(--status-pending-text)"
            dismissClassName="hidden"
          />
        ) : null}

        <div>
          <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <label className="text-sm font-semibold text-(--text-primary)">
                Message Template
              </label>
              <p className="text-xs text-(--text-muted)">
                Write it once — variables are dynamically swapped for each matched
                customer.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-(--text-muted)">
                Insert variable:
              </span>
              {VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setTemplate((prev) => `${prev} ${v}`)}
                  className="rounded border border-(--border-light) bg-(--bg-app) px-2 py-0.5 font-mono text-xs text-(--text-primary) hover:border-(--primary)"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={4}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) p-3 text-sm outline-none focus:border-(--primary)"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-(--text-muted)">
            <div className="flex items-center gap-3">
              <span>{smsStats.encoding}</span>
              <span>• {charCount} characters</span>
              <span>• {smsCount} SMS parts / recipient</span>
            </div>
            <div className="flex items-center gap-2">
              <span>
                Audience: <strong>{totalRecipients}</strong>
              </span>
              <span className="rounded bg-(--primary-soft) px-2 py-0.5 font-medium text-(--primary)">
                {totalRecipients} recipients · {smsCount} SMS parts/recipient
              </span>
              {isPlatformMode ? (
                <span className="rounded border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 font-medium text-(--text-primary) tabular-nums">
                  Est. cost: ৳{formatCost(estimatedCost)} · Balance: ৳{formatCost(smsBalance)}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {showSaveTemplate && (
          <div className="flex flex-col gap-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3 sm:flex-row sm:items-center">
            <label
              htmlFor="sms-template-name"
              className="text-xs font-semibold text-(--text-primary)"
            >
              {editingTemplateId === null
                ? "Create template name"
                : "Update template name"}
            </label>
            <input
              id="sms-template-name"
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void saveTemplate()
              }}
              placeholder="e.g. Payment Reminder"
              className="h-9 flex-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm outline-none focus:border-(--primary)"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowSaveTemplate(false)}
                className="h-9 rounded-md border border-(--border-light) px-3 text-sm text-(--text-primary)"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveTemplate()}
                disabled={savingTemplate || !templateName.trim() || !template.trim()}
                className="h-9 rounded-md bg-(--primary) px-3 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingTemplate
                  ? "Saving..."
                  : editingTemplateId === null
                    ? "Create Template"
                    : "Update Template"}
              </button>
            </div>
            {saveError && (
              <p className="text-xs text-(--status-cancelled-text) sm:basis-full">{saveError}</p>
            )}
          </div>
        )}

        <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-(--text-primary)">
              Recipient Handset View{" "}
              <span className="ml-1 rounded border border-(--border-light) bg-(--bg-surface) px-1.5 py-0.5 text-xs text-(--text-muted)">
                Live Preview
              </span>
            </span>
            <span className="text-xs text-(--text-muted)">
              Sender ID: {senderLabel}
            </span>
          </div>
          <div className="max-w-sm rounded-md border border-(--border-light) bg-(--bg-surface) p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1 text-xs font-bold text-(--text-primary)">
                <Smartphone className="size-3 text-(--primary)" /> {senderLabel} SMS
              </span>
              <span className="text-xs text-(--text-muted)">Just now</span>
            </div>
            <div className="rounded-md bg-(--primary-soft) p-2.5 text-sm text-(--text-primary)">
              {previewText}
            </div>
            <p className="mt-2 text-center text-xs text-(--text-muted)">
              {gatewayStatusLabel}
            </p>
          </div>
        </div>

        {testNotice ? (
          <InlineNotice
            variant={testNotice.variant}
            message={testNotice.message}
            onDismiss={() => setTestNotice(null)}
            dismissLabel="Dismiss test SMS notice"
            className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
              testNotice.variant === "success"
                ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/40 text-(--status-delivered-text)"
                : "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 text-(--status-cancelled-text)"
            }`}
            dismissClassName="text-current opacity-70 hover:opacity-100"
          />
        ) : null}

        {broadcastNotice ? (
          <InlineNotice
            variant={broadcastNotice.variant}
            message={broadcastNotice.message}
            onDismiss={() => setBroadcastNotice(null)}
            dismissLabel="Dismiss broadcast notice"
            className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
              broadcastNotice.variant === "success"
                ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/40 text-(--status-delivered-text)"
                : "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 text-(--status-cancelled-text)"
            }`}
            dismissClassName="text-current opacity-70 hover:opacity-100"
          />
        ) : null}

        {isPlatformMode ? (
          <p className="text-xs text-(--text-muted)">
            Test SMS uses your own BYO gateway only and never charges Platform SMS balance.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--border-light) pt-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openCreateTemplate}
              disabled={!canUpdate}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="size-4" /> New Template
            </button>
            <button
              type="button"
              onClick={openUpdateTemplate}
              disabled={!canUpdate || !canUpdateSelectedTemplate}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
              title={
                canUpdateSelectedTemplate
                  ? "Update the selected custom template"
                  : "Select a custom template to update"
              }
            >
              <Save className="size-4" /> Update Template
            </button>
            <button
              type="button"
              onClick={openDeleteTemplate}
              disabled={!canUpdate || !canUpdateSelectedTemplate}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--status-cancelled-text) hover:border-(--status-cancelled-bg) hover:bg-(--status-cancelled-bg)/40 disabled:cursor-not-allowed disabled:opacity-50"
              title={
                canUpdateSelectedTemplate
                  ? "Delete the selected custom template"
                  : "Select a custom template to delete"
              }
            >
              <Trash2 className="size-4" /> Delete Template
            </button>
            <div className="flex items-center gap-2">
              <input
                type="tel"
                value={testMobile}
                onChange={(event) => setTestMobile(event.target.value)}
                placeholder="01XXXXXXXXX"
                aria-label="Test SMS mobile number"
                className="h-9 w-36 rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
              />
              <button
                type="button"
                onClick={() => void handleSendTestSms()}
                disabled={!canUpdate || testSmsMutation.isPending}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
                title={isPlatformMode ? "Test SMS uses your own BYO gateway credentials only (not Platform SMS)." : "Send a test SMS using your own gateway"}
              >
                <Send className="size-4" />
                {testSmsMutation.isPending ? "Sending..." : "Send Test SMS to My Number"}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowBroadcastConfirm(true)}
            disabled={!canBroadcast}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="size-4" /> Broadcast Campaign
          </button>
        </div>
      </div>

      <ConfirmationDialog
        open={showBroadcastConfirm}
        title="Broadcast SMS Campaign"
        variant="warning"
        icon={MessageSquare}
        confirmLabel={broadcastMutation.isPending ? "Broadcasting..." : "Broadcast"}
        cancelLabel="Cancel"
        isPending={broadcastMutation.isPending}
        errorMessage={
          broadcastNotice?.variant === "error" ? broadcastNotice.message : null
        }
        description={
          <div className="space-y-2">
            <p>
              Send this campaign to <strong>{totalRecipients}</strong> recipient
              {totalRecipients === 1 ? "" : "s"} matching the current filters?
            </p>
            {isPlatformMode ? (
              <p className="text-xs text-(--text-muted) tabular-nums">
                Estimated max cost: <strong className="text-(--text-primary)">৳{formatCost(estimatedCost)}</strong> (charged only for delivered sends; failed sends are refunded).
              </p>
            ) : null}
            <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-2 text-xs text-(--text-primary)">
              <p className="mb-1 font-semibold text-(--text-muted)">Message preview</p>
              <p className="whitespace-pre-wrap">{previewText}</p>
            </div>
          </div>
        }
        onCancel={() => {
          if (!broadcastMutation.isPending) setShowBroadcastConfirm(false)
        }}
        onConfirm={() => void handleBroadcast()}
      />

      <ConfirmationDialog
        open={showDeleteConfirm}
        title="Delete SMS Template"
        variant="danger"
        icon={Trash2}
        confirmLabel={deletingTemplate ? "Deleting..." : "Delete"}
        cancelLabel="Cancel"
        isPending={deletingTemplate}
        errorMessage={deleteError}
        description={
          <p>
            Are you sure you want to delete the template{" "}
            <strong>&ldquo;{selectedTemplate?.name}&rdquo;</strong>? This action
            cannot be undone.
          </p>
        }
        onCancel={() => {
          if (!deletingTemplate) {
            setShowDeleteConfirm(false)
            setDeleteError("")
          }
        }}
        onConfirm={() => void confirmDeleteTemplate()}
      />
    </div>
  )
}
