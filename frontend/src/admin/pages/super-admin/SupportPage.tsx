import { useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useSearchParams } from "react-router"
import {
  CheckCheck,
  Clock,
  ExternalLink,
  Image,
  Loader2,
  MessageCircle,
  Plus,
  RotateCcw,
  Search,
  Send,
  X,
} from "lucide-react"
import {
  superSupportApi,
  superSupportQueryKeys,
  TICKET_CATEGORIES,
  type SupportMessageDto,
  type SuperCreateTicketInput,
  type TicketCategory,
  type TicketStatus,
} from "../../api/supportApi"
import { superAdminApi } from "../../api/superAdminApi"
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
import { StatusBadge } from "../../components/common/StatusBadge"
import { DialogShell } from "../../components/common/DialogShell"
import { ImageUploadField } from "../../components/common/ImageUploadField"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { getErrorMessage } from "../../lib/errors"
import { formatTimestamp, relativeTime } from "../../lib/formatTime"
import { IMAGE_ACCEPT_ATTRIBUTE, validateImageFile } from "../../lib/imageUpload"
import { uploadImage } from "../../api/uploadApi"

type Notice = { tone: "success" | "error"; message: string }
type FilterTab = TicketStatus | "all"

const CATEGORY_LABELS: Record<string, string> = {
  pickup: "Pickup",
  delivery: "Delivery",
  payment: "Payment",
  billing: "Billing & charges",
  service: "Service",
  other: "Other",
}

const STATUS_VARIANT: Record<
  TicketStatus,
  "warning" | "success" | "inactive"
> = {
  open: "warning",
  answered: "success",
  closed: "inactive",
}

const TABS: { value: FilterTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "answered", label: "Answered" },
  { value: "closed", label: "Closed" },
]

const noticeClassName = (tone: Notice["tone"]) =>
  tone === "error"
    ? "flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-2 text-xs text-(--status-cancelled-text)"
    : "flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-4 py-2 text-xs text-(--status-delivered-text)"

