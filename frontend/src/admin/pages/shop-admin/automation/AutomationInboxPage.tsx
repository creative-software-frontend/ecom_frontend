import { useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { useQuery } from "@tanstack/react-query"
import {
  Bot,
  ChevronDown,
  Globe,
  MessageSquare,
  Pencil,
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
import { InlineNotice } from "../../../components/common/InlineNotice"
import { OAuthAccountPickerModal } from "../../../components/automation/OAuthAccountPickerModal"
import {
  useCompleteOAuthSessionMutation,
  useOAuthProvidersQuery,
  useOAuthSessionQuery,
  useStartOAuthMutation,
} from "../../../hooks/useAutomationOAuthQuery"
import { can } from "../../../lib/permissions"
import { getErrorMessage } from "../../../lib/errors"
import { formatTimestamp, relativeTime } from "../../../lib/formatTime"
import { getInitials } from "../../../lib/initials"
import { useDebouncedValue } from "../../../hooks/useDebouncedValue"
import {
  useCreateInboxAgentMutation,
  useCreateInboxChannelMutation,
  useCreateInboxConversationMutation,
  useCreateInboxMessageMutation,
  useCreateInboxTeamMutation,
  useDeleteInboxAgentMutation,
  useDeleteInboxChannelMutation,
  useDeleteInboxTeamMutation,
  useInboxAgentsQuery,
  useInboxChannelsQuery,
  useInboxConversationDetailQuery,
  useInboxConversationsQuery,
  useInboxReportsQuery,
  useInboxTeamsQuery,
  useUpdateInboxAgentMutation,
  useUpdateInboxChannelMutation,
  useUpdateInboxConversationMutation,
  useUpdateInboxTeamMutation,
} from "../../../hooks/useInboxQuery"
import { DialogShell } from "../../../components/common/DialogShell"
import { ConfirmationDialog } from "../../../components/common/ConfirmationDialog"
import { EmptyState } from "../../../components/common/EmptyState"
import { ErrorState } from "../../../components/common/ErrorState"
import { LoadingState } from "../../../components/common/LoadingState"
import { StatusBadge } from "../../../components/common/StatusBadge"
import type {
  InboxActiveChannelType,
  InboxAgentLanguage,
  InboxAgentTone,
  InboxAiAgent,
  InboxChannel,
  InboxChannelStatus,
  InboxChannelType,
  InboxConversation,
  InboxConversationDetail,
  InboxConversationsFilter,
  InboxConversationStatus,
  InboxTabKey,
  InboxTeam,
  InboxReports,
} from "../../../types/inbox"
import type {
  OAuthProvidersStatus,
  OAuthTarget,
} from "../../../types/automationOAuth"

type ChannelDef = {
  type: InboxActiveChannelType | "telegram"
  label: string
  description: string
  actionLabel: string
  comingSoon?: boolean
}

type PersonOption = { id: number; name: string; meta: string }

type ConnectForm = {
  name: string
  handle: string
  externalId: string
  accessToken: string
  webhookUrl: string
  advancedOpen: boolean
}

type EditChannelForm = {
  name: string
  handle: string
  externalId: string
  status: InboxChannelStatus
  accessToken: string
  webhookUrl: string
}

type NewChatForm = {
  channelId: string
  customerName: string
  customerHandle: string
  customerPhone: string
  assignedUserId: string
  initialMessage: string
}

type AgentForm = {
  name: string
  channels: InboxActiveChannelType[]
  language: InboxAgentLanguage
  tone: InboxAgentTone
  prompt: string
}

type TeamForm = {
  name: string
  memberIds: number[]
  channelIds: number[]
  notifyOnAssign: boolean
}

type QueryState = {
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => void
}

const TABS: { key: InboxTabKey; label: string }[] = [
  { key: "chats", label: "Chats" },
  { key: "channels", label: "Channels" },
  { key: "ai-agent", label: "AI Agent" },
  { key: "team", label: "Team" },
  { key: "reports", label: "Reports" },
]

const ACTIVE_CHANNEL_TYPES: InboxActiveChannelType[] = [
  "messenger",
  "instagram",
  "whatsapp",
  "tiktok",
  "website",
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

function oauthTargetForChannel(
  type: InboxActiveChannelType | "telegram",
): OAuthTarget | null {
  if (
    type === "messenger" ||
    type === "instagram" ||
    type === "whatsapp" ||
    type === "tiktok"
  ) {
    return type
  }
  return null
}

function isChannelOAuthConfigured(
  target: OAuthTarget,
  providers: OAuthProvidersStatus | undefined,
): boolean {
  if (target === "tiktok") return providers?.tiktok.configured ?? false
  if (target === "meta_ads") return providers?.meta.ads ?? false
  return providers?.meta[target] ?? false
}

function oauthNotConfiguredNote(target: OAuthTarget): string {
  const provider = target === "tiktok" ? "TikTok" : "Meta"
  return `${provider} OAuth is not configured yet — ask Platform Admin to set up ${provider} App credentials, or use Manual setup (Preview).`
}

const EMPTY_CONNECT_FORM: ConnectForm = {
  name: "",
  handle: "",
  externalId: "",
  accessToken: "",
  webhookUrl: "",
  advancedOpen: false,
}

const EMPTY_CHAT_FORM: NewChatForm = {
  channelId: "",
  customerName: "",
  customerHandle: "",
  customerPhone: "",
  assignedUserId: "",
  initialMessage: "",
}

const EMPTY_AGENT_FORM: AgentForm = {
  name: "",
  channels: [],
  language: "English",
  tone: "Friendly",
  prompt: "",
}

const EMPTY_TEAM_FORM: TeamForm = {
  name: "",
  memberIds: [],
  channelIds: [],
  notifyOnAssign: true,
}

function channelLabel(type: InboxChannelType): string {
  return CHANNEL_DEFS.find((c) => c.type === type)?.label ?? type
}

function ChannelIcon({
  type,
  className,
}: {
  type: InboxChannelType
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

function isValidWebhook(value: string): boolean {
  return /^https:\/\/\S+$/i.test(value)
}

function parseTab(value: string | null): InboxTabKey {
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

const inputClass =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"

const secondaryButtonClass =
  "inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"

const dangerButtonClass =
  "inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"

const primaryButtonClass =
  "inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"

const inlineErrorClass =
  "rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"

export default function AutomationInboxPage() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = parseTab(searchParams.get("tab"))
  const oauthSessionId = searchParams.get("oauthSession")
  const [oauthErrorNotice, setOauthErrorNotice] = useState<string | null>(
    () => searchParams.get("oauthError"),
  )
  const [oauthSuccessNotice, setOauthSuccessNotice] = useState<string | null>(null)
  const [oauthStartError, setOauthStartError] = useState<string | null>(null)
  const [oauthPickerError, setOauthPickerError] = useState<string | null>(null)
  const [startingOAuthTarget, setStartingOAuthTarget] =
    useState<OAuthTarget | null>(null)

  const canRead = can(user, "marketing", "read")
  const canCreate = can(user, "marketing", "create")
  const canUpdate = can(user, "marketing", "update")
  const canDelete = can(user, "marketing", "delete")
  const isShopAdmin = user?.role === "shop_admin"

  const [conversationFilter, setConversationFilter] =
    useState<InboxConversationsFilter>({ channelType: "all", status: "all", q: "" })
  const [searchInput, setSearchInput] = useState("")
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300)
  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null)
  const [reply, setReply] = useState("")
  const [replyError, setReplyError] = useState<string | null>(null)
  const [conversationActionError, setConversationActionError] = useState<string | null>(null)

  const [connectTarget, setConnectTarget] = useState<ChannelDef | null>(null)
  const [connectForm, setConnectForm] = useState<ConnectForm>(EMPTY_CONNECT_FORM)
  const [connectError, setConnectError] = useState<string | null>(null)

  const [channelToEdit, setChannelToEdit] = useState<InboxChannel | null>(null)
  const [editChannelForm, setEditChannelForm] = useState<EditChannelForm | null>(null)
  const [editChannelError, setEditChannelError] = useState<string | null>(null)

  const [channelToDelete, setChannelToDelete] = useState<InboxChannel | null>(null)
  const [channelDeleteError, setChannelDeleteError] = useState<string | null>(null)

  const [newChatOpen, setNewChatOpen] = useState(false)
  const [newChatForm, setNewChatForm] = useState<NewChatForm>(EMPTY_CHAT_FORM)
  const [newChatError, setNewChatError] = useState<string | null>(null)

  const [agentModal, setAgentModal] = useState<
    { mode: "create" } | { mode: "edit"; agent: InboxAiAgent } | null
  >(null)
  const [agentForm, setAgentForm] = useState<AgentForm>(EMPTY_AGENT_FORM)
  const [agentError, setAgentError] = useState<string | null>(null)
  const [agentActionError, setAgentActionError] = useState<string | null>(null)
  const [agentToDelete, setAgentToDelete] = useState<InboxAiAgent | null>(null)
  const [agentDeleteError, setAgentDeleteError] = useState<string | null>(null)

  const [teamModal, setTeamModal] = useState<
    { mode: "create" } | { mode: "edit"; team: InboxTeam } | null
  >(null)
  const [teamForm, setTeamForm] = useState<TeamForm>(EMPTY_TEAM_FORM)
  const [teamError, setTeamError] = useState<string | null>(null)
  const [teamToDelete, setTeamToDelete] = useState<InboxTeam | null>(null)
  const [teamDeleteError, setTeamDeleteError] = useState<string | null>(null)

  const shopUsersQuery = useQuery({
    queryKey: shopUserQueryKeys.list(),
    queryFn: ({ signal }) => shopUsersApi.list(signal),
    enabled: isShopAdmin && canRead,
  })

  const channelsQuery = useInboxChannelsQuery(canRead)
  const channels = channelsQuery.data ?? []

  const oauthProvidersQuery = useOAuthProvidersQuery(canRead)
  const oauthSessionQuery = useOAuthSessionQuery(oauthSessionId, canRead)
  const startOAuthMutation = useStartOAuthMutation()
  const completeOAuthMutation = useCompleteOAuthSessionMutation()

  const serverFilter: InboxConversationsFilter = useMemo(
    () => ({ ...conversationFilter, q: debouncedSearch || undefined }),
    [conversationFilter, debouncedSearch]
  )
  const conversationsQuery = useInboxConversationsQuery(
    serverFilter,
    canRead && activeTab === "chats"
  )
  const conversations = conversationsQuery.data ?? []

  const activeConversationId = useMemo(() => {
    if (selectedConversationId !== null && conversations.some((c) => c.id === selectedConversationId)) {
      return selectedConversationId
    }
    return conversations[0]?.id ?? null
  }, [conversations, selectedConversationId])

  const detailQuery = useInboxConversationDetailQuery(
    activeConversationId,
    canRead && activeTab === "chats"
  )

  const agentsQuery = useInboxAgentsQuery(canRead && activeTab === "ai-agent")
  const teamsQuery = useInboxTeamsQuery(canRead && activeTab === "team")
  const reportsQuery = useInboxReportsQuery(canRead && activeTab === "reports")

  const createChannelMutation = useCreateInboxChannelMutation()
  const updateChannelMutation = useUpdateInboxChannelMutation()
  const deleteChannelMutation = useDeleteInboxChannelMutation()
  const createConversationMutation = useCreateInboxConversationMutation()
  const updateConversationMutation = useUpdateInboxConversationMutation()
  const createMessageMutation = useCreateInboxMessageMutation()
  const createAgentMutation = useCreateInboxAgentMutation()
  const updateAgentMutation = useUpdateInboxAgentMutation()
  const deleteAgentMutation = useDeleteInboxAgentMutation()
  const createTeamMutation = useCreateInboxTeamMutation()
  const updateTeamMutation = useUpdateInboxTeamMutation()
  const deleteTeamMutation = useDeleteInboxTeamMutation()

  const teamPeople = useMemo<PersonOption[]>(() => {
    if (isShopAdmin) {
      const items = shopUsersQuery.data?.items ?? []
      if (items.length > 0) {
        return items.map((u) => ({
          id: u.id,
          name: u.name || u.email,
          meta: u.roleDisplayName,
        }))
      }
      if (shopUsersQuery.isPending) return []
    }
    if (user) {
      return [{ id: user.id, name: user.name || user.email, meta: user.roleDisplayName }]
    }
    return []
  }, [isShopAdmin, shopUsersQuery.data?.items, shopUsersQuery.isPending, user])

  useEffect(() => {
    if (!searchParams.has("oauthError")) return
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete("oauthError")
      return next
    }, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    if (searchParams.get("tab")) return
    if (oauthSessionId) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.set("tab", "channels")
        return next
      }, { replace: true })
      return
    }
    setSearchParams({ tab: "chats" }, { replace: true })
  }, [searchParams, setSearchParams, oauthSessionId])

  function setTab(tab: InboxTabKey) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set("tab", tab)
      return next
    })
  }

  function clearOAuthSessionParam() {
    setSearchParams((prev) => {
      if (!prev.has("oauthSession")) return prev
      const next = new URLSearchParams(prev)
      next.delete("oauthSession")
      return next
    }, { replace: true })
  }

  function handleStartOAuth(target: OAuthTarget) {
    setOauthStartError(null)
    setOauthSuccessNotice(null)
    setStartingOAuthTarget(target)
    startOAuthMutation.mutate(target, {
      onSuccess: (result) => window.location.assign(result.authorizeUrl),
      onError: (error) => {
        setStartingOAuthTarget(null)
        setOauthStartError(getErrorMessage(error, "Could not start OAuth."))
      },
    })
  }

  function handleCompleteOAuth(sessionId: string, candidateId?: string) {
    setOauthPickerError(null)
    completeOAuthMutation.mutate(
      { sessionId, candidateId },
      {
        onSuccess: (result) => {
          setOauthSuccessNotice(
            `Connected ${result.candidate.name} (${result.candidate.externalId}).`,
          )
          clearOAuthSessionParam()
        },
        onError: (error) =>
          setOauthPickerError(
            getErrorMessage(error, "Could not complete the OAuth connection."),
          ),
      },
    )
  }

  function selectConversation(conversation: InboxConversation) {
    setSelectedConversationId(conversation.id)
    setReplyError(null)
    setConversationActionError(null)
    if (canUpdate && conversation.unreadCount > 0) {
      updateConversationMutation.mutate(
        { id: conversation.id, input: { markRead: true } },
        {
          onError: (error) =>
            setConversationActionError(getErrorMessage(error, "Could not mark conversation as read.")),
        }
      )
    }
  }

  function sendReply() {
    if (!activeConversationId || !canCreate) return
    const body = reply.trim()
    if (!body) return
    setReplyError(null)
    createMessageMutation.mutate(
      { conversationId: activeConversationId, input: { body, senderType: "agent" } },
      {
        onSuccess: () => setReply(""),
        onError: (error) => setReplyError(getErrorMessage(error, "Could not send message.")),
      }
    )
  }

  function toggleConversationStatus(detail: InboxConversationDetail) {
    if (!canUpdate) return
    setConversationActionError(null)
    const status: InboxConversationStatus = detail.status === "open" ? "closed" : "open"
    updateConversationMutation.mutate(
      { id: detail.id, input: { status } },
      {
        onError: (error) =>
          setConversationActionError(getErrorMessage(error, "Could not update conversation status.")),
      }
    )
  }

  function assignConversation(conversationId: number, value: string) {
    if (!canUpdate) return
    setConversationActionError(null)
    updateConversationMutation.mutate(
      { id: conversationId, input: { assignedUserId: value === "" ? null : Number(value) } },
      {
        onError: (error) =>
          setConversationActionError(getErrorMessage(error, "Could not assign conversation.")),
      }
    )
  }

  function openConnectModal(def: ChannelDef) {
    if (def.comingSoon || !canCreate) return
    setConnectTarget(def)
    setConnectForm(EMPTY_CONNECT_FORM)
    setConnectError(null)
  }

  function closeConnectModal() {
    setConnectTarget(null)
    setConnectForm(EMPTY_CONNECT_FORM)
    setConnectError(null)
  }

  function confirmConnect() {
    if (!connectTarget) return
    const name = connectForm.name.trim()
    const handle = connectForm.handle.trim()
    const webhookUrl = connectForm.webhookUrl.trim()
    if (!name || !handle) {
      setConnectError("Channel name and handle are required.")
      return
    }
    if (webhookUrl && !isValidWebhook(webhookUrl)) {
      setConnectError("Webhook URL must start with https://.")
      return
    }
    setConnectError(null)
    createChannelMutation.mutate(
      {
        type: connectTarget.type,
        name,
        handle,
        ...(connectForm.externalId.trim()
          ? { externalId: connectForm.externalId.trim() }
          : {}),
        ...(connectForm.accessToken.trim()
          ? { accessToken: connectForm.accessToken.trim() }
          : {}),
        webhookUrl: webhookUrl || null,
      },
      {
        onSuccess: closeConnectModal,
        onError: (error) =>
          setConnectError(getErrorMessage(error, "Could not connect channel.")),
      }
    )
  }

  function openEditChannel(channel: InboxChannel) {
    setChannelToEdit(channel)
    setEditChannelForm({
      name: channel.name,
      handle: channel.handle,
      externalId: channel.externalId ?? "",
      status: channel.status,
      accessToken: "",
      webhookUrl: channel.webhookUrl ?? "",
    })
    setEditChannelError(null)
  }

  function closeEditChannel() {
    setChannelToEdit(null)
    setEditChannelForm(null)
    setEditChannelError(null)
  }

  function saveEditChannel() {
    if (!channelToEdit || !editChannelForm) return
    const name = editChannelForm.name.trim()
    const handle = editChannelForm.handle.trim()
    const webhookUrl = editChannelForm.webhookUrl.trim()
    if (!name || !handle) {
      setEditChannelError("Channel name and handle are required.")
      return
    }
    if (webhookUrl && !isValidWebhook(webhookUrl)) {
      setEditChannelError("Webhook URL must start with https://.")
      return
    }
    setEditChannelError(null)
    updateChannelMutation.mutate(
      {
        id: channelToEdit.id,
        input: {
          name,
          handle,
          externalId: editChannelForm.externalId.trim() || null,
          status: editChannelForm.status,
          ...(editChannelForm.accessToken.trim()
            ? { accessToken: editChannelForm.accessToken.trim() }
            : {}),
          webhookUrl: webhookUrl || null,
        },
      },
      {
        onSuccess: closeEditChannel,
        onError: (error) =>
          setEditChannelError(getErrorMessage(error, "Could not update channel.")),
      }
    )
  }

  function openDeleteChannel(channel: InboxChannel) {
    setChannelDeleteError(null)
    setChannelToDelete(channel)
  }

  function closeDeleteChannel() {
    setChannelToDelete(null)
    setChannelDeleteError(null)
  }

  function confirmDeleteChannel() {
    if (!channelToDelete) return
    setChannelDeleteError(null)
    deleteChannelMutation.mutate(channelToDelete.id, {
      onSuccess: closeDeleteChannel,
      onError: (error) =>
        setChannelDeleteError(getErrorMessage(error, "Could not delete channel.")),
    })
  }

  function openNewChat() {
    setNewChatForm({
      ...EMPTY_CHAT_FORM,
      channelId: channels[0] ? String(channels[0].id) : "",
    })
    setNewChatError(null)
    setNewChatOpen(true)
  }

  function closeNewChat() {
    setNewChatOpen(false)
    setNewChatForm(EMPTY_CHAT_FORM)
    setNewChatError(null)
  }

  function saveNewChat() {
    const channelId = Number(newChatForm.channelId)
    const customerName = newChatForm.customerName.trim()
    if (!channelId || !customerName) {
      setNewChatError("Channel and customer name are required.")
      return
    }
    const initialMessage = newChatForm.initialMessage.trim()
    setNewChatError(null)
    createConversationMutation.mutate(
      {
        channelId,
        customerName,
        customerHandle: newChatForm.customerHandle.trim() || null,
        customerPhone: newChatForm.customerPhone.trim() || null,
        assignedUserId: newChatForm.assignedUserId
          ? Number(newChatForm.assignedUserId)
          : null,
        ...(initialMessage ? { initialMessage } : {}),
      },
      {
        onSuccess: (created) => {
          setSelectedConversationId(created.id)
          closeNewChat()
        },
        onError: (error) =>
          setNewChatError(getErrorMessage(error, "Could not create conversation.")),
      }
    )
  }

  function openNewAgent() {
    setAgentModal({ mode: "create" })
    setAgentForm(EMPTY_AGENT_FORM)
    setAgentError(null)
  }

  function openEditAgent(agent: InboxAiAgent) {
    setAgentModal({ mode: "edit", agent })
    setAgentForm({
      name: agent.name,
      channels: agent.channels,
      language: agent.language,
      tone: agent.tone,
      prompt: agent.prompt ?? "",
    })
    setAgentError(null)
  }

  function closeAgentModal() {
    setAgentModal(null)
    setAgentForm(EMPTY_AGENT_FORM)
    setAgentError(null)
  }

  function saveAgent() {
    if (!agentModal) return
    const name = agentForm.name.trim()
    if (!name) {
      setAgentError("Agent name is required.")
      return
    }
    setAgentError(null)
    const input = {
      name,
      channels: agentForm.channels,
      language: agentForm.language,
      tone: agentForm.tone,
      prompt: agentForm.prompt.trim() || null,
    }
    const onSuccess = closeAgentModal
    const onError = (error: unknown) =>
      setAgentError(getErrorMessage(error, "Could not save AI agent."))
    if (agentModal.mode === "create") {
      createAgentMutation.mutate(input, { onSuccess, onError })
    } else {
      updateAgentMutation.mutate({ id: agentModal.agent.id, input }, { onSuccess, onError })
    }
  }

  function toggleAgent(agent: InboxAiAgent) {
    if (!canUpdate) return
    setAgentActionError(null)
    updateAgentMutation.mutate(
      { id: agent.id, input: { active: !agent.active } },
      {
        onError: (error) =>
          setAgentActionError(getErrorMessage(error, "Could not update AI agent.")),
      }
    )
  }

  function closeDeleteAgent() {
    setAgentToDelete(null)
    setAgentDeleteError(null)
  }

  function confirmDeleteAgent() {
    if (!agentToDelete) return
    setAgentDeleteError(null)
    deleteAgentMutation.mutate(agentToDelete.id, {
      onSuccess: closeDeleteAgent,
      onError: (error) =>
        setAgentDeleteError(getErrorMessage(error, "Could not delete agent.")),
    })
  }

  function openNewTeam() {
    setTeamModal({ mode: "create" })
    setTeamForm({
      ...EMPTY_TEAM_FORM,
      memberIds: user ? [user.id] : [],
    })
    setTeamError(null)
  }

  function openEditTeam(team: InboxTeam) {
    setTeamModal({ mode: "edit", team })
    setTeamForm({
      name: team.name,
      memberIds: team.memberIds,
      channelIds: team.channelIds,
      notifyOnAssign: team.notifyOnAssign,
    })
    setTeamError(null)
  }

  function closeTeamModal() {
    setTeamModal(null)
    setTeamForm(EMPTY_TEAM_FORM)
    setTeamError(null)
  }

  function saveTeam() {
    if (!teamModal) return
    const name = teamForm.name.trim()
    if (!name) {
      setTeamError("Team name is required.")
      return
    }
    setTeamError(null)
    const input = {
      name,
      memberIds: teamForm.memberIds,
      channelIds: teamForm.channelIds,
      notifyOnAssign: teamForm.notifyOnAssign,
    }
    const onSuccess = closeTeamModal
    const onError = (error: unknown) =>
      setTeamError(getErrorMessage(error, "Could not save team."))
    if (teamModal.mode === "create") {
      createTeamMutation.mutate(input, { onSuccess, onError })
    } else {
      updateTeamMutation.mutate({ id: teamModal.team.id, input }, { onSuccess, onError })
    }
  }

  function closeDeleteTeam() {
    setTeamToDelete(null)
    setTeamDeleteError(null)
  }

  function confirmDeleteTeam() {
    if (!teamToDelete) return
    setTeamDeleteError(null)
    deleteTeamMutation.mutate(teamToDelete.id, {
      onSuccess: closeDeleteTeam,
      onError: (error) =>
        setTeamDeleteError(getErrorMessage(error, "Could not delete team.")),
    })
  }

  if (!canRead) {
    return (
      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-6">
          <h1 className="text-lg font-semibold text-(--text-primary)">Access denied</h1>
          <p className="mt-2 text-sm text-(--text-muted)">
            You need marketing read permission to view the Automation Inbox.
          </p>
        </div>
      </div>
    )
  }

  const channelsQueryState: QueryState = {
    isPending: channelsQuery.isPending,
    isError: channelsQuery.isError,
    error: channelsQuery.error,
    refetch: () => void channelsQuery.refetch(),
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">Inbox</h1>
            <span className="inline-flex items-center rounded-full border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
              Beta
            </span>
            <StatusBadge variant="info" label="Manual Mode" />
          </div>
          <p className="text-sm text-(--text-muted)">
            Read and reply to customer chats, connect channels, and set up your team.
          </p>
        </div>
      </div>

      {oauthErrorNotice ? (
        <InlineNotice
          message={oauthErrorNotice}
          variant="error"
          ariaLive="assertive"
          dismissLabel="Dismiss OAuth error"
          onDismiss={() => setOauthErrorNotice(null)}
          className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"
        />
      ) : null}
      {oauthStartError ? (
        <InlineNotice
          message={oauthStartError}
          variant="error"
          ariaLive="assertive"
          dismissLabel="Dismiss OAuth error"
          onDismiss={() => setOauthStartError(null)}
          className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"
        />
      ) : null}
      {oauthSuccessNotice ? (
        <InlineNotice
          message={oauthSuccessNotice}
          variant="success"
          dismissLabel="Dismiss success notice"
          onDismiss={() => setOauthSuccessNotice(null)}
          className="flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-text) bg-(--status-delivered-bg) px-3 py-2 text-xs text-(--status-delivered-text)"
        />
      ) : null}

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
          channelsState={channelsQueryState}
          conversations={conversations}
          conversationsState={{
            isPending: conversationsQuery.isPending,
            isError: conversationsQuery.isError,
            error: conversationsQuery.error,
            refetch: () => void conversationsQuery.refetch(),
          }}
          detail={detailQuery.data ?? null}
          detailState={{
            isPending: detailQuery.isPending,
            isError: detailQuery.isError,
            error: detailQuery.error,
            refetch: () => void detailQuery.refetch(),
          }}
          filter={conversationFilter}
          onFilterChange={setConversationFilter}
          searchInput={searchInput}
          onSearchInputChange={setSearchInput}
          selectedConversation={conversations.find((c) => c.id === activeConversationId) ?? null}
          onSelectConversation={selectConversation}
          reply={reply}
          onReplyChange={(value) => {
            setReply(value)
            if (replyError) setReplyError(null)
          }}
          onSendReply={sendReply}
          replyPending={createMessageMutation.isPending}
          replyError={replyError}
          conversationActionError={conversationActionError}
          statusPending={updateConversationMutation.isPending}
          onToggleStatus={toggleConversationStatus}
          onAssign={assignConversation}
          people={teamPeople}
          canCreate={canCreate}
          canUpdate={canUpdate}
          onOpenNewChat={openNewChat}
          onGoChannels={() => setTab("channels")}
        />
      ) : null}

      {activeTab === "channels" ? (
        <ChannelsTab
          channels={channels}
          state={channelsQueryState}
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDelete}
          onOpenInbox={() => setTab("chats")}
          onConnect={openConnectModal}
          onStartOAuth={handleStartOAuth}
          providers={oauthProvidersQuery.data}
          startingOAuthTarget={startingOAuthTarget}
          onEdit={openEditChannel}
          onDelete={openDeleteChannel}
        />
      ) : null}

      {activeTab === "ai-agent" ? (
        <AiAgentTab
          agents={agentsQuery.data ?? []}
          state={{
            isPending: agentsQuery.isPending,
            isError: agentsQuery.isError,
            error: agentsQuery.error,
            refetch: () => void agentsQuery.refetch(),
          }}
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDelete}
          togglePending={updateAgentMutation.isPending}
          actionError={agentActionError}
          onNew={openNewAgent}
          onEdit={openEditAgent}
          onToggle={toggleAgent}
          onDelete={(agent) => {
            setAgentDeleteError(null)
            setAgentToDelete(agent)
          }}
        />
      ) : null}

      {activeTab === "team" ? (
        <TeamTab
          teams={teamsQuery.data ?? []}
          channels={channels}
          people={teamPeople}
          state={{
            isPending: teamsQuery.isPending,
            isError: teamsQuery.isError,
            error: teamsQuery.error,
            refetch: () => void teamsQuery.refetch(),
          }}
          isPeopleLoading={isShopAdmin && shopUsersQuery.isPending}
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDelete}
          onNew={openNewTeam}
          onEdit={openEditTeam}
          onDelete={(team) => {
            setTeamDeleteError(null)
            setTeamToDelete(team)
          }}
        />
      ) : null}

      {activeTab === "reports" ? (
        <ReportsTab
          reports={reportsQuery.data ?? null}
          state={{
            isPending: reportsQuery.isPending,
            isError: reportsQuery.isError,
            error: reportsQuery.error,
            refetch: () => void reportsQuery.refetch(),
          }}
        />
      ) : null}

      <ConnectChannelModal
        target={connectTarget}
        form={connectForm}
        error={connectError}
        isPending={createChannelMutation.isPending}
        onFormChange={setConnectForm}
        onClose={closeConnectModal}
        onConfirm={confirmConnect}
      />

      <EditChannelModal
        channel={channelToEdit}
        form={editChannelForm}
        error={editChannelError}
        isPending={updateChannelMutation.isPending}
        onFormChange={setEditChannelForm}
        onClose={closeEditChannel}
        onSave={saveEditChannel}
      />

      <ConfirmationDialog
        open={channelToDelete !== null}
        title="Delete channel"
        description={
          channelToDelete ? (
            <span>
              Delete <span className="font-medium">{channelToDelete.name}</span>? This also deletes
              its conversations, messages, and team links. This cannot be undone.
            </span>
          ) : (
            ""
          )
        }
        confirmLabel="Delete channel"
        variant="danger"
        icon={Trash2}
        isPending={deleteChannelMutation.isPending}
        errorMessage={channelDeleteError}
        onCancel={closeDeleteChannel}
        onConfirm={confirmDeleteChannel}
      />

      <NewChatModal
        open={newChatOpen}
        form={newChatForm}
        channels={channels}
        people={teamPeople}
        error={newChatError}
        isPending={createConversationMutation.isPending}
        onFormChange={setNewChatForm}
        onClose={closeNewChat}
        onSave={saveNewChat}
      />

      <NewAgentModal
        mode={agentModal?.mode ?? null}
        form={agentForm}
        error={agentError}
        isPending={createAgentMutation.isPending || updateAgentMutation.isPending}
        onFormChange={setAgentForm}
        onClose={closeAgentModal}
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
        isPending={deleteAgentMutation.isPending}
        errorMessage={agentDeleteError}
        onCancel={closeDeleteAgent}
        onConfirm={confirmDeleteAgent}
      />

      <NewTeamModal
        mode={teamModal?.mode ?? null}
        form={teamForm}
        people={teamPeople}
        channels={channels}
        isPeopleLoading={isShopAdmin && shopUsersQuery.isPending}
        error={teamError}
        isPending={createTeamMutation.isPending || updateTeamMutation.isPending}
        onFormChange={setTeamForm}
        onClose={closeTeamModal}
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
        isPending={deleteTeamMutation.isPending}
        errorMessage={teamDeleteError}
        onCancel={closeDeleteTeam}
        onConfirm={confirmDeleteTeam}
      />

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-3">
        <p className="text-xs text-(--text-muted)">
          Manual setup remains a preview: incoming webhooks are not connected yet, and data is
          stored in your shop's database.
        </p>
      </div>

      {oauthSessionId ? (
        <OAuthAccountPickerModal
          session={oauthSessionQuery.data}
          isPending={oauthSessionQuery.isPending}
          isError={oauthSessionQuery.isError}
          error={oauthSessionQuery.error}
          isCompleting={completeOAuthMutation.isPending}
          errorMessage={oauthPickerError}
          onRetry={() => void oauthSessionQuery.refetch()}
          onClose={() => {
            setOauthPickerError(null)
            clearOAuthSessionParam()
          }}
          onComplete={handleCompleteOAuth}
        />
      ) : null}
    </div>
  )
}

