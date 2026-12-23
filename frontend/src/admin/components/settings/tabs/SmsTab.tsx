import { useState } from "react"
import { CheckCircle2, Info, Key, Radio, Wallet } from "lucide-react"
import { useNavigate } from "react-router"
import { SettingsLayout } from "../SettingsLayout"
import { SettingsCard } from "../SettingsLayout"
import { SmsCampaignCard } from "./sms/SmsCampaignCard.tsx"
import { PaymentCard } from "../../PaymentCard.tsx"
import { SmsRechargeCard } from "../../RechargeCard.tsx"
import { SmsLogsTable } from "./sms/SmsLogsTable"
import type { PaymentMethod } from "../../PaymentCard"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../../common/StatusBadge"
import { InlineNotice } from "../../common/InlineNotice"
import {
  useSmsGatewayQuery,
  useUpdateSmsModeMutation,
} from "../../../hooks/useSmsGatewayQuery"
import { formatTaka } from "../../../lib/orderStatus"
import { getErrorMessage } from "../../../lib/errors"
import type { SmsGatewayStatus, SmsProviderMode } from "../../../types/smsGateway"

function formatCost(value: unknown): string {
  const amount = Number(value ?? 0)
  return (Number.isFinite(amount) ? amount : 0).toFixed(2)
}

const STATUS_META: Record<
  SmsGatewayStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  connected: { label: "Connected", variant: "success" },
  ready: { label: "Ready", variant: "info" },
  not_connected: { label: "Not Configured", variant: "inactive" },
  error: { label: "Error", variant: "danger" },
}

