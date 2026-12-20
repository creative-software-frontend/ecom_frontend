import { useState } from "react"
import { Phone, Server } from "lucide-react"
import { InlineNotice } from "../../../common/InlineNotice"
import {
  DEFAULT_NUMBER_SETUP,
  type NumberSetupSettings,
} from "./callCenterMock"

type NoticeState = { variant: "success" | "error"; message: string } | null

export function NumberSetupSection() {
  const [draft, setDraft] = useState<NumberSetupSettings>(DEFAULT_NUMBER_SETUP)
  const [saved, setSaved] = useState<NumberSetupSettings>(DEFAULT_NUMBER_SETUP)
  const [notice, setNotice] = useState<NoticeState>(null)

  const save = () => {
    if (draft.mode === "sip") {
      if (!draft.sipHost.trim() || !draft.sipUsername.trim() || !draft.sipCallerId.trim()) {
        setNotice({
          variant: "error",
          message: "Please fill SIP Host, Username, and Caller ID before saving the SIP preview setup.",
        })
        return
      }
    }
    setSaved(draft)
    setNotice({
      variant: "success",
      message:
        draft.mode === "default"
          ? "Preview saved: default number will be used for outgoing calls."
          : "Preview saved: SIP trunk settings stored locally for this UI preview only.",
    })
  }

  return (
    <div className="space-y-6">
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

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <h2 className="text-sm font-semibold text-(--text-primary)">Calling Number Setup</h2>
        <p className="mt-1 text-xs text-(--text-muted)">
          Choose the number source for AI auto calls and future call-center actions. This is a UI preview only.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <label
            className={`cursor-pointer rounded-md border p-4 transition-colors ${
              draft.mode === "default"
                ? "border-(--primary) bg-(--primary-soft)"
                : "border-(--border-light) bg-(--bg-surface) hover:bg-(--bg-surface-hover)"
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="call-number-mode"
                checked={draft.mode === "default"}
                onChange={() => setDraft((prev) => ({ ...prev, mode: "default" }))}
                className="mt-1 size-4 accent-(--primary)"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Phone className="size-4 text-(--primary)" />
                  <p className="text-sm font-semibold text-(--text-primary)">Default number (ours)</p>
                </div>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Billed per minute from Call Balance. Outgoing calls only.
                </p>
                <div className="mt-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2">
                  <p className="text-xs text-(--text-muted)">Active number</p>
                  <p className="mt-0.5 text-sm font-semibold text-(--text-primary) tabular-nums">
                    {draft.defaultNumber}
                  </p>
                </div>
              </div>
            </div>
          </label>

          <label
            className={`cursor-pointer rounded-md border p-4 transition-colors ${
              draft.mode === "sip"
                ? "border-(--primary) bg-(--primary-soft)"
                : "border-(--border-light) bg-(--bg-surface) hover:bg-(--bg-surface-hover)"
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="call-number-mode"
                checked={draft.mode === "sip"}
                onChange={() => setDraft((prev) => ({ ...prev, mode: "sip" }))}
                className="mt-1 size-4 accent-(--primary)"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Server className="size-4 text-(--primary)" />
                  <p className="text-sm font-semibold text-(--text-primary)">My own SIP trunk</p>
                </div>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Billed by your provider. Supports inbound callbacks.
                </p>
                <p className="mt-3 text-xs text-(--text-muted)">
                  Configure host, credentials, and caller ID below.
                </p>
              </div>
            </div>
          </label>
        </div>
      </div>

      {draft.mode === "sip" ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
          <h3 className="text-sm font-semibold text-(--text-primary)">SIP trunk details</h3>
          <p className="mt-1 text-xs text-(--text-muted)">
            Credentials are preview-only and are not sent to any backend.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="SIP Host"
              value={draft.sipHost}
              onChange={(value) => setDraft((prev) => ({ ...prev, sipHost: value }))}
              placeholder="sip.provider.com"
            />
            <Field
              label="Port"
              value={draft.sipPort}
              onChange={(value) => setDraft((prev) => ({ ...prev, sipPort: value }))}
              placeholder="5060"
            />
            <Field
              label="Username"
              value={draft.sipUsername}
              onChange={(value) => setDraft((prev) => ({ ...prev, sipUsername: value }))}
              placeholder="sip-user"
            />
            <Field
              label="SIP Password"
              value=""
              onChange={() => undefined}
              placeholder="Enter password (write-only preview)"
              type="password"
              disabled
              hint="Write-only in real setup. Not stored in this preview."
            />
            <div className="sm:col-span-2">
              <Field
                label="Caller ID"
                value={draft.sipCallerId}
                onChange={(value) => setDraft((prev) => ({ ...prev, sipCallerId: value }))}
                placeholder="096XXXXXXXX or +8801XXXXXXXXX"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
          <h3 className="text-sm font-semibold text-(--text-primary)">Default line summary</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SummaryItem label="Provider" value="Platform default" />
            <SummaryItem label="Billing" value="Per minute from Call Balance" />
            <SummaryItem label="Direction" value="Outgoing only" />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-(--text-muted)">
          Current preview mode:{" "}
          <span className="font-medium text-(--text-primary)">
            {saved.mode === "default" ? "Default number (ours)" : "My own SIP trunk"}
          </span>
        </p>
        <button
          type="button"
          onClick={save}
          className="inline-flex h-9 items-center justify-center rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
        >
          Save number setup
        </button>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  disabled = false,
  hint,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: "text" | "password"
  disabled?: boolean
  hint?: string
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary) disabled:cursor-not-allowed disabled:bg-(--bg-app) disabled:text-(--text-muted)"
      />
      {hint ? <span className="mt-1 block text-xs text-(--text-muted)">{hint}</span> : null}
    </label>
  )
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2">
      <p className="text-xs text-(--text-muted)">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-(--text-primary)">{value}</p>
    </div>
  )
}