export default function SupportPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialShopParam = searchParams.get("shopId")
  const initialShopId = initialShopParam && Number.isInteger(Number(initialShopParam)) && Number(initialShopParam) > 0
    ? Number(initialShopParam)
    : "all"
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<FilterTab>("all")
  const [shopId, setShopId] = useState<number | "all">(initialShopId)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [replyText, setReplyText] = useState("")
  const [replyAttachmentUrl, setReplyAttachmentUrl] = useState<string | null>(null)
  const [replyAttachmentError, setReplyAttachmentError] = useState<string | null>(null)
  const [uploadingAttachment, setUploadingAttachment] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [showNewModal, setShowNewModal] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const replyFileInputRef = useRef<HTMLInputElement>(null)
  const debouncedSearch = useDebouncedValue(search, 300)

  const shopsQuery = useQuery({
    queryKey: ["admin", "super", "shops", "list"],
    queryFn: ({ signal }) => superAdminApi.shops.list(signal),
  })



  const listParams = useMemo(
    () => ({
      q: debouncedSearch.trim() || undefined,
      status: statusFilter,
      shopId: shopId === "all" ? undefined : shopId,
    }),
    [debouncedSearch, statusFilter, shopId]
  )

  const listQuery = useQuery({
    queryKey: superSupportQueryKeys.list(listParams),
    queryFn: ({ signal }) => superSupportApi.list(listParams, signal),
    placeholderData: (previous) => previous,
  })

  const items = listQuery.data?.items ?? []
  const counts = listQuery.data?.counts ?? {
    total: 0,
    open: 0,
    answered: 0,
    closed: 0,
  }

  const effectiveSelectedId =
    selectedId !== null && items.some((ticket) => ticket.id === selectedId)
      ? selectedId
      : (items[0]?.id ?? null)

  const detailQuery = useQuery({
    queryKey: superSupportQueryKeys.detail(effectiveSelectedId ?? 0),
    queryFn: ({ signal }) => {
      if (effectiveSelectedId === null) throw new Error("Missing ticket id")
      return superSupportApi.get(effectiveSelectedId, signal)
    },
    enabled: effectiveSelectedId !== null,
  })
  const ticket = detailQuery.data ?? null

  const replyMutation = useMutation({
    mutationFn: ({
      id,
      message,
      attachmentUrl,
    }: {
      id: number
      message: string
      attachmentUrl: string | null
    }) => superSupportApi.reply(id, { message, attachmentUrl }),
    onSuccess: () => {
      setReplyText("")
      setReplyAttachmentUrl(null)
      setReplyAttachmentError(null)
      void queryClient.invalidateQueries({ queryKey: superSupportQueryKeys.all })
      setNotice({ tone: "success", message: "Reply sent to the shop." })
    },
    onError: (error) => {
      setNotice({
        tone: "error",
        message: getErrorMessage(error, "Failed to send the reply."),
      })
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: number
      status: TicketStatus
    }) => superSupportApi.updateStatus(id, status),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: superSupportQueryKeys.all })
      setNotice({
        tone: "success",
        message:
          updated.status === "closed" ? "Ticket closed." : "Ticket reopened.",
      })
    },
    onError: (error) => {
      setNotice({
        tone: "error",
        message: getErrorMessage(error, "Failed to update the ticket."),
      })
    },
  })

  const createMutation = useMutation({
    mutationFn: (input: SuperCreateTicketInput) => superSupportApi.create(input),
    onSuccess: (created) => {
      setCreateError(null)
      setShowNewModal(false)
      setStatusFilter("all")
      const targetShopId = created.shopId
      setShopId(targetShopId)
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.set("shopId", String(targetShopId))
        return next
      })
      setSelectedId(created.id)
      setReplyText("")
      setReplyAttachmentUrl(null)
      setReplyAttachmentError(null)
      void queryClient.invalidateQueries({ queryKey: superSupportQueryKeys.all })
      setNotice({
        tone: "success",
        message: `Message sent to ${created.shop?.name ?? "shop"}.`,
      })
    },
    onError: (error) => {
      setCreateError(getErrorMessage(error, "Failed to send the message."))
    },
  })

  function openNewTicket() {
    setCreateError(null)
    setNotice(null)
    setShowNewModal(true)
  }

  const messageCount = ticket?.messages.length ?? 0
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [effectiveSelectedId, messageCount])

  async function handleReplyAttachmentChange(file: File | null) {
    if (!file) return
    const validationMessage = validateImageFile(file)
    if (validationMessage) {
      setReplyAttachmentError(validationMessage)
      return
    }
    setReplyAttachmentError(null)
    setUploadingAttachment(true)
    try {
      const result = await uploadImage(file, "support")
      setReplyAttachmentUrl(result.url)
    } catch (uploadFailure: unknown) {
      setReplyAttachmentError(
        uploadFailure instanceof Error
          ? uploadFailure.message
          : "Upload failed. Please try again."
      )
    } finally {
      setUploadingAttachment(false)
    }
  }

  function handleSendReply() {
    const message = replyText.trim()
    if (
      (!message && !replyAttachmentUrl) ||
      ticket === null ||
      ticket.status === "closed" ||
      uploadingAttachment
    ) {
      return
    }
    replyMutation.mutate({
      id: ticket.id,
      message,
      attachmentUrl: replyAttachmentUrl,
    })
  }

  function tabCount(tab: FilterTab) {
    if (tab === "all") return counts.total
    return counts[tab]
  }

  return (
    <div className="admin-dashboard-content flex h-[calc(100dvh-56px-41px)] flex-col overflow-hidden">
      {/* ── Page Header ── */}
      <div className="flex flex-col gap-3 border-b border-(--border-light) bg-(--bg-surface) px-6 py-4 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-(--text-primary)">
            Support Inbox
          </h1>
          <p className="mt-0.5 text-xs text-(--text-muted)">
            Conversations with shops across the platform.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={shopId}
            onChange={(event) => {
              const next = event.target.value === "all" ? "all" : Number(event.target.value)
              setShopId(next)
              setSearchParams((prev) => {
                const params = new URLSearchParams(prev)
                if (next === "all") params.delete("shopId")
                else params.set("shopId", String(next))
                return params
              })
            }}
            aria-label="Filter by shop"
            className="h-8 rounded-md border border-(--border-light) bg-(--bg-app) px-2 text-xs text-(--text-primary) outline-none focus:border-primary"
          >
            <option value="all">All Shops</option>
            {(shopsQuery.data ?? []).map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openNewTicket}
            className="admin-template-button admin-template-button--primary flex h-8 items-center gap-1.5 px-3 text-xs"
          >
            <Plus className="size-3.5" />
            New Message
          </button>
          <span className="rounded-full bg-(--bg-app) px-2.5 py-1 text-xs font-medium text-(--text-muted) tabular-nums">
            Total {counts.total}
          </span>
          <span className="rounded-full bg-(--status-pending-bg) px-2.5 py-1 text-xs font-medium text-(--status-pending-text) tabular-nums">
            Open {counts.open}
          </span>
          <span className="rounded-full bg-(--status-delivered-bg) px-2.5 py-1 text-xs font-medium text-(--status-delivered-text) tabular-nums">
            Answered {counts.answered}
          </span>
          <span className="rounded-full bg-(--bg-app) px-2.5 py-1 text-xs font-medium text-(--text-muted) tabular-nums">
            Closed {counts.closed}
          </span>
        </div>
      </div>

      {notice && (
        <div className="border-b border-(--border-light) bg-(--bg-surface) px-6 py-2">
          <InlineNotice
            message={notice.message}
            variant={notice.tone}
            ariaLive={notice.tone === "error" ? "assertive" : "polite"}
            dismissLabel="Dismiss notification"
            onDismiss={() => setNotice(null)}
            className={noticeClassName(notice.tone)}
            dismissClassName="text-xs font-medium hover:underline"
          />
        </div>
      )}

      {/* ── Main Two-Panel Layout ── */}
      <div className="flex flex-1 overflow-hidden">
        {/* ── Left: Ticket List Panel ── */}
        <div className="flex w-80 shrink-0 flex-col border-r border-(--border-light) bg-(--bg-surface) lg:w-96">
          <div className="border-b border-(--border-light) px-3 py-3">
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 size-3.5 text-(--text-muted)" />
              <input
                type="search"
                placeholder="Search tickets"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-8 w-full rounded-md border border-(--border-light) bg-(--bg-app) pr-3 pl-9 text-xs text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>
          </div>

          <div className="flex gap-1 border-b border-(--border-light) px-3 py-2">
            {TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === tab.value
                    ? "bg-primary text-white"
                    : "text-(--text-muted) hover:bg-(--bg-app)"
                }`}
              >
                {tab.label} <span className="tabular-nums">{tabCount(tab.value)}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto">
            {listQuery.isLoading ? (
              <LoadingState
                className="flex justify-center px-4 py-16 text-xs text-(--text-muted)"
                ariaLabel="Loading support inbox"
              >
                Loading tickets…
              </LoadingState>
            ) : listQuery.error ? (
              <ErrorState
                className="space-y-3 px-4 py-12 text-center"
                messageClassName="text-xs text-(--text-muted)"
                buttonClassName="admin-template-button admin-template-button--secondary h-8 px-3 text-xs"
                message={getErrorMessage(listQuery.error, "Could not load tickets.")}
                onRetry={() => void listQuery.refetch()}
              />
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                <MessageCircle className="size-8 text-(--text-muted) opacity-40" />
                <p className="text-sm font-medium text-(--text-primary)">
                  No tickets found
                </p>
                <p className="text-xs text-(--text-muted)">
                  Try a different shop, status or search term.
                </p>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id)
                    setReplyText("")
                    setReplyAttachmentUrl(null)
                    setReplyAttachmentError(null)
                  }}
                  className={`w-full border-b border-(--border-light) px-4 py-3 text-left transition-colors ${
                    effectiveSelectedId === item.id
                      ? "border-l-2 border-l-primary bg-primary/5"
                      : "hover:bg-(--bg-app)"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-primary">
                      #{item.ticketNumber}
                    </span>
                    <StatusBadge
                      variant={STATUS_VARIANT[item.status]}
                      label={item.status}
                      className="capitalize"
                    />
                  </div>
                  {item.shop && (
                    <p className="mt-1 truncate text-xs text-(--text-muted)">
                      🏪 {item.shop.name}
                    </p>
                  )}
                  <p className="mt-1 line-clamp-1 text-xs font-medium text-(--text-primary)">
                    {item.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-(--text-muted)">
                    {item.preview ?? "No messages"}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* ── Right: Conversation Panel ── */}
        <div className="flex flex-1 flex-col bg-(--bg-app)">
          {ticket === null ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
              <div className="rounded-full bg-(--bg-surface) p-4">
                <MessageCircle className="size-8 text-(--text-muted) opacity-50" />
              </div>
              <p className="text-sm text-(--text-muted)">
                {effectiveSelectedId === null
                  ? "Choose a ticket to see the conversation."
                  : "Loading ticket…"}
              </p>
            </div>
          ) : detailQuery.isLoading ? (
            <LoadingState
              className="flex flex-1 items-center justify-center text-sm text-(--text-muted)"
              ariaLabel="Loading conversation"
            >
              Loading conversation…
            </LoadingState>
          ) : detailQuery.error ? (
            <ErrorState
              className="m-6 space-y-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-6 text-center"
              messageClassName="text-sm text-(--text-muted)"
              buttonClassName="admin-template-button admin-template-button--secondary h-8 px-3 text-xs"
              message={getErrorMessage(detailQuery.error, "Could not load this ticket.")}
              onRetry={() => void detailQuery.refetch()}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-(--border-light) bg-(--bg-surface) px-6 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-primary">
                      #{ticket.ticketNumber}
                    </span>
                    <h2 className="text-sm font-semibold text-(--text-primary)">
                      {ticket.title}
                    </h2>
                    <StatusBadge
                      variant={STATUS_VARIANT[ticket.status]}
                      label={ticket.status}
                      className="capitalize"
                    />
                  </div>
                  <p className="mt-1 text-xs text-(--text-muted)">
                    {ticket.shop && (
                      <span className="mr-2 font-medium text-(--text-primary)">
                        🏪 {ticket.shop.name}
                      </span>
                    )}
                    Started {formatTimestamp(ticket.createdAt)} · Category:{" "}
                    {CATEGORY_LABELS[ticket.category] ?? ticket.category}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({
                      id: ticket.id,
                      status: ticket.status === "closed" ? "open" : "closed",
                    })
                  }
                  className="admin-template-button admin-template-button--secondary h-8 shrink-0 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {ticket.status === "closed" ? (
                    <>
                      <RotateCcw className="size-3.5" />
                      Reopen Ticket
                    </>
                  ) : (
                    "Mark Closed"
                  )}
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
                {ticket.messages.map((message) => (
                  <ChatBubble key={message.id} message={message} />
                ))}
                <div ref={messagesEndRef} />
              </div>

              <div className="border-t border-(--border-light) bg-(--bg-surface) px-4 py-3">
                <textarea
                  rows={2}
                  placeholder="Type your reply here..."
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                      handleSendReply()
                    }
                  }}
                  disabled={
                    ticket.status === "closed" || replyMutation.isPending
                  }
                  className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
                />
                {ticket.status === "closed" && (
                  <p className="mt-1 text-xs text-(--text-muted)">
                    Reopen ticket to reply
                  </p>
                )}
                {replyAttachmentUrl && (
                  <div className="mt-2 flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-app) p-2">
                    <img
                      src={replyAttachmentUrl}
                      alt="Reply attachment preview"
                      className="size-12 rounded-md border border-(--border-light) object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-(--text-primary)">Attachment ready</p>
                      <p className="truncate text-xs text-(--text-muted)">{replyAttachmentUrl}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyAttachmentUrl(null)}
                      className="rounded p-1.5 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                      aria-label="Remove attachment"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                )}
                {replyAttachmentError && (
                  <InlineNotice
                    message={replyAttachmentError}
                    variant="error"
                    ariaLive="assertive"
                    dismissLabel="Dismiss upload error"
                    onDismiss={() => setReplyAttachmentError(null)}
                    className="mt-2 flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
                  />
                )}
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <input
                      ref={replyFileInputRef}
                      type="file"
                      accept={IMAGE_ACCEPT_ATTRIBUTE}
                      className="sr-only"
                      disabled={
                        ticket.status === "closed" ||
                        replyMutation.isPending ||
                        uploadingAttachment
                      }
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null
                        event.target.value = ""
                        void handleReplyAttachmentChange(file)
                      }}
                    />
                    <button
                      type="button"
                      title="Attach image"
                      disabled={
                        ticket.status === "closed" ||
                        replyMutation.isPending ||
                        uploadingAttachment
                      }
                      onClick={() => replyFileInputRef.current?.click()}
                      className="rounded p-1.5 text-(--text-muted) transition-colors hover:bg-(--bg-app) hover:text-(--text-primary) disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {uploadingAttachment ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Image className="size-4" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendReply}
                    disabled={
                      (!replyText.trim() && !replyAttachmentUrl) ||
                      ticket.status === "closed" ||
                      replyMutation.isPending ||
                      uploadingAttachment
                    }
                    className="admin-template-button admin-template-button--primary flex h-8 items-center gap-1.5 px-4 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="size-3.5" />
                    Send Reply
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {showNewModal && (
        <NewSupportMessageModal
          shops={(shopsQuery.data ?? []).map((shop) => ({ id: shop.id, name: shop.name }))}
          initialShopId={shopId === "all" ? null : shopId}
          onClose={() => setShowNewModal(false)}
          onCreate={(input) => createMutation.mutate(input)}
          isPending={createMutation.isPending}
          errorMessage={createError}
          onDismissError={() => setCreateError(null)}
        />
      )}
    </div>
  )
}