export default function SmsTab() {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("qr")
  const [modeNotice, setModeNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
  const navigate = useNavigate()
  const gatewayQuery = useSmsGatewayQuery()
  const modeMutation = useUpdateSmsModeMutation()

  const gateway = gatewayQuery.data
  const rawSmsBalance = Number(gateway?.smsBalance ?? 0)
  const smsBalance = Number.isFinite(rawSmsBalance) ? rawSmsBalance : 0
  const smsMode: SmsProviderMode = gateway?.smsMode ?? "own_gateway"
  const platformSmsAvailable = gateway?.platformSmsAvailable === true
  const rawPlatformRate = Number(gateway?.platformSmsRatePerPart ?? 0)
  const platformRate = Number.isFinite(rawPlatformRate) ? rawPlatformRate : 0

  const statusMeta = gatewayQuery.isError
    ? { label: "Unavailable", variant: "warning" as const }
    : gatewayQuery.isLoading
      ? { label: "Checking…", variant: "info" as const }
      : isPlatformModeLabel(smsMode, platformSmsAvailable) ??
        (STATUS_META[gateway?.status ?? "not_connected"] ?? STATUS_META.not_connected)

  function handleModeChange(nextMode: SmsProviderMode) {
    if (nextMode === smsMode || modeMutation.isPending) return
    setModeNotice(null)
    modeMutation.mutate(nextMode, {
      onSuccess: () => {
        setModeNotice({
          variant: "success",
          message:
            nextMode === "platform_sms"
              ? "SMS mode switched to Platform SMS (wallet billing)."
              : "SMS mode switched to Own Gateway (BYO).",
        })
      },
      onError: (error) => {
        setModeNotice({
          variant: "error",
          message: getErrorMessage(error, "Could not update SMS mode."),
        })
      },
    })
  }

  return (
    <SettingsLayout activeTab="sms">
      <div className="space-y-6">
        {/* Header Section */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-(--text-primary)">
              SMS Management
            </h1>
            <p className="mt-0.5 text-sm text-(--text-muted)">
              Send bulk messages, customize dynamic Bengali variables, and top
              up gateway balance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => navigate("/shop/settings/sms/gateway")}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              <Key className="size-4 text-(--text-muted)" /> Gateway API
            </button>
            <button
              onClick={() => {
                document
                  .getElementById("recharge-section")
                  ?.scrollIntoView({ behavior: "smooth" })
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
            >
              <CheckCircle2 className="size-4" /> Recharge Balance
            </button>
          </div>
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  SMS Balance
                </p>
                <p className="mt-2 text-2xl font-bold text-(--text-primary) tabular-nums">
                  {formatTaka(smsBalance)}
                </p>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Available for Platform SMS billing
                </p>
              </div>
              <span className="inline-flex size-9 items-center justify-center rounded-md bg-(--primary-soft) text-(--primary)">
                <Wallet className="size-4" />
              </span>
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  Gateway Status
                </p>
                <div className="mt-2">
                  <StatusBadge
                    variant={statusMeta.variant}
                    label={statusMeta.label}
                    ariaLive="polite"
                  />
                </div>
                <p className="mt-2 text-xs text-(--text-muted)">
                  {smsMode === "platform_sms"
                    ? platformSmsAvailable
                      ? "Using Platform SMS wallet billing."
                      : "Platform SMS is unavailable. Switch to Own Gateway."
                    : gateway?.status === "connected"
                      ? "Your own gateway is ready to send messages."
                      : "Configure Gateway API to start sending SMS."}
                </p>
              </div>
              <span className="inline-flex size-9 items-center justify-center rounded-md bg-(--bg-surface-hover) text-(--text-primary)">
                <Radio className="size-4" />
              </span>
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  Setup Hint
                </p>
                <p className="mt-2 text-sm font-medium text-(--text-primary)">
                  Keep templates and balance ready
                </p>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Use Gateway API for sender setup and review logs before bulk campaigns.
                </p>
              </div>
              <span className="inline-flex size-9 items-center justify-center rounded-md bg-(--bg-surface-hover) text-(--text-primary)">
                <Info className="size-4" />
              </span>
            </div>
          </div>
        </div>

        <SettingsCard
          title="SMS Sending Mode"
          description="Choose how order and campaign SMS are sent. Modes do not fall back to each other."
        >
          <div className="grid gap-3 md:grid-cols-2">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                smsMode === "own_gateway"
                  ? "border-(--primary) bg-(--primary-soft)"
                  : "border-(--border-light) bg-(--bg-app)"
              }`}
            >
              <input
                type="radio"
                name="smsMode"
                className="mt-1"
                checked={smsMode === "own_gateway"}
                onChange={() => handleModeChange("own_gateway")}
                disabled={modeMutation.isPending}
              />
              <div>
                <p className="text-sm font-medium text-(--text-primary)">
                  Own Gateway (BYO)
                </p>
                <p className="mt-0.5 text-xs text-(--text-muted)">
                  Uses your configured gateway credentials. No wallet deduction.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 rounded-md border p-3 transition-colors ${
                smsMode === "platform_sms"
                  ? "border-(--primary) bg-(--primary-soft)"
                  : "border-(--border-light) bg-(--bg-app)"
              } ${!platformSmsAvailable && smsMode !== "platform_sms" ? "opacity-70" : "cursor-pointer"}`}
            >
              <input
                type="radio"
                name="smsMode"
                className="mt-1"
                checked={smsMode === "platform_sms"}
                onChange={() => handleModeChange("platform_sms")}
                disabled={modeMutation.isPending || (!platformSmsAvailable && smsMode !== "platform_sms")}
              />
              <div>
                <p className="text-sm font-medium text-(--text-primary)">
                  Platform SMS (Wallet)
                </p>
                <p className="mt-0.5 text-xs text-(--text-muted)">
                  Uses the platform gateway and deducts SMS balance per delivered SMS part.
                </p>
                {!platformSmsAvailable ? (
                  <p className="mt-1 text-xs text-(--status-pending-text)">
                    Platform SMS is not available right now.
                  </p>
                ) : null}
              </div>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-(--text-muted)">
            <span className="rounded-md border border-(--border-light) bg-(--bg-app) px-2 py-1 tabular-nums">
              SMS Balance: <span className="font-medium text-(--text-primary)">{formatTaka(smsBalance)}</span>
            </span>
            <span className="rounded-md border border-(--border-light) bg-(--bg-app) px-2 py-1 tabular-nums">
              Rate: <span className="font-medium text-(--text-primary)">৳{formatCost(platformRate)} / SMS part</span>
            </span>
            {gateway?.isLocked ? (
              <span className="text-(--status-pending-text)">
                Gateway credentials are locked; mode changes are disabled by policy.
              </span>
            ) : null}
          </div>

          {modeNotice ? (
            <div className="mt-3">
              <InlineNotice
                message={modeNotice.message}
                variant={modeNotice.variant}
                onDismiss={() => setModeNotice(null)}
                dismissLabel="Dismiss SMS mode notice"
                className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
                  modeNotice.variant === "success"
                    ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/40 text-(--status-delivered-text)"
                    : "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 text-(--status-cancelled-text)"
                }`}
                dismissClassName="text-current opacity-70 hover:opacity-100"
              />
            </div>
          ) : null}
        </SettingsCard>

        {/* 1. Bulk SMS Campaign Area (Full Width) */}
        <SmsCampaignCard />

        {/* 2. Payment & Recharge (2 Columns) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <PaymentCard
            method={paymentMethod}
            onMethodChange={setPaymentMethod}
            onHistoryClick={() =>
              navigate("/shop/recharge/history?purpose=sms")
            }
          />
          <div id="recharge-section" className="scroll-mt-20">
            <SmsRechargeCard
              method={paymentMethod}
              onMethodChange={setPaymentMethod}
            />
          </div>
        </div>
        {/* 3. Logs Table */}
        <SmsLogsTable />
      </div>
    </SettingsLayout>
  )
}

function isPlatformModeLabel(
  smsMode: SmsProviderMode,
  platformSmsAvailable: boolean
): { label: string; variant: StatusBadgeVariant } | null {
  if (smsMode !== "platform_sms") return null
  return platformSmsAvailable
    ? { label: "Platform SMS Ready", variant: "success" }
    : { label: "Platform SMS Unavailable", variant: "warning" }
}
