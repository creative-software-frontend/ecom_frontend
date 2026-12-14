import { useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { useQuery } from "@tanstack/react-query"
import {
  Bot,
  ChevronDown,
  Globe,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Users,
} from "lucide-react"
import {
  SiInstagram,
  SiMessenger,
  SiTelegram,
  SiTiktok,
  SiWhatsapp,
} from "@icons-pack/react-simple-icons"
import { useAuth } from "../../../auth/AuthProvider"
import { shopUsersApi, shopUserQueryKeys } from "../../../api/shopUsersApi"
import { DialogShell } from "../../../components/common/DialogShell"
import { ConfirmationDialog } from "../../../components/common/ConfirmationDialog"
import { EmptyState } from "../../../components/common/EmptyState"
import { InlineNotice } from "../../../components/common/InlineNotice"
import { StatusBadge } from "../../../components/common/StatusBadge"

type TabKey = "chats" | "channels" | "ai-agent" | "team" | "reports"

type ChannelType =
  | "messenger"
  | "instagram"
  | "whatsapp"
  | "tiktok"
  | "website"
  | "telegram"

type Channel = {
  id: string
  type: ChannelType
  name: string
  handle: string
  externalId: string
}

type ChatMessage = {
  id: string
  from: "customer" | "agent"
  text: string
  at: string
}

type ChatThread = {
  id: string
  channelType: ChannelType
  customerName: string
  preview: string
  unread: number
  messages: ChatMessage[]
}

type Agent = {
  id: string
  name: string
  channels: ChannelType[]
  language: string
  tone: string
  prompt: string
  active: boolean
}

type Team = {
  id: string
  name: string
  memberIds: number[]
  channelIds: string[]
  notifyOnAssign: boolean
}

type ChannelDef = {
  type: ChannelType
  label: string
  description: string
  actionLabel: string
  comingSoon?: boolean
}

const TABS: { key: TabKey; label: string }[] = [
  { key: "chats", label: "Chats" },
  { key: "channels", label: "Channels" },
  { key: "ai-agent", label: "AI Agent" },
  { key: "team", label: "Team" },
  { key: "reports", label: "Reports" },
]

const CHANNEL_DEFS: ChannelDef[] = [
  {
    type: "messenger",
    label: "Messenger",
    description: "Reply to Facebook Page messages from one inbox.",
    actionLabel: "Connect Messenger",
  },
  {
    type: "instagram",
    label: "Instagram",
    description: "Manage Instagram DMs and comments handoff.",
    actionLabel: "Connect via Facebook",
  },
  {
    type: "whatsapp",
    label: "WhatsApp",
    description: "Connect a WhatsApp number for customer conversations.",
    actionLabel: "Connect WhatsApp",
  },
  {
    type: "tiktok",
    label: "TikTok",
    description: "Capture TikTok leads and reply faster.",
    actionLabel: "Connect TikTok",
  },
  {
    type: "website",
    label: "Website Chat",
    description: "Add chat to your DZKOM WordPress / Website integration.",
    actionLabel: "Connect Website Chat",
  },
  {
    type: "telegram",
    label: "Telegram",
    description: "Telegram channel support is coming soon.",
    actionLabel: "Coming soon",
    comingSoon: true,
  },
]

function channelLabel(type: ChannelType): string {
  return CHANNEL_DEFS.find((c) => c.type === type)?.label ?? type
}

function ChannelIcon({
  type,
  className,
}: {
  type: ChannelType
  className?: string
}) {
  const cls = className ?? "size-5"
  switch (type) {
    case "messenger":
      return <SiMessenger className={cls} aria-hidden="true" />
    case "instagram":
      return <SiInstagram className={cls} aria-hidden="true" />
    case "whatsapp":
      return <SiWhatsapp className={cls} aria-hidden="true" />
    case "tiktok":
      return <SiTiktok className={cls} aria-hidden="true" />
    case "website":
      return <Globe className={cls} aria-hidden="true" />
    case "telegram":
      return <SiTelegram className={cls} aria-hidden="true" />
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

function seedThreads(channels: Channel[]): ChatThread[] {
  const samples: Array<{
    customerName: string
    preview: string
    messages: ChatMessage[]
  }> = [
    {
      customerName: "Ayesha Rahman",
      preview: "Do you have this in size M?",
      messages: [
        { id: makeId("m"), from: "customer", text: "Hi! Do you have this in size M?", at: "10:12 AM" },
        { id: makeId("m"), from: "agent", text: "Hello Ayesha! Yes, size M is in stock.", at: "10:14 AM" },
        { id: makeId("m"), from: "customer", text: "Great, I want to place an order.", at: "10:15 AM" },
      ],
    },
    {
      customerName: "Tanvir Hasan",
      preview: "What's the delivery time to Dhaka?",
      messages: [
        { id: makeId("m"), from: "customer", text: "What's the delivery time to Dhaka?", at: "09:40 AM" },
        { id: makeId("m"), from: "agent", text: "Delivery inside Dhaka usually takes 1-2 days.", at: "09:45 AM" },
      ],
    },
    {
      customerName: "Nusrat Jahan",
      preview: "I need help with my last order.",
      messages: [
        { id: makeId("m"), from: "customer", text: "I need help with my last order.", at: "Yesterday" },
      ],
    },
  ]

  return channels.slice(0, 3).map((channel, idx) => {
    const sample = samples[idx % samples.length]
    return {
      id: makeId("thread"),
      channelType: channel.type,
      customerName: sample.customerName,
      preview: sample.preview,
      unread: idx === 0 ? 1 : 0,
      messages: sample.messages.map((m) => ({ ...m, id: makeId("m") })),
    }
  })
}

function parseTab(value: string | null): TabKey {
  if (
    value === "chats" ||
    value === "channels" ||
    value === "ai-agent" ||
    value === "team" ||
    value === "reports"
  ) {
    return value
  }
  return "chats"
}

export default function AutomationInboxPage() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = parseTab(searchParams.get("tab"))

  const [channels, setChannels] = useState<Channel[]>([])
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [threadFilter, setThreadFilter] = useState<"all" | ChannelType>("all")
  const [reply, setReply] = useState("")

  const [connectTarget, setConnectTarget] = useState<ChannelDef | null>(null)
  const [connectName, setConnectName] = useState("")
  const [connectHandle, setConnectHandle] = useState("")
  const [connectExternalId, setConnectExternalId] = useState("")
  const [channelToDisconnect, setChannelToDisconnect] = useState<Channel | null>(null)
  const [tokenOpen, setTokenOpen] = useState(false)
  const [tokenValue, setTokenValue] = useState("")
  const [webhookValue, setWebhookValue] = useState("")

  const [agents, setAgents] = useState<Agent[]>([])
  const [agentModalOpen, setAgentModalOpen] = useState(false)
  const [agentToDelete, setAgentToDelete] = useState<Agent | null>(null)
  const [agentName, setAgentName] = useState("")
  const [agentChannels, setAgentChannels] = useState<ChannelType[]>([])
  const [agentLanguage, setAgentLanguage] = useState("English")
  const [agentTone, setAgentTone] = useState("Friendly")
  const [agentPrompt, setAgentPrompt] = useState("")

  const [teams, setTeams] = useState<Team[]>([])
  const [teamModalOpen, setTeamModalOpen] = useState(false)
  const [teamToDelete, setTeamToDelete] = useState<Team | null>(null)
  const [teamName, setTeamName] = useState("")
  const [teamMemberIds, setTeamMemberIds] = useState<number[]>([])
  const [teamChannelIds, setTeamChannelIds] = useState<string[]>([])
  const [teamNotify, setTeamNotify] = useState(true)

  const isShopAdmin = user?.role === "shop_admin"
  const shopUsersQuery = useQuery({
    queryKey: shopUserQueryKeys.list(),
    queryFn: ({ signal }) => shopUsersApi.list(signal),
    enabled: isShopAdmin,
  })

  const teamPeople = useMemo(() => {
    if (isShopAdmin) {
      const items = shopUsersQuery.data?.items ?? []
      if (items.length > 0) {
        return items.map((u) => ({
          id: u.id,
          name: u.name || u.email,
          meta: u.roleDisplayName,
        }))
      }
      if (shopUsersQuery.isLoading) return []
    }
    if (user) {
      return [{ id: user.id, name: user.name || user.email, meta: user.roleDisplayName }]
    }
    return []
  }, [isShopAdmin, shopUsersQuery.data?.items, shopUsersQuery.isLoading, user])

  useEffect(() => {
    if (!searchParams.get("tab")) {
      setSearchParams({ tab: "chats" }, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    if (channels.length === 0) {
      setThreads([])
      setSelectedThreadId(null)
      return
    }
    setThreads((prev) => {
      if (prev.length > 0) return prev
      const seeded = seedThreads(channels)
      setSelectedThreadId(seeded[0]?.id ?? null)
      return seeded
    })
  }, [channels])

  const filteredThreads = useMemo(() => {
    if (threadFilter === "all") return threads
    return threads.filter((t) => t.channelType === threadFilter)
  }, [threads, threadFilter])

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) ?? filteredThreads[0] ?? null,
    [threads, selectedThreadId, filteredThreads]
  )

  useEffect(() => {
    if (selectedThread && selectedThread.id !== selectedThreadId) {
      setSelectedThreadId(selectedThread.id)
    }
  }, [selectedThread, selectedThreadId])

  function setTab(tab: TabKey) {
    setSearchParams({ tab })
  }

  function openConnectModal(def: ChannelDef) {
    if (def.comingSoon) return
    setConnectTarget(def)
    setConnectName("")
    setConnectHandle("")
    setConnectExternalId("")
  }

  function confirmConnect() {
    if (!connectTarget) return
    const name = connectName.trim() || `${connectTarget.label} account`
    const handle = connectHandle.trim() || `@${connectTarget.type}_account`
    const externalId = connectExternalId.trim()
    const newChannel: Channel = {
      id: makeId("ch"),
      type: connectTarget.type,
      name,
      handle,
      externalId,
    }
    setChannels((prev) => [...prev, newChannel])
    setConnectTarget(null)
  }

  function disconnectChannel() {
    if (!channelToDisconnect) return
    const removedId = channelToDisconnect.id
    const removedType = channelToDisconnect.type
    setChannels((prev) => prev.filter((c) => c.id !== removedId))
    setThreads((prev) => prev.filter((t) => t.channelType !== removedType))
    setTeams((prev) =>
      prev.map((t) => ({ ...t, channelIds: t.channelIds.filter((id) => id !== removedId) }))
    )
    setChannelToDisconnect(null)
  }

  function sendReply() {
    if (!selectedThread) return
    const text = reply.trim()
    if (!text) return
    const message: ChatMessage = { id: makeId("m"), from: "agent", text, at: nowLabel() }
    setThreads((prev) =>
      prev.map((t) =>
        t.id === selectedThread.id
          ? { ...t, messages: [...t.messages, message], preview: text, unread: 0 }
          : t
      )
    )
    setReply("")
  }

  function openNewAgent() {
    setAgentName("")
    setAgentChannels([])
    setAgentLanguage("English")
    setAgentTone("Friendly")
    setAgentPrompt("")
    setAgentModalOpen(true)
  }

  function saveAgent() {
    const name = agentName.trim()
    if (!name) return
    const agent: Agent = {
      id: makeId("agent"),
      name,
      channels: agentChannels,
      language: agentLanguage,
      tone: agentTone,
      prompt: agentPrompt.trim(),
      active: true,
    }
    setAgents((prev) => [...prev, agent])
    setAgentModalOpen(false)
  }

  function toggleAgent(id: string) {
    setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, active: !a.active } : a)))
  }

  function confirmDeleteAgent() {
    if (!agentToDelete) return
    setAgents((prev) => prev.filter((a) => a.id !== agentToDelete.id))
    setAgentToDelete(null)
  }

  function openNewTeam() {
    setTeamName("")
    setTeamMemberIds(user ? [user.id] : [])
    setTeamChannelIds([])
    setTeamNotify(true)
    setTeamModalOpen(true)
  }

  function saveTeam() {
    const name = teamName.trim()
    if (!name) return
    const team: Team = {
      id: makeId("team"),
      name,
      memberIds: teamMemberIds,
      channelIds: teamChannelIds,
      notifyOnAssign: teamNotify,
    }
    setTeams((prev) => [...prev, team])
    setTeamModalOpen(false)
  }

  function confirmDeleteTeam() {
    if (!teamToDelete) return
    setTeams((prev) => prev.filter((t) => t.id !== teamToDelete.id))
    setTeamToDelete(null)
  }


  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">Inbox</h1>
            <span className="inline-flex items-center rounded-full border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
              Beta
            </span>
          </div>
          <p className="text-sm text-(--text-muted)">
            Read and reply to customer chats, connect channels, and set up your team.
          </p>
        </div>
      </div>

      <div className="border-b border-(--border-light)">
        <div className="flex flex-wrap gap-1">
          {TABS.map((tab) => {
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTab(tab.key)}
                className={`rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "border-(--primary) text-(--primary)"
                    : "border-transparent text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {activeTab === "chats" ? (
        <ChatsTab
          channels={channels}
          threads={filteredThreads}
          allThreads={threads}
          selectedThread={selectedThread}
          threadFilter={threadFilter}
          onFilterChange={setThreadFilter}
          onSelectThread={(id) => {
            setSelectedThreadId(id)
            setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, unread: 0 } : t)))
          }}
          reply={reply}
          onReplyChange={setReply}
          onSendReply={sendReply}
          onGoChannels={() => setTab("channels")}
        />
      ) : null}

      {activeTab === "channels" ? (
        <ChannelsTab
          channels={channels}
          onOpenInbox={() => setTab("chats")}
          onConnect={openConnectModal}
          onDisconnect={setChannelToDisconnect}
          tokenOpen={tokenOpen}
          onToggleToken={() => setTokenOpen((v) => !v)}
          tokenValue={tokenValue}
          webhookValue={webhookValue}
          onTokenChange={setTokenValue}
          onWebhookChange={setWebhookValue}
        />
      ) : null}

      {activeTab === "ai-agent" ? (
        <AiAgentTab
          agents={agents}
          onNew={openNewAgent}
          onToggle={toggleAgent}
          onDelete={setAgentToDelete}
        />
      ) : null}

      {activeTab === "team" ? (
        <TeamTab
          teams={teams}
          channels={channels}
          people={teamPeople}
          onNew={openNewTeam}
          onDelete={setTeamToDelete}
        />
      ) : null}

      {activeTab === "reports" ? <ReportsTab /> : null}

      <ConnectChannelModal
        target={connectTarget}
        name={connectName}
        handle={connectHandle}
        externalId={connectExternalId}
        onNameChange={setConnectName}
        onHandleChange={setConnectHandle}
        onExternalIdChange={setConnectExternalId}
        onClose={() => setConnectTarget(null)}
        onConfirm={confirmConnect}
      />

      <ConfirmationDialog
        open={channelToDisconnect !== null}
        title="Disconnect channel"
        description={
          channelToDisconnect ? (
            <span>
              Disconnect <span className="font-medium">{channelToDisconnect.name}</span>? You can
              reconnect it later.
            </span>
          ) : (
            ""
          )
        }
        confirmLabel="Disconnect"
        variant="danger"
        icon={Trash2}
        onCancel={() => setChannelToDisconnect(null)}
        onConfirm={disconnectChannel}
      />

      <NewAgentModal
        open={agentModalOpen}
        channels={channels}
        name={agentName}
        selectedChannels={agentChannels}
        language={agentLanguage}
        tone={agentTone}
        prompt={agentPrompt}
        onNameChange={setAgentName}
        onChannelsChange={setAgentChannels}
        onLanguageChange={setAgentLanguage}
        onToneChange={setAgentTone}
        onPromptChange={setAgentPrompt}
        onClose={() => setAgentModalOpen(false)}
        onSave={saveAgent}
      />

      <ConfirmationDialog
        open={agentToDelete !== null}
        title="Delete AI agent"
        description={
          agentToDelete ? (
            <span>
              Delete <span className="font-medium">{agentToDelete.name}</span>? This cannot be
              undone.
            </span>
          ) : (
            ""
          )
        }
        confirmLabel="Delete"
        variant="danger"
        icon={Trash2}
        onCancel={() => setAgentToDelete(null)}
        onConfirm={confirmDeleteAgent}
      />

      <NewTeamModal
        open={teamModalOpen}
        name={teamName}
        memberIds={teamMemberIds}
        channelIds={teamChannelIds}
        notifyOnAssign={teamNotify}
        people={teamPeople}
        channels={channels}
        isPeopleLoading={isShopAdmin && shopUsersQuery.isLoading}
        onNameChange={setTeamName}
        onMemberIdsChange={setTeamMemberIds}
        onChannelIdsChange={setTeamChannelIds}
        onNotifyChange={setTeamNotify}
        onClose={() => setTeamModalOpen(false)}
        onSave={saveTeam}
      />

      <ConfirmationDialog
        open={teamToDelete !== null}
        title="Delete team"
        description={
          teamToDelete ? (
            <span>
              Delete <span className="font-medium">{teamToDelete.name}</span>? This cannot be
              undone.
            </span>
          ) : (
            ""
          )
        }
        confirmLabel="Delete"
        variant="danger"
        icon={Trash2}
        onCancel={() => setTeamToDelete(null)}
        onConfirm={confirmDeleteTeam}
      />
    </div>
  )
}

function ChatsTab({
  channels,
  threads,
  allThreads,
  selectedThread,
  threadFilter,
  onFilterChange,
  onSelectThread,
  reply,
  onReplyChange,
  onSendReply,
  onGoChannels,
}: {
  channels: Channel[]
  threads: ChatThread[]
  allThreads: ChatThread[]
  selectedThread: ChatThread | null
  threadFilter: "all" | ChannelType
  onFilterChange: (v: "all" | ChannelType) => void
  onSelectThread: (id: string) => void
  reply: string
  onReplyChange: (v: string) => void
  onSendReply: () => void
  onGoChannels: () => void
}) {
  if (channels.length === 0) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) p-6">
        <div className="max-w-lg text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--primary)">
            <MessageSquare className="size-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-(--text-primary)">Welcome to Inbox</h2>
          <p className="mt-2 text-sm text-(--text-muted)">
            Connect your Facebook Page, Instagram or WhatsApp number to read and reply to every
            customer chat here, and create orders straight from a chat.
          </p>
          <button
            type="button"
            onClick={onGoChannels}
            className="mt-5 inline-flex h-9 items-center rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
          >
            Connect a channel &rarr;
          </button>
        </div>
      </div>
    )
  }

  const channelTypes = Array.from(new Set(allThreads.map((t) => t.channelType)))

  return (
    <div className="grid min-h-[560px] grid-cols-1 gap-4 xl:grid-cols-[280px_minmax(0,1fr)_300px]">
      <div className="flex min-h-0 flex-col rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="border-b border-(--border-light) p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-(--text-primary)">Conversations</h2>
            <span className="text-xs text-(--text-muted) tabular-nums">{allThreads.length}</span>
          </div>
          <div className="mt-3">
            <label className="sr-only" htmlFor="thread-filter">
              Filter by channel
            </label>
            <div className="relative">
              <select
                id="thread-filter"
                value={threadFilter}
                onChange={(e) => onFilterChange(e.target.value as "all" | ChannelType)}
                className="h-9 w-full appearance-none rounded-md border border-(--border-light) bg-(--bg-surface) px-3 pr-8 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
              >
                <option value="all">All channels</option>
                {channelTypes.map((type) => (
                  <option key={type} value={type}>
                    {channelLabel(type)}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-(--text-muted)" />
            </div>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {threads.length === 0 ? (
            <div className="p-4 text-sm text-(--text-muted)">No conversations for this filter.</div>
          ) : (
            <ul className="divide-y divide-(--border-light)">
              {threads.map((thread) => {
                const active = selectedThread?.id === thread.id
                return (
                  <li key={thread.id}>
                    <button
                      type="button"
                      onClick={() => onSelectThread(thread.id)}
                      className={`flex w-full items-start gap-3 px-3 py-3 text-left transition-colors ${
                        active ? "bg-(--primary-soft)" : "hover:bg-(--bg-surface-hover)"
                      }`}
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--text-muted)">
                        <ChannelIcon type={thread.channelType} className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-(--text-primary)">
                            {thread.customerName}
                          </span>
                          {thread.unread > 0 ? (
                            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-(--primary) px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                              {thread.unread}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-(--text-muted)">{thread.preview}</p>
                        <p className="mt-1 text-xs text-(--text-muted)">{channelLabel(thread.channelType)}</p>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="flex min-h-[420px] flex-col rounded-md border border-(--border-light) bg-(--bg-surface)">
        {selectedThread ? (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-(--border-light) px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-(--text-primary)">
                  {selectedThread.customerName}
                </p>
                <p className="text-xs text-(--text-muted)">
                  {channelLabel(selectedThread.channelType)} conversation
                </p>
              </div>
              <StatusBadge variant="active" label="Open" />
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto bg-(--bg-app) p-4">
              {selectedThread.messages.map((msg) => {
                const isAgent = msg.from === "agent"
                return (
                  <div key={msg.id} className={`flex ${isAgent ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-md border px-3 py-2 ${
                        isAgent
                          ? "border-(--primary) bg-(--primary-soft) text-(--text-primary)"
                          : "border-(--border-light) bg-(--bg-surface) text-(--text-primary)"
                      }`}
                    >
                      <p className="text-sm whitespace-pre-wrap">{msg.text}</p>
                      <p className="mt-1 text-xs text-(--text-muted)">{msg.at}</p>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="border-t border-(--border-light) p-3">
              <div className="flex items-end gap-2">
                <label className="sr-only" htmlFor="reply-input">
                  Reply message
                </label>
                <textarea
                  id="reply-input"
                  rows={2}
                  value={reply}
                  onChange={(e) => onReplyChange(e.target.value)}
                  placeholder="Write a reply..."
                  className="min-h-[72px] flex-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
                />
                <button
                  type="button"
                  onClick={onSendReply}
                  disabled={!reply.trim()}
                  className="inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="size-4" />
                  Send
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-(--text-muted)">
            Select a conversation to start replying.
          </div>
        )}
      </div>

      <div className="flex min-h-[420px] flex-col rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="border-b border-(--border-light) px-4 py-3">
          <h2 className="text-sm font-semibold text-(--text-primary)">Customer</h2>
        </div>
        {selectedThread ? (
          <div className="space-y-4 p-4">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-full bg-(--primary-soft) text-sm font-semibold text-(--primary)">
                {selectedThread.customerName
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join("")
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-(--text-primary)">
                  {selectedThread.customerName}
                </p>
                <p className="text-xs text-(--text-muted)">{channelLabel(selectedThread.channelType)}</p>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <p className="text-xs font-medium text-(--text-muted)">Channel</p>
              <div className="flex items-center gap-2 text-sm text-(--text-primary)">
                <ChannelIcon type={selectedThread.channelType} className="size-4" />
                <span>{channelLabel(selectedThread.channelType)}</span>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <p className="text-xs font-medium text-(--text-muted)">Quick action</p>
              <p className="text-xs text-(--text-muted)">
                Create an order for this customer from the chat context.
              </p>
              <Link
                to="/shop/orders/new"
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                Create Order
              </Link>
            </div>
          </div>
        ) : (
          <div className="p-4 text-sm text-(--text-muted)">No customer selected.</div>
        )}
      </div>
    </div>
  )
}

function ChannelsTab({
  channels,
  onOpenInbox,
  onConnect,
  onDisconnect,
  tokenOpen,
  onToggleToken,
  tokenValue,
  webhookValue,
  onTokenChange,
  onWebhookChange,
}: {
  channels: Channel[]
  onOpenInbox: () => void
  onConnect: (def: ChannelDef) => void
  onDisconnect: (channel: Channel) => void
  tokenOpen: boolean
  onToggleToken: () => void
  tokenValue: string
  webhookValue: string
  onTokenChange: (v: string) => void
  onWebhookChange: (v: string) => void
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--border-light) px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">Your channels</h2>
            <p className="text-xs text-(--text-muted)">
              <span className="tabular-nums">{channels.length}</span> connected
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenInbox}
            className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            Open inbox
          </button>
        </div>
        <div className="p-4">
          {channels.length === 0 ? (
            <div className="flex min-h-[120px] items-center justify-center rounded-md border border-dashed border-(--border-light) bg-(--bg-app) px-4 py-6 text-center">
              <div>
                <p className="text-sm font-medium text-(--text-primary)">No channels connected yet</p>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Connect a channel below to start receiving conversations.
                </p>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-(--border-light) rounded-md border border-(--border-light)">
              {channels.map((channel) => (
                <li key={channel.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--text-primary)">
                      <ChannelIcon type={channel.type} className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium text-(--text-primary)">{channel.name}</p>
                        <StatusBadge variant="active" label="Connected" />
                      </div>
                      <p className="truncate text-xs text-(--text-muted)">
                        {channelLabel(channel.type)} · {channel.handle}
                        {channel.externalId ? ` · ID ${channel.externalId}` : ""}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDisconnect(channel)}
                    className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    Disconnect
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-(--text-primary)">Add a channel</h2>
          <p className="text-xs text-(--text-muted)">Choose where customers can reach you.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {CHANNEL_DEFS.map((def) => (
            <div
              key={def.type}
              className={`flex flex-col rounded-md border bg-(--bg-surface) p-4 ${
                def.comingSoon ? "border-dashed border-(--border-light)" : "border-(--border-light)"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex size-10 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--text-primary)">
                  <ChannelIcon type={def.type} className="size-5" />
                </span>
                {def.comingSoon ? <StatusBadge variant="inactive" label="Soon" /> : null}
              </div>
              <h3 className="mt-3 text-sm font-semibold text-(--text-primary)">{def.label}</h3>
              <p className="mt-1 flex-1 text-xs text-(--text-muted)">{def.description}</p>
              <button
                type="button"
                onClick={() => onConnect(def)}
                disabled={def.comingSoon}
                className={`mt-4 inline-flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium transition-colors ${
                  def.comingSoon
                    ? "cursor-not-allowed border border-(--border-light) bg-(--bg-app) text-(--text-muted)"
                    : "bg-(--primary) text-white hover:bg-(--primary-hover)"
                }`}
              >
                {def.actionLabel}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
        <button
          type="button"
          onClick={onToggleToken}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
          aria-expanded={tokenOpen}
        >
          <div>
            <p className="text-sm font-medium text-(--text-primary)">Connect with a token (advanced)</p>
            <p className="text-xs text-(--text-muted)">Use a token or webhook URL for a manual setup.</p>
          </div>
          <ChevronDown
            className={`size-4 shrink-0 text-(--text-muted) transition-transform ${tokenOpen ? "rotate-180" : ""}`}
          />
        </button>
        {tokenOpen ? (
          <div className="space-y-3 border-t border-(--border-light) px-4 py-4">
            <InlineNotice
              variant="success"
              message="Advanced setup is optional. Most shops can connect channels using the buttons above."
              onDismiss={() => {}}
              dismissLabel="Dismiss notice"
              dismissText=""
              className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-muted)"
            />
            <div className="space-y-1.5">
              <label htmlFor="channel-token" className="text-xs font-medium text-(--text-primary)">
                Access token
              </label>
              <input
                id="channel-token"
                type="text"
                value={tokenValue}
                onChange={(e) => onTokenChange(e.target.value)}
                placeholder="Paste channel access token"
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="channel-webhook" className="text-xs font-medium text-(--text-primary)">
                Webhook URL
              </label>
              <input
                id="channel-webhook"
                type="text"
                value={webhookValue}
                onChange={(e) => onWebhookChange(e.target.value)}
                placeholder="https://..."
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
              />
            </div>
            <p className="text-xs text-(--text-muted)">
              Token and webhook values are stored locally in this UI preview session only.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function AiAgentTab({
  agents,
  onNew,
  onToggle,
  onDelete,
}: {
  agents: Agent[]
  onNew: () => void
  onToggle: (id: string) => void
  onDelete: (agent: Agent) => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-4">
        <div>
          <h2 className="text-sm font-semibold text-(--text-primary)">AI Agents</h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Create agents that can reply to customers and hand off to your team.
          </p>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
        >
          <Plus className="size-4" />
          New agent
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-4 py-3">
        <p className="text-xs text-(--text-primary)">
          <span className="font-medium">AI source:</span> AI Balance is empty
        </p>
        <p className="text-xs text-(--text-muted)">
          Configure in{" "}
          <Link to="/shop/settings/ai" className="font-medium text-(--primary) underline-offset-2 hover:underline">
            AI Studio
          </Link>
        </p>
      </div>

      {agents.length === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-(--border-light) bg-(--bg-surface) px-4 py-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--primary)">
            <Bot className="size-6" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-(--text-primary)">Create your first AI Agent</h3>
          <p className="mt-1 max-w-md text-xs text-(--text-muted)">
            Set a name, tone, and channels so an agent can answer common customer questions.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="mt-4 inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
          >
            <Plus className="size-4" />
            New agent
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {agents.map((agent) => (
            <div key={agent.id} className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--primary)">
                    <Bot className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-(--text-primary)">{agent.name}</p>
                    <p className="mt-0.5 text-xs text-(--text-muted)">
                      {agent.language} · {agent.tone}
                    </p>
                  </div>
                </div>
                <StatusBadge variant={agent.active ? "active" : "inactive"} label={agent.active ? "Active" : "Inactive"} />
              </div>
              <div className="mt-3">
                <p className="text-xs font-medium text-(--text-muted)">Channels</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {agent.channels.length === 0 ? (
                    <span className="text-xs text-(--text-muted)">No channels assigned</span>
                  ) : (
                    agent.channels.map((ch) => (
                      <span
                        key={ch}
                        className="inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-app) px-2 py-0.5 text-xs text-(--text-primary)"
                      >
                        {channelLabel(ch)}
                      </span>
                    ))
                  )}
                </div>
              </div>
              {agent.prompt ? (
                <p className="mt-3 line-clamp-2 text-xs text-(--text-muted)">{agent.prompt}</p>
              ) : null}
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-(--border-light) pt-3">
                <button
                  type="button"
                  onClick={() => onToggle(agent.id)}
                  className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  {agent.active ? "Deactivate" : "Activate"}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(agent)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function TeamTab({
  teams,
  channels,
  people,
  onNew,
  onDelete,
}: {
  teams: Team[]
  channels: Channel[]
  people: { id: number; name: string; meta: string }[]
  onNew: () => void
  onDelete: (team: Team) => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-4">
        <div>
          <h2 className="text-sm font-semibold text-(--text-primary)">Teams</h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Organize who handles which channels and conversations.
          </p>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
        >
          <Plus className="size-4" />
          New team
        </button>
      </div>

      {teams.length === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-(--border-light) bg-(--bg-surface) px-4 py-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--primary)">
            <Users className="size-6" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-(--text-primary)">Create your first team</h3>
          <p className="mt-1 max-w-md text-xs text-(--text-muted)">
            Group people together and assign the channels they look after.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="mt-4 inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
          >
            <Plus className="size-4" />
            New team
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {teams.map((team) => {
            const memberNames = team.memberIds
              .map((id) => people.find((p) => p.id === id)?.name)
              .filter((n): n is string => Boolean(n))
            const channelNames = team.channelIds
              .map((id) => channels.find((c) => c.id === id)?.name)
              .filter((n): n is string => Boolean(n))
            return (
              <div key={team.id} className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-(--text-primary)">{team.name}</p>
                    <p className="mt-0.5 text-xs text-(--text-muted)">
                      <span className="tabular-nums">{team.memberIds.length}</span> members ·{" "}
                      <span className="tabular-nums">{team.channelIds.length}</span> channels
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDelete(team)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  <div>
                    <p className="text-xs font-medium text-(--text-muted)">People</p>
                    <p className="mt-1 text-xs text-(--text-primary)">
                      {memberNames.length > 0 ? memberNames.join(", ") : "No members selected"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-(--text-muted)">Channels</p>
                    <p className="mt-1 text-xs text-(--text-primary)">
                      {channelNames.length > 0 ? channelNames.join(", ") : "No channels assigned"}
                    </p>
                  </div>
                  <p className="text-xs text-(--text-muted)">
                    New chat notifications: {team.notifyOnAssign ? "On" : "Off"}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ReportsTab() {
  const cards = [
    { label: "Total Conversations", value: "0" },
    { label: "Avg First Response", value: "—" },
    { label: "AI Handled", value: "0%" },
    { label: "Orders Created", value: "0" },
  ]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <p className="text-xs font-medium text-(--text-muted)">{card.label}</p>
            <p className="mt-2 text-2xl font-bold text-(--text-primary) tabular-nums">{card.value}</p>
          </div>
        ))}
      </div>
      <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">Conversation volume</h2>
            <p className="text-xs text-(--text-muted)">Track how many conversations your team handles over time.</p>
          </div>
        </div>
        <div className="mt-4">
          <EmptyState
            title="No report data yet"
            description="Connect a channel and start conversations to see reporting here."
            className="flex min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-(--border-light) bg-(--bg-app) px-4 py-8 text-center"
            titleClassName="text-sm font-semibold text-(--text-primary)"
            descriptionClassName="mt-1 max-w-md text-xs text-(--text-muted)"
          />
        </div>
      </div>
    </div>
  )
}

function ConnectChannelModal({
  target,
  name,
  handle,
  externalId,
  onNameChange,
  onHandleChange,
  onExternalIdChange,
  onClose,
  onConfirm,
}: {
  target: ChannelDef | null
  name: string
  handle: string
  externalId: string
  onNameChange: (v: string) => void
  onHandleChange: (v: string) => void
  onExternalIdChange: (v: string) => void
  onClose: () => void
  onConfirm: () => void
}) {
  if (!target) return null
  const idLabel =
    target.type === "whatsapp"
      ? "Phone number ID (optional)"
      : target.type === "website"
        ? "Site ID (optional)"
        : "Page / Account ID (optional)"

  return (
    <DialogShell
      title={`Connect ${target.label}`}
      icon={<ChannelIcon type={target.type} className="size-4" />}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onConfirm()
        }}
      >
        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-(--text-muted)">
            Add your account details to connect {target.label}. You can update this later.
          </p>
          <div className="space-y-1.5">
            <label htmlFor="channel-name" className="text-xs font-medium text-(--text-primary)">
              Channel name
            </label>
            <input
              id="channel-name"
              type="text"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder={`${target.label} account`}
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="channel-handle" className="text-xs font-medium text-(--text-primary)">
              Account handle
            </label>
            <input
              id="channel-handle"
              type="text"
              value={handle}
              onChange={(e) => onHandleChange(e.target.value)}
              placeholder={target.type === "whatsapp" ? "+8801XXXXXXXXX" : "@your-account"}
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="channel-external-id" className="text-xs font-medium text-(--text-primary)">
              {idLabel}
            </label>
            <input
              id="channel-external-id"
              type="text"
              value={externalId}
              onChange={(e) => onExternalIdChange(e.target.value)}
              placeholder="Optional"
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
          >
            Connect channel
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

function NewAgentModal({
  open,
  channels,
  name,
  selectedChannels,
  language,
  tone,
  prompt,
  onNameChange,
  onChannelsChange,
  onLanguageChange,
  onToneChange,
  onPromptChange,
  onClose,
  onSave,
}: {
  open: boolean
  channels: Channel[]
  name: string
  selectedChannels: ChannelType[]
  language: string
  tone: string
  prompt: string
  onNameChange: (v: string) => void
  onChannelsChange: (v: ChannelType[]) => void
  onLanguageChange: (v: string) => void
  onToneChange: (v: string) => void
  onPromptChange: (v: string) => void
  onClose: () => void
  onSave: () => void
}) {
  if (!open) return null

  const channelTypes = Array.from(new Set(channels.map((c) => c.type)))
  const options = channelTypes.length > 0 ? channelTypes : (CHANNEL_DEFS.map((d) => d.type).filter((t) => t !== "telegram") as ChannelType[])

  function toggleChannel(type: ChannelType) {
    onChannelsChange(
      selectedChannels.includes(type)
        ? selectedChannels.filter((c) => c !== type)
        : [...selectedChannels, type]
    )
  }

  return (
    <DialogShell title="New AI Agent" icon={<Bot className="size-4" />} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave()
        }}
      >
        <div className="space-y-4 px-5 py-4">
          <div className="space-y-1.5">
            <label htmlFor="agent-name" className="text-xs font-medium text-(--text-primary)">
              Agent name
            </label>
            <input
              id="agent-name"
              type="text"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="e.g. Sales Assistant"
              required
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-(--text-primary)">Assigned channels</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {options.map((type) => (
                <label key={type} className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm text-(--text-primary)">
                  <input
                    type="checkbox"
                    checked={selectedChannels.includes(type)}
                    onChange={() => toggleChannel(type)}
                    className="size-4 rounded border-(--border-light)"
                  />
                  <span className="flex items-center gap-2">
                    <ChannelIcon type={type} className="size-3.5" />
                    {channelLabel(type)}
                  </span>
                </label>
              ))}
            </div>
            {channelTypes.length === 0 ? (
              <p className="text-xs text-(--text-muted)">No channels connected yet. You can still preselect channel types.</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="agent-language" className="text-xs font-medium text-(--text-primary)">
                Language
              </label>
              <select
                id="agent-language"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value)}
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
              >
                <option value="English">English</option>
                <option value="Bangla">Bangla</option>
                <option value="Bilingual">Bilingual (Bangla + English)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="agent-tone" className="text-xs font-medium text-(--text-primary)">
                Tone
              </label>
              <select
                id="agent-tone"
                value={tone}
                onChange={(e) => onToneChange(e.target.value)}
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
              >
                <option value="Friendly">Friendly</option>
                <option value="Professional">Professional</option>
                <option value="Sales-focused">Sales-focused</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="agent-prompt" className="text-xs font-medium text-(--text-primary)">
              Welcome prompt
            </label>
            <textarea
              id="agent-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              placeholder="How should this agent greet customers and what should it help with?"
              className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save agent
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

function NewTeamModal({
  open,
  name,
  memberIds,
  channelIds,
  notifyOnAssign,
  people,
  channels,
  isPeopleLoading,
  onNameChange,
  onMemberIdsChange,
  onChannelIdsChange,
  onNotifyChange,
  onClose,
  onSave,
}: {
  open: boolean
  name: string
  memberIds: number[]
  channelIds: string[]
  notifyOnAssign: boolean
  people: { id: number; name: string; meta: string }[]
  channels: Channel[]
  isPeopleLoading: boolean
  onNameChange: (v: string) => void
  onMemberIdsChange: (v: number[]) => void
  onChannelIdsChange: (v: string[]) => void
  onNotifyChange: (v: boolean) => void
  onClose: () => void
  onSave: () => void
}) {
  if (!open) return null

  function toggleMember(id: number) {
    onMemberIdsChange(memberIds.includes(id) ? memberIds.filter((x) => x !== id) : [...memberIds, id])
  }
  function toggleChannel(id: string) {
    onChannelIdsChange(channelIds.includes(id) ? channelIds.filter((x) => x !== id) : [...channelIds, id])
  }

  return (
    <DialogShell title="New team" icon={<Users className="size-4" />} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave()
        }}
      >
        <div className="space-y-4 px-5 py-4">
          <div className="space-y-1.5">
            <label htmlFor="team-name" className="text-xs font-medium text-(--text-primary)">
              Team name
            </label>
            <input
              id="team-name"
              type="text"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="e.g. Sales team"
              required
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-(--text-primary)">People in this team</p>
            <div className="max-h-44 space-y-2 overflow-y-auto rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              {isPeopleLoading ? (
                <p className="text-xs text-(--text-muted)">Loading team members...</p>
              ) : people.length === 0 ? (
                <p className="text-xs text-(--text-muted)">No users available.</p>
              ) : (
                people.map((person) => (
                  <label key={person.id} className="flex items-center gap-2 text-sm text-(--text-primary)">
                    <input
                      type="checkbox"
                      checked={memberIds.includes(person.id)}
                      onChange={() => toggleMember(person.id)}
                      className="size-4 rounded border-(--border-light)"
                    />
                    <span className="min-w-0 flex-1 truncate">{person.name}</span>
                    <span className="shrink-0 text-xs text-(--text-muted)">{person.meta}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-(--text-primary)">Pages and accounts this team looks after</p>
            <div className="space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              {channels.length === 0 ? (
                <p className="text-xs text-(--text-muted)">No channels connected yet.</p>
              ) : (
                channels.map((channel) => (
                  <label key={channel.id} className="flex items-center gap-2 text-sm text-(--text-primary)">
                    <input
                      type="checkbox"
                      checked={channelIds.includes(channel.id)}
                      onChange={() => toggleChannel(channel.id)}
                      className="size-4 rounded border-(--border-light)"
                    />
                    <ChannelIcon type={channel.type} className="size-3.5" />
                    <span className="min-w-0 flex-1 truncate">{channel.name}</span>
                    <span className="shrink-0 text-xs text-(--text-muted)">{channelLabel(channel.type)}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <label className="flex items-start gap-2 text-sm text-(--text-primary)">
            <input
              type="checkbox"
              checked={notifyOnAssign}
              onChange={(e) => onNotifyChange(e.target.checked)}
              className="mt-0.5 size-4 rounded border-(--border-light)"
            />
            <span>Send a notification to the person when a new chat is given to them</span>
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="inline-flex h-9 items-center rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </form>
    </DialogShell>
  )
}