function ChatsTab({
  channels,
  channelsState,
  conversations,
  conversationsState,
  detail,
  detailState,
  filter,
  onFilterChange,
  searchInput,
  onSearchInputChange,
  selectedConversation,
  onSelectConversation,
  reply,
  onReplyChange,
  onSendReply,
  replyPending,
  replyError,
  conversationActionError,
  statusPending,
  onToggleStatus,
  onAssign,
  people,
  canCreate,
  canUpdate,
  onOpenNewChat,
  onGoChannels,
}: {
  channels: InboxChannel[]
  channelsState: QueryState
  conversations: InboxConversation[]
  conversationsState: QueryState
  detail: InboxConversationDetail | null
  detailState: QueryState
  filter: InboxConversationsFilter
  onFilterChange: (filter: InboxConversationsFilter) => void
  searchInput: string
  onSearchInputChange: (value: string) => void
  selectedConversation: InboxConversation | null
  onSelectConversation: (conversation: InboxConversation) => void
  reply: string
  onReplyChange: (value: string) => void
  onSendReply: () => void
  replyPending: boolean
  replyError: string | null
  conversationActionError: string | null
  statusPending: boolean
  onToggleStatus: (detail: InboxConversationDetail) => void
  onAssign: (conversationId: number, value: string) => void
  people: PersonOption[]
  canCreate: boolean
  canUpdate: boolean
  onOpenNewChat: () => void
  onGoChannels: () => void
}) {
  if (channelsState.isPending) {
    return (
      <LoadingState className="flex min-h-[420px] items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface)">
        <p className="text-sm text-(--text-muted)">Loading inbox...</p>
      </LoadingState>
    )
  }

  if (channelsState.isError) {
    return (
      <ErrorState
        className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-6 text-center"
        message={getErrorMessage(channelsState.error, "Could not load channels.")}
        onRetry={channelsState.refetch}
        messageClassName="text-sm text-(--status-cancelled-text)"
        buttonClassName={secondaryButtonClass}
      />
    )
  }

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

  const channelTypes = Array.from(new Set(channels.map((c) => c.type)))

  return (
    <div className="grid min-h-[560px] grid-cols-1 gap-4 xl:grid-cols-[280px_minmax(0,1fr)_300px]">
      <div className="flex min-h-0 flex-col rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="space-y-3 border-b border-(--border-light) p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-(--text-primary)">Conversations</h2>
            <div className="flex items-center gap-2">
              <span className="text-xs text-(--text-muted) tabular-nums">{conversations.length}</span>
              {canCreate ? (
                <button
                  type="button"
                  onClick={onOpenNewChat}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-app) px-2 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  <Plus className="size-3.5" />
                  New chat
                </button>
              ) : null}
            </div>
          </div>
          <div>
            <label className="sr-only" htmlFor="conversation-search">
              Search conversations
            </label>
            <input
              id="conversation-search"
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search name or message..."
              maxLength={100}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="relative">
              <label className="sr-only" htmlFor="thread-filter">
                Filter by channel
              </label>
              <select
                id="thread-filter"
                value={filter.channelType}
                onChange={(e) =>
                  onFilterChange({
                    ...filter,
                    channelType: e.target.value as InboxConversationsFilter["channelType"],
                  })
                }
                className={`${inputClass} appearance-none pr-8`}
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
            <div className="relative">
              <label className="sr-only" htmlFor="status-filter">
                Filter by status
              </label>
              <select
                id="status-filter"
                value={filter.status}
                onChange={(e) =>
                  onFilterChange({
                    ...filter,
                    status: e.target.value as InboxConversationsFilter["status"],
                  })
                }
                className={`${inputClass} appearance-none pr-8`}
              >
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-(--text-muted)" />
            </div>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {conversationsState.isPending ? (
            <LoadingState className="p-4">
              <p className="text-sm text-(--text-muted)">Loading conversations...</p>
            </LoadingState>
          ) : conversationsState.isError ? (
            <ErrorState
              className="space-y-2 p-4"
              message={getErrorMessage(conversationsState.error, "Could not load conversations.")}
              onRetry={conversationsState.refetch}
              messageClassName="text-xs text-(--status-cancelled-text)"
              buttonClassName={secondaryButtonClass}
            />
          ) : conversations.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No conversations"
                description="No conversations match the current filters."
                className="text-center"
                titleClassName="text-sm font-medium text-(--text-primary)"
                descriptionClassName="mt-1 text-xs text-(--text-muted)"
              />
            </div>
          ) : (
            <ul className="divide-y divide-(--border-light)">
              {conversations.map((conversation) => {
                const active = selectedConversation?.id === conversation.id
                return (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conversation)}
                      className={`flex w-full items-start gap-3 px-3 py-3 text-left transition-colors ${
                        active ? "bg-(--primary-soft)" : "hover:bg-(--bg-surface-hover)"
                      }`}
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--text-muted)">
                        <ChannelIcon type={conversation.channelType} className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-(--text-primary)">
                            {conversation.customerName}
                          </span>
                          {conversation.unreadCount > 0 ? (
                            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-(--primary) px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                              {conversation.unreadCount}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-(--text-muted)">
                          {conversation.preview || "No messages yet"}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-(--text-muted)">
                          <span>{channelLabel(conversation.channelType)}</span>
                          <span>{relativeTime(conversation.lastMessageAt)}</span>
                        </div>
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
        {selectedConversation ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--border-light) px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-(--text-primary)">
                  {selectedConversation.customerName}
                </p>
                <p className="text-xs text-(--text-muted)">
                  {channelLabel(selectedConversation.channelType)} conversation
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge
                  variant={selectedConversation.status === "open" ? "active" : "inactive"}
                  label={selectedConversation.status === "open" ? "Open" : "Closed"}
                />
                {canUpdate && detail ? (
                  <button
                    type="button"
                    disabled={statusPending}
                    onClick={() => onToggleStatus(detail)}
                    className={secondaryButtonClass}
                  >
                    {selectedConversation.status === "open" ? "Close" : "Reopen"}
                  </button>
                ) : null}
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto bg-(--bg-app) p-4">
              {detailState.isPending ? (
                <LoadingState className="py-6 text-center">
                  <p className="text-sm text-(--text-muted)">Loading messages...</p>
                </LoadingState>
              ) : detailState.isError ? (
                <ErrorState
                  className="space-y-2 py-6 text-center"
                  message={getErrorMessage(detailState.error, "Could not load this conversation.")}
                  onRetry={detailState.refetch}
                  messageClassName="text-xs text-(--status-cancelled-text)"
                  buttonClassName={secondaryButtonClass}
                />
              ) : detail && detail.messages.length > 0 ? (
                detail.messages.map((msg) => {
                  const isCustomer = msg.senderType === "customer"
                  const isAi = msg.senderType === "ai"
                  return (
                    <div key={msg.id} className={`flex ${isCustomer ? "justify-start" : "justify-end"}`}>
                      <div
                        className={`max-w-[85%] rounded-md border px-3 py-2 ${
                          isCustomer
                            ? "border-(--border-light) bg-(--bg-surface) text-(--text-primary)"
                            : isAi
                              ? "border-(--border-light) bg-(--bg-surface) text-(--text-primary)"
                              : "border-(--primary) bg-(--primary-soft) text-(--text-primary)"
                        }`}
                      >
                        {isAi ? (
                          <span className="mb-1 inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-1.5 py-0.5 text-[10px] font-medium text-(--text-muted)">
                            AI
                          </span>
                        ) : null}
                        <p className="text-sm whitespace-pre-wrap">{msg.body}</p>
                        <p className="mt-1 text-xs text-(--text-muted)">
                          {formatTimestamp(msg.createdAt)}
                        </p>
                      </div>
                    </div>
                  )
                })
              ) : (
                <EmptyState
                  title="No messages yet"
                  description="Send the first reply or wait for a customer message."
                  className="py-6 text-center"
                  titleClassName="text-sm font-medium text-(--text-primary)"
                  descriptionClassName="mt-1 text-xs text-(--text-muted)"
                />
              )}
            </div>
            <div className="space-y-2 border-t border-(--border-light) p-3">
              {conversationActionError ? (
                <p className={inlineErrorClass}>{conversationActionError}</p>
              ) : null}
              {replyError ? <p className={inlineErrorClass}>{replyError}</p> : null}
              <div className="flex items-end gap-2">
                <label className="sr-only" htmlFor="reply-input">
                  Reply message
                </label>
                <textarea
                  id="reply-input"
                  rows={2}
                  value={reply}
                  onChange={(e) => onReplyChange(e.target.value)}
                  placeholder={canCreate ? "Write a reply..." : "You cannot reply to conversations."}
                  maxLength={4000}
                  disabled={!canCreate || replyPending}
                  className="min-h-[72px] flex-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary) disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={onSendReply}
                  disabled={!canCreate || replyPending || !reply.trim()}
                  className={primaryButtonClass}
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
        {selectedConversation ? (
          <div className="space-y-4 p-4">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-full bg-(--primary-soft) text-sm font-semibold text-(--primary)">
                {getInitials(selectedConversation.customerName)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-(--text-primary)">
                  {selectedConversation.customerName}
                </p>
                <p className="text-xs text-(--text-muted)">
                  {channelLabel(selectedConversation.channelType)}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <p className="text-xs font-medium text-(--text-muted)">Channel</p>
              <div className="flex items-center gap-2 text-sm text-(--text-primary)">
                <ChannelIcon type={selectedConversation.channelType} className="size-4" />
                <span>{channelLabel(selectedConversation.channelType)}</span>
              </div>
              {selectedConversation.customerHandle ? (
                <p className="truncate text-xs text-(--text-muted)">
                  Handle: {selectedConversation.customerHandle}
                </p>
              ) : null}
              {selectedConversation.customerPhone ? (
                <p className="truncate text-xs text-(--text-muted)">
                  Phone: {selectedConversation.customerPhone}
                </p>
              ) : null}
            </div>

            <div className="space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <label htmlFor="conversation-assignee" className="text-xs font-medium text-(--text-muted)">
                Assigned to
              </label>
              <select
                id="conversation-assignee"
                value={selectedConversation.assignedUserId ?? ""}
                onChange={(e) => onAssign(selectedConversation.id, e.target.value)}
                disabled={!canUpdate}
                className={`${inputClass} appearance-none disabled:opacity-60`}
              >
                <option value="">Unassigned</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-(--text-muted)">
                Last activity: {relativeTime(selectedConversation.lastMessageAt)}
              </p>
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
  state,
  canCreate,
  canUpdate,
  canDelete,
  providers,
  startingOAuthTarget,
  onOpenInbox,
  onConnect,
  onStartOAuth,
  onEdit,
  onDelete,
}: {
  channels: InboxChannel[]
  state: QueryState
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  providers: OAuthProvidersStatus | undefined
  startingOAuthTarget: OAuthTarget | null
  onOpenInbox: () => void
  onConnect: (def: ChannelDef) => void
  onStartOAuth: (target: OAuthTarget) => void
  onEdit: (channel: InboxChannel) => void
  onDelete: (channel: InboxChannel) => void
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--border-light) px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">Your channels</h2>
            <p className="text-xs text-(--text-muted)">
              <span className="tabular-nums">{channels.length}</span> saved
            </p>
          </div>
          <button type="button" onClick={onOpenInbox} className={secondaryButtonClass}>
            Open inbox
          </button>
        </div>
        <div className="p-4">
          {state.isPending ? (
            <LoadingState className="flex min-h-[120px] items-center justify-center">
              <p className="text-sm text-(--text-muted)">Loading channels...</p>
            </LoadingState>
          ) : state.isError ? (
            <ErrorState
              className="flex min-h-[120px] flex-col items-center justify-center gap-3 text-center"
              message={getErrorMessage(state.error, "Could not load channels.")}
              onRetry={state.refetch}
              messageClassName="text-sm text-(--status-cancelled-text)"
              buttonClassName={secondaryButtonClass}
            />
          ) : channels.length === 0 ? (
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
                <li
                  key={channel.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--text-primary)">
                      <ChannelIcon type={channel.type} className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-(--text-primary)">
                          {channel.name}
                        </p>
                        <StatusBadge
                          variant={channel.status === "connected" ? "active" : "inactive"}
                          label={channel.status === "connected" ? "Connected" : "Disconnected"}
                        />
                      </div>
                      <p className="truncate text-xs text-(--text-muted)">
                        {channelLabel(channel.type)} · {channel.handle}
                        {channel.externalId ? ` · ID ${channel.externalId}` : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-(--text-muted)">
                        {channel.hasAccessToken
                          ? `Token saved (${channel.accessTokenPreview})`
                          : "No token"}
                      </p>
                      {channel.webhookUrl ? (
                        <p className="mt-0.5 truncate text-xs text-(--text-muted)">
                          Webhook: {channel.webhookUrl}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {canUpdate ? (
                      <button
                        type="button"
                        onClick={() => onEdit(channel)}
                        className={secondaryButtonClass}
                      >
                        <Pencil className="size-3.5" />
                        Edit / Token
                      </button>
                    ) : null}
                    {canDelete ? (
                      <button
                        type="button"
                        onClick={() => onDelete(channel)}
                        className={dangerButtonClass}
                      >
                        <Trash2 className="size-3.5" />
                        Delete
                      </button>
                    ) : null}
                  </div>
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
          {CHANNEL_DEFS.map((def) => {
            const oauthTarget = oauthTargetForChannel(def.type)
            const oauthConfigured = oauthTarget
              ? isChannelOAuthConfigured(oauthTarget, providers)
              : false
            const oauthBusy =
              oauthTarget !== null && startingOAuthTarget === oauthTarget
            const oauthDisabled =
              oauthTarget === null ||
              !canCreate ||
              !oauthConfigured ||
              startingOAuthTarget !== null

            return (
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

                {oauthTarget ? (
                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => onStartOAuth(oauthTarget)}
                      disabled={oauthDisabled}
                      aria-disabled={oauthDisabled}
                      title={oauthConfigured ? undefined : oauthNotConfiguredNote(oauthTarget)}
                      className="inline-flex h-9 w-full items-center justify-center rounded-md bg-(--primary) px-3 text-sm font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {oauthBusy ? "Connecting…" : def.actionLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => onConnect(def)}
                      disabled={!canCreate}
                      className="inline-flex h-8 w-full items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Manual setup (Preview)
                    </button>
                    {!oauthConfigured ? (
                      <p className="text-[11px] leading-relaxed text-(--text-muted)">
                        {oauthNotConfiguredNote(oauthTarget)}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onConnect(def)}
                    disabled={def.comingSoon || !canCreate}
                    className={`mt-4 inline-flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium transition-colors ${
                      def.comingSoon || !canCreate
                        ? "cursor-not-allowed border border-(--border-light) bg-(--bg-app) text-(--text-muted)"
                        : "bg-(--primary) text-white hover:bg-(--primary-hover)"
                    }`}
                  >
                    {def.actionLabel}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-3">
        <p className="text-xs text-(--text-muted)">
          Channel access tokens are encrypted server-side with AES-256-GCM and never returned in
          full. Leave the token field blank when editing to keep the saved token.
        </p>
      </div>
    </div>
  )
}

function AiAgentTab({
  agents,
  state,
  canCreate,
  canUpdate,
  canDelete,
  togglePending,
  actionError,
  onNew,
  onEdit,
  onToggle,
  onDelete,
}: {
  agents: InboxAiAgent[]
  state: QueryState
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  togglePending: boolean
  actionError: string | null
  onNew: () => void
  onEdit: (agent: InboxAiAgent) => void
  onToggle: (agent: InboxAiAgent) => void
  onDelete: (agent: InboxAiAgent) => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-4">
        <div>
          <h2 className="text-sm font-semibold text-(--text-primary)">AI Agents</h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Create agent profiles that can reply to customers and hand off to your team.
          </p>
        </div>
        {canCreate ? (
          <button type="button" onClick={onNew} className={primaryButtonClass}>
            <Plus className="size-4" />
            New agent
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-4 py-3">
        <p className="text-xs text-(--text-primary)">
          <span className="font-medium">AI source:</span> Agent settings only (auto-reply is not
          connected yet)
        </p>
        <p className="text-xs text-(--text-muted)">
          Configure in{" "}
          <Link
            to="/shop/automation/ai-studio"
            className="font-medium text-(--primary) underline-offset-2 hover:underline"
          >
            AI Studio
          </Link>
        </p>
        {actionError ? <p className={inlineErrorClass}>{actionError}</p> : null}
      </div>

      {state.isPending ? (
        <LoadingState className="flex min-h-[220px] items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface)">
          <p className="text-sm text-(--text-muted)">Loading AI agents...</p>
        </LoadingState>
      ) : state.isError ? (
        <ErrorState
          className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-6 text-center"
          message={getErrorMessage(state.error, "Could not load AI agents.")}
          onRetry={state.refetch}
          messageClassName="text-sm text-(--status-cancelled-text)"
          buttonClassName={secondaryButtonClass}
        />
      ) : agents.length === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-(--border-light) bg-(--bg-surface) px-4 py-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--primary)">
            <Bot className="size-6" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-(--text-primary)">
            Create your first AI Agent
          </h3>
          <p className="mt-1 max-w-md text-xs text-(--text-muted)">
            Set a name, tone, and channels so an agent can answer common customer questions.
          </p>
          {canCreate ? (
            <button type="button" onClick={onNew} className="mt-4 inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)">
              <Plus className="size-4" />
              New agent
            </button>
          ) : null}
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
                <StatusBadge
                  variant={agent.active ? "active" : "inactive"}
                  label={agent.active ? "Active" : "Inactive"}
                />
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
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-(--border-light) pt-3">
                <div className="flex items-center gap-2">
                  {canUpdate ? (
                    <>
                      <button
                        type="button"
                        disabled={togglePending}
                        onClick={() => onToggle(agent)}
                        className={secondaryButtonClass}
                      >
                        {agent.active ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(agent)}
                        className={secondaryButtonClass}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </button>
                    </>
                  ) : null}
                </div>
                {canDelete ? (
                  <button type="button" onClick={() => onDelete(agent)} className={dangerButtonClass}>
                    <Trash2 className="size-3.5" />
                    Delete
                  </button>
                ) : null}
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
  state,
  isPeopleLoading,
  canCreate,
  canUpdate,
  canDelete,
  onNew,
  onEdit,
  onDelete,
}: {
  teams: InboxTeam[]
  channels: InboxChannel[]
  people: PersonOption[]
  state: QueryState
  isPeopleLoading: boolean
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  onNew: () => void
  onEdit: (team: InboxTeam) => void
  onDelete: (team: InboxTeam) => void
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
        {canCreate ? (
          <button type="button" onClick={onNew} className={primaryButtonClass}>
            <Plus className="size-4" />
            New team
          </button>
        ) : null}
      </div>

      {state.isPending ? (
        <LoadingState className="flex min-h-[220px] items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface)">
          <p className="text-sm text-(--text-muted)">Loading teams...</p>
        </LoadingState>
      ) : state.isError ? (
        <ErrorState
          className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-6 text-center"
          message={getErrorMessage(state.error, "Could not load teams.")}
          onRetry={state.refetch}
          messageClassName="text-sm text-(--status-cancelled-text)"
          buttonClassName={secondaryButtonClass}
        />
      ) : teams.length === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-(--border-light) bg-(--bg-surface) px-4 py-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app) text-(--primary)">
            <Users className="size-6" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-(--text-primary)">
            Create your first team
          </h3>
          <p className="mt-1 max-w-md text-xs text-(--text-muted)">
            Group people together and assign the channels they look after.
          </p>
          {canCreate ? (
            <button type="button" onClick={onNew} className="mt-4 inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)">
              <Plus className="size-4" />
              New team
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {teams.map((team) => {
            const memberNames = team.members.length > 0
              ? team.members.map((m) => m.name || m.email)
              : team.memberIds
                  .map((id) => people.find((p) => p.id === id)?.name)
                  .filter((n): n is string => Boolean(n))
            const channelNames = team.channels.length > 0
              ? team.channels.map((c) => c.name)
              : team.channelIds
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
                  <div className="flex items-center gap-2">
                    {canUpdate ? (
                      <button type="button" onClick={() => onEdit(team)} className={secondaryButtonClass}>
                        <Pencil className="size-3.5" />
                        Edit
                      </button>
                    ) : null}
                    {canDelete ? (
                      <button type="button" onClick={() => onDelete(team)} className={dangerButtonClass}>
                        <Trash2 className="size-3.5" />
                        Delete
                      </button>
                    ) : null}
                  </div>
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
                  {isPeopleLoading ? (
                    <p className="text-xs text-(--text-muted)">Loading team members...</p>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ReportsTab({
  reports,
  state,
}: {
  reports: InboxReports | null
  state: QueryState
}) {
  return (
    <div className="space-y-4">
      {state.isPending ? (
        <LoadingState className="flex min-h-[220px] items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface)">
          <p className="text-sm text-(--text-muted)">Loading reports...</p>
        </LoadingState>
      ) : state.isError ? (
        <ErrorState
          className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-6 text-center"
          message={getErrorMessage(state.error, "Could not load reports.")}
          onRetry={state.refetch}
          messageClassName="text-sm text-(--status-cancelled-text)"
          buttonClassName={secondaryButtonClass}
        />
      ) : reports ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total Conversations", value: String(reports.totalConversations) },
              {
                label: "Avg First Response",
                value:
                  reports.avgFirstResponseMinutes === null
                    ? "—"
                    : `${reports.avgFirstResponseMinutes}m`,
              },
              { label: "AI Handled", value: `${reports.aiHandledPercent}%` },
              { label: "Orders Created", value: String(reports.ordersCreated) },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4"
              >
                <p className="text-xs font-medium text-(--text-muted)">{card.label}</p>
                <p className="mt-2 text-2xl font-bold text-(--text-primary) tabular-nums">
                  {card.value}
                </p>
              </div>
            ))}
          </div>
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-(--text-primary)">Conversation volume</h2>
                <p className="text-xs text-(--text-muted)">
                  Breakdown of conversations by channel.
                </p>
              </div>
            </div>
            <div className="mt-4">
              {reports.totalConversations > 0 ? (
                <div className="space-y-3">
                  {reports.channelBreakdown.map((row) => {
                    const percent = Math.round((row.count / reports.totalConversations) * 100)
                    return (
                      <div key={row.channelType} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-xs text-(--text-primary)">
                          <span>{channelLabel(row.channelType as InboxChannelType)}</span>
                          <span className="tabular-nums text-(--text-muted)">
                            <span className="tabular-nums">{row.count}</span> ({percent}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-(--bg-app)">
                          <div
                            className="h-full rounded-full bg-(--primary)"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <EmptyState
                  title="No report data yet"
                  description="Connect a channel and start conversations to see reporting here."
                  className="flex min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-(--border-light) bg-(--bg-app) px-4 py-8 text-center"
                  titleClassName="text-sm font-semibold text-(--text-primary)"
                  descriptionClassName="mt-1 max-w-md text-xs text-(--text-muted)"
                />
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

function ConnectChannelModal({
  target,
  form,
  error,
  isPending,
  onFormChange,
  onClose,
  onConfirm,
}: {
  target: ChannelDef | null
  form: ConnectForm
  error: string | null
  isPending: boolean
  onFormChange: (form: ConnectForm) => void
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
      closeDisabled={isPending}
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
          {error ? <p className={inlineErrorClass}>{error}</p> : null}
          <div className="space-y-1.5">
            <label htmlFor="channel-name" className="text-xs font-medium text-(--text-primary)">
              Channel name
            </label>
            <input
              id="channel-name"
              type="text"
              value={form.name}
              onChange={(e) => onFormChange({ ...form, name: e.target.value })}
              placeholder={`${target.label} account`}
              maxLength={120}
              required
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="channel-handle" className="text-xs font-medium text-(--text-primary)">
              Account handle
            </label>
            <input
              id="channel-handle"
              type="text"
              value={form.handle}
              onChange={(e) => onFormChange({ ...form, handle: e.target.value })}
              placeholder={target.type === "whatsapp" ? "+8801XXXXXXXXX" : "@your-account"}
              maxLength={150}
              required
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="channel-external-id" className="text-xs font-medium text-(--text-primary)">
              {idLabel}
            </label>
            <input
              id="channel-external-id"
              type="text"
              value={form.externalId}
              onChange={(e) => onFormChange({ ...form, externalId: e.target.value })}
              placeholder="Optional"
              maxLength={150}
              className={inputClass}
            />
          </div>
          <div className="rounded-md border border-(--border-light) bg-(--bg-app)">
            <button
              type="button"
              onClick={() => onFormChange({ ...form, advancedOpen: !form.advancedOpen })}
              aria-expanded={form.advancedOpen}
              className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
            >
              <span className="text-xs font-medium text-(--text-primary)">
                Token &amp; webhook (optional)
              </span>
              <ChevronDown
                className={`size-4 text-(--text-muted) transition-transform ${form.advancedOpen ? "rotate-180" : ""}`}
              />
            </button>
            {form.advancedOpen ? (
              <div className="space-y-3 border-t border-(--border-light) px-3 py-3">
                <div className="space-y-1.5">
                  <label htmlFor="connect-token" className="text-xs font-medium text-(--text-primary)">
                    Access token
                  </label>
                  <input
                    id="connect-token"
                    type="password"
                    value={form.accessToken}
                    onChange={(e) => onFormChange({ ...form, accessToken: e.target.value })}
                    autoComplete="new-password"
                    placeholder="Optional"
                    maxLength={2000}
                    className={inputClass}
                  />
                  <p className="text-xs text-(--text-muted)">
                    Encrypted server-side (AES-256-GCM). Never returned in full.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="connect-webhook" className="text-xs font-medium text-(--text-primary)">
                    Webhook URL
                  </label>
                  <input
                    id="connect-webhook"
                    type="text"
                    value={form.webhookUrl}
                    onChange={(e) => onFormChange({ ...form, webhookUrl: e.target.value })}
                    placeholder="https://..."
                    maxLength={500}
                    className={inputClass}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            Cancel
          </button>
          <button type="submit" disabled={isPending} className={primaryButtonClass}>
            {isPending ? "Connecting..." : "Connect channel"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

function EditChannelModal({
  channel,
  form,
  error,
  isPending,
  onFormChange,
  onClose,
  onSave,
}: {
  channel: InboxChannel | null
  form: EditChannelForm | null
  error: string | null
  isPending: boolean
  onFormChange: (form: EditChannelForm) => void
  onClose: () => void
  onSave: () => void
}) {
  if (!channel || !form) return null

  return (
    <DialogShell
      title={`Edit ${channel.name}`}
      icon={<Pencil className="size-4" />}
      closeDisabled={isPending}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave()
        }}
      >
        <div className="space-y-4 px-5 py-4">
          {error ? <p className={inlineErrorClass}>{error}</p> : null}
          <div className="space-y-1.5">
            <label htmlFor="edit-channel-name" className="text-xs font-medium text-(--text-primary)">
              Channel name
            </label>
            <input
              id="edit-channel-name"
              type="text"
              value={form.name}
              onChange={(e) => onFormChange({ ...form, name: e.target.value })}
              maxLength={120}
              required
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-channel-handle" className="text-xs font-medium text-(--text-primary)">
              Account handle
            </label>
            <input
              id="edit-channel-handle"
              type="text"
              value={form.handle}
              onChange={(e) => onFormChange({ ...form, handle: e.target.value })}
              maxLength={150}
              required
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="edit-channel-external" className="text-xs font-medium text-(--text-primary)">
                External ID
              </label>
              <input
                id="edit-channel-external"
                type="text"
                value={form.externalId}
                onChange={(e) => onFormChange({ ...form, externalId: e.target.value })}
                maxLength={150}
                placeholder="Optional"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="edit-channel-status" className="text-xs font-medium text-(--text-primary)">
                Status
              </label>
              <select
                id="edit-channel-status"
                value={form.status}
                onChange={(e) =>
                  onFormChange({ ...form, status: e.target.value as InboxChannelStatus })
                }
                className={inputClass}
              >
                <option value="connected">Connected</option>
                <option value="disconnected">Disconnected</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-channel-token" className="text-xs font-medium text-(--text-primary)">
              New access token
            </label>
            <input
              id="edit-channel-token"
              type="password"
              value={form.accessToken}
              onChange={(e) => onFormChange({ ...form, accessToken: e.target.value })}
              autoComplete="new-password"
              maxLength={2000}
              placeholder="Leave blank to keep saved token"
              className={inputClass}
            />
            <p className="text-xs text-(--text-muted)">
              {channel.hasAccessToken
                ? `Token saved (${channel.accessTokenPreview}). Enter a new token to replace it.`
                : "No token saved."}
            </p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-channel-webhook" className="text-xs font-medium text-(--text-primary)">
              Webhook URL
            </label>
            <input
              id="edit-channel-webhook"
              type="text"
              value={form.webhookUrl}
              onChange={(e) => onFormChange({ ...form, webhookUrl: e.target.value })}
              maxLength={500}
              placeholder="https://..."
              className={inputClass}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            Cancel
          </button>
          <button type="submit" disabled={isPending} className={primaryButtonClass}>
            {isPending ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

function NewChatModal({
  open,
  form,
  channels,
  people,
  error,
  isPending,
  onFormChange,
  onClose,
  onSave,
}: {
  open: boolean
  form: NewChatForm
  channels: InboxChannel[]
  people: PersonOption[]
  error: string | null
  isPending: boolean
  onFormChange: (form: NewChatForm) => void
  onClose: () => void
  onSave: () => void
}) {
  if (!open) return null

  return (
    <DialogShell
      title="New chat"
      icon={<MessageSquare className="size-4" />}
      closeDisabled={isPending}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave()
        }}
      >
        <div className="space-y-4 px-5 py-4">
          {error ? <p className={inlineErrorClass}>{error}</p> : null}
          <div className="space-y-1.5">
            <label htmlFor="new-chat-channel" className="text-xs font-medium text-(--text-primary)">
              Channel
            </label>
            <select
              id="new-chat-channel"
              value={form.channelId}
              onChange={(e) => onFormChange({ ...form, channelId: e.target.value })}
              required
              className={inputClass}
            >
              <option value="">Select a channel</option>
              {channels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.name} ({channelLabel(channel.type)})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-chat-name" className="text-xs font-medium text-(--text-primary)">
              Customer name
            </label>
            <input
              id="new-chat-name"
              type="text"
              value={form.customerName}
              onChange={(e) => onFormChange({ ...form, customerName: e.target.value })}
              maxLength={150}
              required
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="new-chat-handle" className="text-xs font-medium text-(--text-primary)">
                Customer handle
              </label>
              <input
                id="new-chat-handle"
                type="text"
                value={form.customerHandle}
                onChange={(e) => onFormChange({ ...form, customerHandle: e.target.value })}
                maxLength={150}
                placeholder="Optional"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="new-chat-phone" className="text-xs font-medium text-(--text-primary)">
                Customer phone
              </label>
              <input
                id="new-chat-phone"
                type="text"
                value={form.customerPhone}
                onChange={(e) => onFormChange({ ...form, customerPhone: e.target.value })}
                maxLength={32}
                placeholder="Optional"
                className={inputClass}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-chat-assignee" className="text-xs font-medium text-(--text-primary)">
              Assign to
            </label>
            <select
              id="new-chat-assignee"
              value={form.assignedUserId}
              onChange={(e) => onFormChange({ ...form, assignedUserId: e.target.value })}
              className={inputClass}
            >
              <option value="">Unassigned</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-chat-message" className="text-xs font-medium text-(--text-primary)">
              Initial message
            </label>
            <textarea
              id="new-chat-message"
              rows={3}
              value={form.initialMessage}
              onChange={(e) => onFormChange({ ...form, initialMessage: e.target.value })}
              maxLength={2000}
              placeholder="Optional customer message"
              className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            Cancel
          </button>
          <button type="submit" disabled={isPending} className={primaryButtonClass}>
            {isPending ? "Creating..." : "Create chat"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

function NewAgentModal({
  mode,
  form,
  error,
  isPending,
  onFormChange,
  onClose,
  onSave,
}: {
  mode: "create" | "edit" | null
  form: AgentForm
  error: string | null
  isPending: boolean
  onFormChange: (form: AgentForm) => void
  onClose: () => void
  onSave: () => void
}) {
  if (!mode) return null

  function toggleChannel(type: InboxActiveChannelType) {
    onFormChange({
      ...form,
      channels: form.channels.includes(type)
        ? form.channels.filter((c) => c !== type)
        : [...form.channels, type],
    })
  }

  return (
    <DialogShell
      title={mode === "create" ? "New AI Agent" : "Edit AI Agent"}
      icon={<Bot className="size-4" />}
      closeDisabled={isPending}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave()
        }}
      >
        <div className="space-y-4 px-5 py-4">
          {error ? <p className={inlineErrorClass}>{error}</p> : null}
          <div className="space-y-1.5">
            <label htmlFor="agent-name" className="text-xs font-medium text-(--text-primary)">
              Agent name
            </label>
            <input
              id="agent-name"
              type="text"
              value={form.name}
              onChange={(e) => onFormChange({ ...form, name: e.target.value })}
              maxLength={120}
              required
              placeholder="e.g. Sales Assistant"
              className={inputClass}
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-(--text-primary)">Assigned channels</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ACTIVE_CHANNEL_TYPES.map((type) => (
                <label
                  key={type}
                  className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm text-(--text-primary)"
                >
                  <input
                    type="checkbox"
                    checked={form.channels.includes(type)}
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
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="agent-language" className="text-xs font-medium text-(--text-primary)">
                Language
              </label>
              <select
                id="agent-language"
                value={form.language}
                onChange={(e) =>
                  onFormChange({ ...form, language: e.target.value as InboxAgentLanguage })
                }
                className={inputClass}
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
                value={form.tone}
                onChange={(e) => onFormChange({ ...form, tone: e.target.value as InboxAgentTone })}
                className={inputClass}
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
              value={form.prompt}
              onChange={(e) => onFormChange({ ...form, prompt: e.target.value })}
              maxLength={3000}
              placeholder="How should this agent greet customers and what should it help with?"
              className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            Cancel
          </button>
          <button type="submit" disabled={isPending} className={primaryButtonClass}>
            {isPending ? "Saving..." : "Save agent"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

function NewTeamModal({
  mode,
  form,
  people,
  channels,
  isPeopleLoading,
  error,
  isPending,
  onFormChange,
  onClose,
  onSave,
}: {
  mode: "create" | "edit" | null
  form: TeamForm
  people: PersonOption[]
  channels: InboxChannel[]
  isPeopleLoading: boolean
  error: string | null
  isPending: boolean
  onFormChange: (form: TeamForm) => void
  onClose: () => void
  onSave: () => void
}) {
  if (!mode) return null

  function toggleMember(id: number) {
    onFormChange({
      ...form,
      memberIds: form.memberIds.includes(id)
        ? form.memberIds.filter((x) => x !== id)
        : [...form.memberIds, id],
    })
  }

  function toggleChannel(id: number) {
    onFormChange({
      ...form,
      channelIds: form.channelIds.includes(id)
        ? form.channelIds.filter((x) => x !== id)
        : [...form.channelIds, id],
    })
  }

  return (
    <DialogShell
      title={mode === "create" ? "New team" : "Edit team"}
      icon={<Users className="size-4" />}
      closeDisabled={isPending}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave()
        }}
      >
        <div className="space-y-4 px-5 py-4">
          {error ? <p className={inlineErrorClass}>{error}</p> : null}
          <div className="space-y-1.5">
            <label htmlFor="team-name" className="text-xs font-medium text-(--text-primary)">
              Team name
            </label>
            <input
              id="team-name"
              type="text"
              value={form.name}
              onChange={(e) => onFormChange({ ...form, name: e.target.value })}
              maxLength={120}
              required
              placeholder="e.g. Sales team"
              className={inputClass}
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
                      checked={form.memberIds.includes(person.id)}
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
            <p className="text-xs font-medium text-(--text-primary)">
              Pages and accounts this team looks after
            </p>
            <div className="space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              {channels.length === 0 ? (
                <p className="text-xs text-(--text-muted)">No channels connected yet.</p>
              ) : (
                channels.map((channel) => (
                  <label key={channel.id} className="flex items-center gap-2 text-sm text-(--text-primary)">
                    <input
                      type="checkbox"
                      checked={form.channelIds.includes(channel.id)}
                      onChange={() => toggleChannel(channel.id)}
                      className="size-4 rounded border-(--border-light)"
                    />
                    <ChannelIcon type={channel.type} className="size-3.5" />
                    <span className="min-w-0 flex-1 truncate">{channel.name}</span>
                    <span className="shrink-0 text-xs text-(--text-muted)">
                      {channelLabel(channel.type)}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>

          <label className="flex items-start gap-2 text-sm text-(--text-primary)">
            <input
              type="checkbox"
              checked={form.notifyOnAssign}
              onChange={(e) => onFormChange({ ...form, notifyOnAssign: e.target.checked })}
              className="mt-0.5 size-4 rounded border-(--border-light)"
            />
            <span>Send a notification to the person when a new chat is given to them</span>
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            Cancel
          </button>
          <button type="submit" disabled={isPending} className={primaryButtonClass}>
            {isPending ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}