function ChatBubble({ message }: { message: SupportMessageDto }) {
  const [previewOpen, setPreviewOpen] = useState(false)
  const isSupport = message.senderType === "support"
  const time = formatTimestamp(message.createdAt)
  const hasText = message.message.trim().length > 0
  const attachment = message.attachmentUrl

  const attachmentBlock = attachment ? (
    <>
      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        className="block overflow-hidden rounded-lg border border-(--border-light) bg-(--bg-surface)"
        aria-label="Open attachment preview"
      >
        <img
          src={attachment}
          alt="Support attachment"
          className="max-h-56 w-auto object-cover"
          loading="lazy"
        />
      </button>
      {previewOpen && (
        <DialogShell
          title="Attachment preview"
          subtitle={
            <p className="text-xs text-(--text-muted)">Uploaded support image</p>
          }
          icon={<Image className="size-4" />}
          iconClassName="flex size-7 items-center justify-center rounded-md bg-(--primary-soft) text-primary"
          panelClassName="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) shadow-xl"
          onClose={() => setPreviewOpen(false)}
        >
          <div className="flex items-center justify-center p-4">
            <img
              src={attachment}
              alt="Support attachment full preview"
              className="max-h-[65vh] w-auto rounded-md border border-(--border-light) object-contain"
            />
          </div>
          <div className="flex justify-end border-t border-(--border-light) bg-(--bg-app) px-4 py-3">
            <a
              href={attachment}
              target="_blank"
              rel="noreferrer"
              className="admin-template-button admin-template-button--secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs"
            >
              <ExternalLink className="size-3.5" />
              Open original
            </a>
          </div>
        </DialogShell>
      )}
    </>
  ) : null

  if (isSupport) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%]">
          <div className={`rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-xs text-white ${hasText ? "whitespace-pre-wrap" : ""}`}>
            {hasText ? message.message : null}
            {attachment ? <div className={hasText ? "mt-2" : ""}>{attachmentBlock}</div> : null}
          </div>
          <div className="mt-1 flex items-center justify-end gap-1 text-xs text-(--text-muted)">
            <span title={relativeTime(message.createdAt)}>{time}</span>
            <CheckCheck className="size-3 text-primary" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-end gap-2">
      <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-(--primary-soft) text-xs font-bold text-primary">
        {message.sender.name.slice(0, 1).toUpperCase()}
      </div>
      <div className="max-w-[75%]">
        <div className={`rounded-2xl rounded-tl-sm bg-(--bg-surface) px-4 py-3 text-xs text-(--text-primary) shadow-sm ${hasText ? "whitespace-pre-wrap" : ""}`}>
          {hasText ? message.message : null}
          {attachment ? <div className={hasText ? "mt-2" : ""}>{attachmentBlock}</div> : null}
        </div>
        <div className="mt-1 flex items-center gap-1 text-xs text-(--text-muted)">
          <Clock className="size-3" />
          <span title={relativeTime(message.createdAt)}>{time}</span>
          <span>· {message.sender.name}</span>
        </div>
      </div>
    </div>
  )
}


