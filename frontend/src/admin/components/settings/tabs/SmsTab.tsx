import { useState } from "react"
import { CheckCircle2, Info, Key, Radio, Wallet } from "lucide-react"
import { SettingsLayout } from "../SettingsLayout"
import { SmsCampaignCard } from "./sms/SmsCampaignCard.tsx"
import { PaymentCard } from "../../PaymentCard.tsx"
import { SmsRechargeCard } from "../../RechargeCard.tsx"
import { SmsLogsTable } from "./sms/SmsLogsTable"
import type { PaymentMethod } from "../../PaymentCard"
import { useNavigate } from "react-router"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../../common/StatusBadge"
import { useSmsGatewayQuery } from "../../../hooks/useSmsGatewayQuery"
import { useShopBalanceQuery } from "../../../hooks/useRechargeQuery"
import { formatTaka } from "../../../lib/orderStatus"
import type { SmsGatewayStatus } from "../../../types/smsGateway"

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
  const navigate = useNavigate()
  const gatewayQuery = useSmsGatewayQuery()
  const balanceQuery = useShopBalanceQuery()
  const smsBalance = balanceQuery.data?.smsBalance ?? 0

  const statusMeta = gatewayQuery.isError
    ? { label: "Unavailable", variant: "warning" as const }
    : gatewayQuery.isLoading
      ? { label: "Checking…", variant: "info" as const }
      : (STATUS_META[gatewayQuery.data?.status ?? "not_connected"] ??
        STATUS_META.not_connected)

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
                // স্ক্রল করে রিচার্জ ফর্মে নিয়ে যাবে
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
                  Available for SMS campaigns and alerts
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
                  {gatewayQuery.data?.status === "connected"
                    ? "Gateway is ready to send messages."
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
