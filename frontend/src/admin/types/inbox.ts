export type InboxTabKey = "chats" | "channels" | "ai-agent" | "team" | "reports"

export type InboxChannelType =
  | "messenger"
  | "instagram"
  | "whatsapp"
  | "tiktok"
  | "website"
  | "telegram"

export type InboxActiveChannelType =
  | "messenger"
  | "instagram"
  | "whatsapp"
  | "tiktok"
  | "website"

export type InboxChannelStatus = "connected" | "disconnected"

export type InboxConversationStatus = "open" | "closed"

export type InboxMessageSenderType = "agent" | "customer" | "ai"

export type InboxAgentLanguage = "English" | "Bangla" | "Bilingual"

export type InboxAgentTone = "Friendly" | "Professional" | "Sales-focused"

export type InboxChannel = {
  id: number
  shopId: number
  type: InboxChannelType
  name: string
  handle: string
  externalId: string | null
  status: InboxChannelStatus
  webhookUrl: string | null
  hasAccessToken: boolean
  accessTokenPreview: string
  connectionMode?: "manual" | "oauth"
  tokenExpiresAt?: string | null
  createdAt: string
  updatedAt: string
}

export type CreateInboxChannelInput = {
  type: InboxChannelType
  name: string
  handle: string
  externalId?: string | null
  accessToken?: string
  webhookUrl?: string | null
}

export type UpdateInboxChannelInput = {
  name?: string
  handle?: string
  externalId?: string | null
  status?: InboxChannelStatus
  accessToken?: string
  webhookUrl?: string | null
}

export type InboxMessage = {
  id: number
  shopId: number
  conversationId: number
  senderType: InboxMessageSenderType
  senderUserId: number | null
  body: string
  createdAt: string
}

export type InboxConversation = {
  id: number
  shopId: number
  channelId: number
  channelType: InboxChannelType
  customerName: string
  customerHandle: string | null
  customerPhone: string | null
  preview: string
  status: InboxConversationStatus
  unreadCount: number
  assignedUserId: number | null
  aiHandled: boolean
  firstResponseAt: string | null
  lastMessageAt: string
  createdAt: string
  updatedAt: string
}

export type InboxConversationDetail = InboxConversation & {
  messages: InboxMessage[]
}

export type InboxConversationsFilter = {
  channelType: "all" | InboxChannelType
  status: "all" | InboxConversationStatus
  q?: string
}

export type CreateInboxConversationInput = {
  channelId: number
  customerName: string
  customerHandle?: string | null
  customerPhone?: string | null
  assignedUserId?: number | null
  initialMessage?: string
}

export type UpdateInboxConversationInput = {
  status?: InboxConversationStatus
  assignedUserId?: number | null
  markRead?: boolean
}

export type CreateInboxMessageInput = {
  body: string
  senderType?: InboxMessageSenderType
}

export type InboxAiAgent = {
  id: number
  shopId: number
  name: string
  channels: InboxActiveChannelType[]
  language: InboxAgentLanguage
  tone: InboxAgentTone
  prompt: string | null
  active: boolean
  createdAt: string
  updatedAt: string
}

export type CreateInboxAgentInput = {
  name: string
  channels?: InboxActiveChannelType[]
  language?: InboxAgentLanguage
  tone?: InboxAgentTone
  prompt?: string | null
  active?: boolean
}

export type UpdateInboxAgentInput = Partial<CreateInboxAgentInput>

export type InboxTeamMember = {
  id: number
  name: string
  email: string
}

export type InboxTeamChannel = {
  id: number
  name: string
  type: InboxChannelType
}

export type InboxTeam = {
  id: number
  shopId: number
  name: string
  notifyOnAssign: boolean
  memberIds: number[]
  channelIds: number[]
  members: InboxTeamMember[]
  channels: InboxTeamChannel[]
  createdAt: string
  updatedAt: string
}

export type CreateInboxTeamInput = {
  name: string
  memberIds?: number[]
  channelIds?: number[]
  notifyOnAssign?: boolean
}

export type UpdateInboxTeamInput = Partial<CreateInboxTeamInput>

export type InboxReports = {
  totalConversations: number
  openConversations: number
  aiHandledCount: number
  aiHandledPercent: number
  avgFirstResponseMinutes: number | null
  channelBreakdown: { channelType: string; count: number }[]
  ordersCreated: number
}