function NewSupportMessageModal({
  shops,
  initialShopId,
  onClose,
  onCreate,
  isPending,
  errorMessage,
  onDismissError,
}: {
  shops: { id: number; name: string }[]
  initialShopId: number | null
  onClose: () => void
  onCreate: (input: SuperCreateTicketInput) => void
  isPending: boolean
  errorMessage: string | null
  onDismissError: () => void
}) {
  const [shopId, setShopId] = useState<number | "">(initialShopId ?? "")
  const [category, setCategory] = useState<TicketCategory>("service")
  const [title, setTitle] = useState("")
  const [message, setMessage] = useState("")
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null)

  function handleSubmit() {
    if (shopId === "" || !message.trim() || isPending) return
    onCreate({
      shopId: Number(shopId),
      category,
      title: title.trim() || undefined,
      message: message.trim(),
      attachmentUrl,
    })
  }

  return (
    <DialogShell
      title="New Support Message"
      subtitle={<p className="text-xs text-(--text-muted)">Send a message directly to a shop.</p>}
      icon={<MessageCircle className="size-4" />}
      iconClassName="flex size-7 items-center justify-center rounded-md bg-(--primary-soft) text-primary"
      panelClassName="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) shadow-xl"
      onClose={onClose}
      closeDisabled={isPending}
    >
      <div className="space-y-4 overflow-y-auto px-5 py-4">
        {errorMessage && (
          <InlineNotice
            message={errorMessage}
            variant="error"
            ariaLive="assertive"
            dismissLabel="Dismiss error"
            onDismiss={onDismissError}
            className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-(--text-primary)">Shop <span className="text-(--status-cancelled-text)">*</span></label>
            <select
              value={shopId}
              onChange={(e) => setShopId(e.target.value === "" ? "" : Number(e.target.value))}
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-primary"
            >
              <option value="">Select a shop</option>
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>{shop.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-(--text-primary)">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TicketCategory)}
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-primary"
            >
              {TICKET_CATEGORIES.map((item) => (
                <option key={item} value={item}>{CATEGORY_LABELS[item] ?? item}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-(--text-primary)">Subject <span className="text-(--text-muted)">(optional)</span></label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder="Message from Support"
            className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-primary"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-(--text-primary)">Message <span className="text-(--status-cancelled-text)">*</span></label>
          <textarea
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={2000}
            placeholder="Write your message to the shop..."
            className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-primary"
          />
          <p className="text-right text-xs text-(--text-muted) tabular-nums">{message.length}/2000</p>
        </div>

        <ImageUploadField
          label="Attachment (optional)"
          hint="Upload a screenshot or image if needed."
          value={attachmentUrl}
          onChange={setAttachmentUrl}
          folder="support"
        />
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
        <button type="button" onClick={onClose} disabled={isPending} className="admin-template-button admin-template-button--secondary h-8 px-3 text-xs disabled:opacity-50">
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isPending || shopId === "" || !message.trim()}
          className="admin-template-button admin-template-button--primary h-8 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "Sending..." : "Send Message"}
        </button>
      </div>
    </DialogShell>
  )
}
