import { apiRequest } from "./client"
import type {
  CreateInboxAgentInput,
  CreateInboxChannelInput,
  CreateInboxConversationInput,
  CreateInboxMessageInput,
  CreateInboxTeamInput,
  InboxAiAgent,
  InboxChannel,
  InboxConversation,
  InboxConversationDetail,
  InboxConversationsFilter,
  InboxMessage,
  InboxReports,
  InboxTeam,
  UpdateInboxAgentInput,
  UpdateInboxChannelInput,
  UpdateInboxConversationInput,
  UpdateInboxTeamInput,
} from "../types/inbox"

const BASE = "/shop/automation/inbox"

/** Shop-scoped Automation Inbox endpoints. Shop identity always comes from the session. */
export const inboxApi = {
  listChannels(signal?: AbortSignal): Promise<InboxChannel[]> {
    return apiRequest<InboxChannel[]>(`${BASE}/channels`, { signal })
  },

  createChannel(input: CreateInboxChannelInput): Promise<InboxChannel> {
    return apiRequest<InboxChannel>(`${BASE}/channels`, {
      method: "POST",
      body: input,
    })
  },

  updateChannel(
    id: number,
    input: UpdateInboxChannelInput
  ): Promise<InboxChannel> {
    return apiRequest<InboxChannel>(`${BASE}/channels/${id}`, {
      method: "PATCH",
      body: input,
    })
  },

  deleteChannel(id: number): Promise<{ id: number }> {
    return apiRequest<{ id: number }>(`${BASE}/channels/${id}`, {
      method: "DELETE",
    })
  },

  listConversations(
    params: InboxConversationsFilter,
    signal?: AbortSignal
  ): Promise<InboxConversation[]> {
    const search = new URLSearchParams()
    search.set("channelType", params.channelType)
    search.set("status", params.status)
    if (params.q) search.set("q", params.q)
    return apiRequest<InboxConversation[]>(
      `${BASE}/conversations?${search.toString()}`,
      { signal }
    )
  },

  createConversation(
    input: CreateInboxConversationInput
  ): Promise<InboxConversation> {
    return apiRequest<InboxConversation>(`${BASE}/conversations`, {
      method: "POST",
      body: input,
    })
  },

  getConversation(
    id: number,
    signal?: AbortSignal
  ): Promise<InboxConversationDetail> {
    return apiRequest<InboxConversationDetail>(`${BASE}/conversations/${id}`, {
      signal,
    })
  },

  updateConversation(
    id: number,
    input: UpdateInboxConversationInput
  ): Promise<InboxConversation> {
    return apiRequest<InboxConversation>(`${BASE}/conversations/${id}`, {
      method: "PATCH",
      body: input,
    })
  },

  createMessage(
    conversationId: number,
    input: CreateInboxMessageInput
  ): Promise<InboxMessage> {
    return apiRequest<InboxMessage>(
      `${BASE}/conversations/${conversationId}/messages`,
      { method: "POST", body: input }
    )
  },

  listAgents(signal?: AbortSignal): Promise<InboxAiAgent[]> {
    return apiRequest<InboxAiAgent[]>(`${BASE}/agents`, { signal })
  },

  createAgent(input: CreateInboxAgentInput): Promise<InboxAiAgent> {
    return apiRequest<InboxAiAgent>(`${BASE}/agents`, {
      method: "POST",
      body: input,
    })
  },

  updateAgent(
    id: number,
    input: UpdateInboxAgentInput
  ): Promise<InboxAiAgent> {
    return apiRequest<InboxAiAgent>(`${BASE}/agents/${id}`, {
      method: "PATCH",
      body: input,
    })
  },

  deleteAgent(id: number): Promise<{ id: number }> {
    return apiRequest<{ id: number }>(`${BASE}/agents/${id}`, {
      method: "DELETE",
    })
  },

  listTeams(signal?: AbortSignal): Promise<InboxTeam[]> {
    return apiRequest<InboxTeam[]>(`${BASE}/teams`, { signal })
  },

  createTeam(input: CreateInboxTeamInput): Promise<InboxTeam> {
    return apiRequest<InboxTeam>(`${BASE}/teams`, {
      method: "POST",
      body: input,
    })
  },

  updateTeam(id: number, input: UpdateInboxTeamInput): Promise<InboxTeam> {
    return apiRequest<InboxTeam>(`${BASE}/teams/${id}`, {
      method: "PATCH",
      body: input,
    })
  },

  deleteTeam(id: number): Promise<{ id: number }> {
    return apiRequest<{ id: number }>(`${BASE}/teams/${id}`, {
      method: "DELETE",
    })
  },

  getReports(signal?: AbortSignal): Promise<InboxReports> {
    return apiRequest<InboxReports>(`${BASE}/reports`, { signal })
  },
}
