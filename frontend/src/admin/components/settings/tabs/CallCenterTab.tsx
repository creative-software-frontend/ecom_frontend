import { useMemo, useState } from "react"
import { Activity, CheckCircle2, Info, Phone, PhoneCall, Wallet } from "lucide-react"
import { useSearchParams } from "react-router"
import { SettingsLayout } from "../SettingsLayout"
import { PaymentCard } from "../../PaymentCard"
import type { PaymentMethod } from "../../PaymentCard"
import { InlineNotice } from "../../common/InlineNotice"
import { StatusBadge } from "../../common/StatusBadge"
import { AiAutoCallSection } from "./call-center/AiAutoCallSection"
import { CallHistorySection } from "./call-center/CallHistorySection"
import { HumanCallSection } from "./call-center/HumanCallSection"
import { LiveAiSection } from "./call-center/LiveAiSection"
import { NumberSetupSection } from "./call-center/NumberSetupSection"
import {
  CALL_CENTER_SECTIONS,
  CALL_DASHBOARD_SNAPSHOTS,
  DEFAULT_HUMAN_CALL_SETTINGS,
  DEFAULT_LIVE_AI_SETTINGS,
  DEFAULT_NUMBER_SETUP,
  HUMAN_TEAM_MEMBERS,
  SAMPLE_HUMAN_CALL_TASKS,
  SAMPLE_LIVE_AI_CALLS,
  formatBdtAmount,
  type CallCenterSection,
  type HumanCallSettings,
  type HumanCallTask,
  type LiveAiSettings,
} from "./call-center/callCenterMock"

function isSection(value: string | null): value is CallCenterSection {
  return CALL_CENTER_SECTIONS.some((section) => section.id === value)
}

type NoticeState = { variant: "success" | "error"; message: string } | null

