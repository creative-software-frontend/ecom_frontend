import { useState } from "react"
import { Link2 } from "lucide-react"
import { DialogShell } from "../common/DialogShell"
import { ErrorState } from "../common/ErrorState"
import { LoadingState } from "../common/LoadingState"
import { useEscapeKey } from "../../hooks/useEscapeKey"
import { getErrorMessage } from "../../lib/errors"
import type { OAuthSessionData, OAuthTarget } from "../../types/automationOAuth"

const TARGET_COPY: Record<OAuthTarget, { title: string; description: string }> = {
  meta_ads: {
    title: "Select Meta Ad Account",
    description: "Choose the Meta Ad Account to connect for spend tracking.",
  },
  messenger: {
    title: "Select Facebook Page",
    description: "Choose the Facebook Page whose Messenger chats appear in your inbox.",
  },
  instagram: {
    title: "Select Instagram Business Account",
    description: "Choose the Instagram Business Account linked to your Facebook Page.",
  },
  whatsapp: {
    title: "Select WhatsApp Business Number",
    description: "Choose the WhatsApp Business number to connect to your inbox.",
  },
  tiktok: {
    title: "Confirm TikTok Account",
    description: "Confirm the TikTok account authorized for your inbox.",
  },
}

type OAuthAccountPickerModalProps = {
  session: OAuthSessionData | undefined
  isPending: boolean
  isError: boolean
  error: unknown
  isCompleting: boolean
  errorMessage: string | null
  onRetry: () => void
  onClose: () => void
  onComplete: (sessionId: string, candidateId?: string) => void
}

export function OAuthAccountPickerModal({
  session,
  isPending,
  isError,
  error,
  isCompleting,
  errorMessage,
  onRetry,
  onClose,
  onComplete,
}: OAuthAccountPickerModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const busy = isCompleting || isPending
  useEscapeKey(onClose, !busy)

  const copy = session ? TARGET_COPY[session.target] : null
  const candidates = session?.candidates ?? []
  const effectiveId = selectedId ?? candidates[0]?.id ?? null

  return (
    <DialogShell
      title={copy?.title ?? "Select account"}
      subtitle={
        <p className="mt-0.5 text-xs text-(--text-muted)">
          {copy?.description ?? "Confirm the account to connect."}
        </p>
      }
      icon={<Link2 className="size-4" />}
      titleId="oauth-account-picker-title"
      closeDisabled={busy}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <div className="space-y-4 px-5 py-4">
        {isPending ? (
          <LoadingState className="py-8 text-center text-sm text-(--text-muted)">
            Loading connected accounts…
          </LoadingState>
        ) : isError ? (
          <ErrorState
            className="space-y-3 py-4 text-sm text-(--status-cancelled-text)"
            message={getErrorMessage(error, "Could not load OAuth session.")}
            onRetry={onRetry}
            buttonClassName="rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
            role="alert"
          />
        ) : candidates.length === 0 ? (
          <p className="py-6 text-center text-sm text-(--text-muted)">
            No connected accounts were found for this login.
          </p>
        ) : (
          <fieldset className="space-y-2">
            <legend className="sr-only">Connected accounts</legend>
            {candidates.map((candidate) => {
              const checked = effectiveId === candidate.id
              return (
                <label
                  key={candidate.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                    checked
                      ? "border-(--primary) bg-(--primary-soft)"
                      : "border-(--border-light) bg-(--bg-app) hover:bg-(--bg-surface-hover)"
                  }`}
                >
                  <input
                    type="radio"
                    name="oauth-candidate"
                    value={candidate.id}
                    checked={checked}
                    onChange={() => setSelectedId(candidate.id)}
                    disabled={busy}
                    className="mt-0.5 size-4 accent-(--primary)"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-(--text-primary)">
                      {candidate.name}
                    </span>
                    {candidate.handle ? (
                      <span className="mt-0.5 block truncate text-xs text-(--text-muted)">
                        {candidate.handle}
                      </span>
                    ) : null}
                    <span className="mt-1 block truncate font-mono text-xs tabular-nums text-(--text-muted)">
                      {candidate.externalId}
                    </span>
                  </span>
                </label>
              )
            })}
          </fieldset>
        )}

        {errorMessage ? (
          <p
            role="alert"
            className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
          >
            {errorMessage}
          </p>
        ) : null}
      </div>

      <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy || !session || !effectiveId}
          onClick={() => {
            if (session && effectiveId) onComplete(session.id, effectiveId)
          }}
          className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Connecting…" : "Connect selected account"}
        </button>
      </div>
    </DialogShell>
  )
}