export default function CallCenterTab() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawSection = searchParams.get("section")
  const activeSection: CallCenterSection = isSection(rawSection) ? rawSection : "ai-auto-call"

  const [showSample, setShowSample] = useState(true)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("qr")
  const [notice, setNotice] = useState<NoticeState>(null)
  const [rechargeAmount, setRechargeAmount] = useState("500")
  const [rechargeMethod, setRechargeMethod] = useState<"bkash" | "nagad" | "qr">("bkash")
  const [rechargeTrxId, setRechargeTrxId] = useState("")
  const [humanTasks, setHumanTasks] = useState<HumanCallTask[]>(SAMPLE_HUMAN_CALL_TASKS)
  const [humanSettings, setHumanSettings] = useState<HumanCallSettings>(DEFAULT_HUMAN_CALL_SETTINGS)
  const [liveAiSettings, setLiveAiSettings] = useState<LiveAiSettings>(DEFAULT_LIVE_AI_SETTINGS)

  const callBalance = 245
  const callBalanceLabel = formatBdtAmount(callBalance)
  const todayCalls = CALL_DASHBOARD_SNAPSHOTS.today.totalCalls
  const displayedCallsToday = showSample ? todayCalls : 0

  const sectionLabel = useMemo(
    () => CALL_CENTER_SECTIONS.find((section) => section.id === activeSection)?.label ?? "AI Auto Call",
    [activeSection]
  )

  const setSection = (section: CallCenterSection) => {
    const next = new URLSearchParams(searchParams)
    next.set("section", section)
    setSearchParams(next, { replace: true })
  }

  const scrollToRecharge = () => {
    document.getElementById("call-recharge-section")?.scrollIntoView({ behavior: "smooth" })
  }

  const openNumberSetup = () => {
    setSection("number-setup")
  }

  const handlePreviewRecharge = () => {
    setNotice({
      variant: "success",
      message:
        "Preview mode: Call Balance recharge is not connected to a backend API yet. SMS balance is never modified.",
    })
  }

  return (
    <SettingsLayout activeTab="call-center">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-(--text-primary)">Call Center</h1>
              <span className="inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
                UI Preview
              </span>
            </div>
            <p className="mt-0.5 text-sm text-(--text-muted)">
              Manage AI auto calls, human calls, calling numbers, history, and call balance in one place.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              aria-pressed={!showSample}
              onClick={() => setShowSample((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              {showSample ? "Preview empty state" : "Preview sample data"}
            </button>
            <button
              type="button"
              onClick={openNumberSetup}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              <Phone className="size-4 text-(--text-muted)" />
              Number Setup
            </button>
            <button
              type="button"
              onClick={scrollToRecharge}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
            >
              <CheckCircle2 className="size-4" />
              Recharge Balance
            </button>
          </div>
        </div>

        {notice ? (
          <InlineNotice
            variant={notice.variant}
            message={notice.message}
            onDismiss={() => setNotice(null)}
            dismissLabel="Dismiss notice"
            className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
              notice.variant === "success"
                ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 text-(--status-delivered-text)"
                : "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 text-(--status-cancelled-text)"
            }`}
            dismissClassName="shrink-0 text-xs font-medium underline underline-offset-2"
          />
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Call Balance</p>
                <p className="mt-2 text-2xl font-bold text-(--text-primary) tabular-nums">{callBalanceLabel}</p>
                <p className="mt-1 text-xs text-(--text-muted)">Available for outgoing call charges</p>
              </div>
              <span className="inline-flex size-9 items-center justify-center rounded-md bg-(--primary-soft) text-(--primary)">
                <Wallet className="size-4" />
              </span>
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Calling Line</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusBadge variant="active" label="Active" />
                  <span className="text-sm font-medium text-(--text-primary)">Default Number</span>
                </div>
                <p className="mt-2 text-xs text-(--text-muted) tabular-nums">{DEFAULT_NUMBER_SETUP.defaultNumber}</p>
              </div>
              <span className="inline-flex size-9 items-center justify-center rounded-md bg-(--bg-surface-hover) text-(--text-primary)">
                <PhoneCall className="size-4" />
              </span>
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">Calls Today</p>
                <p className="mt-2 text-2xl font-bold text-(--text-primary) tabular-nums">{displayedCallsToday}</p>
                <p className="mt-1 text-xs text-(--text-muted)">
                  {showSample ? "Based on today’s preview snapshot" : "Sample data is hidden"}
                </p>
              </div>
              <span className="inline-flex size-9 items-center justify-center rounded-md bg-(--bg-surface-hover) text-(--text-primary)">
                <Activity className="size-4" />
              </span>
            </div>
          </div>
        </div>

        <nav aria-label="Call center sections" className="overflow-x-auto border-b border-(--border-light)">
          <div className="flex min-w-max gap-0">
            {CALL_CENTER_SECTIONS.map((section) => {
              const isActive = section.id === activeSection
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setSection(section.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "border-primary text-primary"
                      : "border-transparent text-(--text-muted) hover:text-(--text-primary)"
                  }`}
                >
                  {section.label}
                </button>
              )
            })}
          </div>
        </nav>

        <div className="space-y-6">
          {activeSection === "ai-auto-call" ? (
            <AiAutoCallSection showSample={showSample} callBalanceLabel={callBalanceLabel} />
          ) : null}
          {activeSection === "number-setup" ? <NumberSetupSection /> : null}
          {activeSection === "call-history" ? <CallHistorySection showSample={showSample} /> : null}
          {activeSection === "human-call" ? (
            <HumanCallSection
              showSample={showSample}
              tasks={humanTasks}
              onTasksChange={setHumanTasks}
              settings={humanSettings}
              onSettingsChange={setHumanSettings}
              teamMembers={HUMAN_TEAM_MEMBERS}
            />
          ) : null}
          {activeSection === "live-ai" ? (
            <LiveAiSection
              showSample={showSample}
              settings={liveAiSettings}
              onSettingsChange={setLiveAiSettings}
              calls={SAMPLE_LIVE_AI_CALLS}
            />
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" id="call-recharge-section">
          <PaymentCard
            method={paymentMethod}
            onMethodChange={setPaymentMethod}
            onHistoryClick={() =>
              setNotice({
                variant: "success",
                message: "Preview mode: recharge history navigation is disabled in Call Center.",
              })
            }
          />

          <div className="scroll-mt-20 rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-(--text-primary)">Call Balance Recharge</h2>
                <p className="mt-0.5 text-xs text-(--text-muted)">
                  Add balance for AI and call-center usage. Preview only.
                </p>
              </div>
              <span className="inline-flex size-9 items-center justify-center rounded-md bg-(--primary-soft) text-(--primary)">
                <Wallet className="size-4" />
              </span>
            </div>

            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Recharge amount (BDT)</span>
                <input
                  value={rechargeAmount}
                  onChange={(e) => setRechargeAmount(e.target.value)}
                  inputMode="numeric"
                  placeholder="500"
                  className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                />
              </label>

              <div>
                <p className="mb-1.5 block text-xs font-medium text-(--text-primary)">Payment method</p>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ["bkash", "bKash"],
                    ["nagad", "Nagad"],
                    ["qr", "Bangla QR"],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setRechargeMethod(value)
                        if (value === "qr") setPaymentMethod("qr")
                        if (value === "bkash") setPaymentMethod("bkash")
                        if (value === "nagad") setPaymentMethod("nagad")
                      }}
                      className={`h-9 rounded-md border text-xs font-semibold transition-colors ${
                        rechargeMethod === value
                          ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
                          : "border-(--border-light) text-(--text-muted) hover:bg-(--bg-app)"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Transaction ID (preview)</span>
                <input
                  value={rechargeTrxId}
                  onChange={(e) => setRechargeTrxId(e.target.value)}
                  placeholder="e.g. BHX7A2K9L"
                  className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                />
              </label>

              <div className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-3 text-xs text-(--text-muted)">
                <p>
                  Selected method: <span className="font-medium text-(--text-primary)">{rechargeMethod.toUpperCase()}</span>
                </p>
                <p className="mt-1">
                  Amount preview:{" "}
                  <span className="font-medium text-(--text-primary) tabular-nums">
                    {rechargeAmount.trim() ? `৳${rechargeAmount.trim()}` : "৳0"}
                  </span>
                </p>
                <p className="mt-1">
                  TrxID: <span className="font-medium text-(--text-primary)">{rechargeTrxId.trim() || "Not provided"}</span>
                </p>
              </div>

              <div className="flex items-start gap-2 rounded-md border border-(--status-confirmed-bg) bg-(--status-confirmed-bg)/40 p-3 text-(--status-confirmed-text)">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p className="text-xs leading-relaxed">
                  This Call Center recharge form is a UI preview. It does not submit to SMS recharge APIs and does not change SMS balance.
                </p>
              </div>

              <button
                type="button"
                onClick={handlePreviewRecharge}
                className="inline-flex h-10 w-full items-center justify-center rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
              >
                Submit Call Recharge
              </button>
            </div>
          </div>
        </div>

        <p className="text-xs text-(--text-muted)">
          Active section: <span className="font-medium text-(--text-primary)">{sectionLabel}</span>. Human Call and Live AI are UI previews in this step.
        </p>
      </div>
    </SettingsLayout>
  )
}
