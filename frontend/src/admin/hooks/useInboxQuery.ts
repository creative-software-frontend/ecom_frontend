import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { inboxApi } from "../api/inboxApi"
import type {
  CreateInboxAgentInput,
  CreateInboxChannelInput,
  CreateInboxConversationInput,
  CreateInboxMessageInput,
  CreateInboxTeamInput,
  InboxConversationsFilter,
  UpdateInboxAgentInput,
  UpdateInboxChannelInput,
  UpdateInboxConversationInput,
  UpdateInboxTeamInput,
} from "../types/inbox"

const all = ["admin", "automation", "inbox"] as const

export const INBOX_QUERY_KEYS = {
  all,
  channels: () => [...all, "channels"] as const,
  conversationsRoot: () => [...all, "conversations"] as const,
  conversations: (filter: InboxConversationsFilter) =>
    [...all, "conversations", filter] as const,
  conversation: (id: number) => [...all, "conversation", id] as const,
  agents: () => [...all, "agents"] as const,
  teams: () => [...all, "teams"] as const,
  reports: () => [...all, "reports"] as const,
}

export function useInboxChannelsQuery(enabled = true) {
  return useQuery({
    queryKey: INBOX_QUERY_KEYS.channels(),
    queryFn: ({ signal }) => inboxApi.listChannels(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

export function useInboxConversationsQuery(
  filter: InboxConversationsFilter,
  enabled = true
) {
  return useQuery({
    queryKey: INBOX_QUERY_KEYS.conversations(filter),
    queryFn: ({ signal }) => inboxApi.listConversations(filter, signal),
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useInboxConversationDetailQuery(
  id: number | null,
  enabled = true
) {
  return useQuery({
    queryKey: INBOX_QUERY_KEYS.conversation(id ?? 0),
    queryFn: ({ signal }) => {
      if (id === null) throw new Error("Conversation ID is required.")
      return inboxApi.getConversation(id, signal)
    },
    staleTime: 30 * 1000,
    enabled: enabled && id !== null,
  })
}

export function useInboxAgentsQuery(enabled = true) {
  return useQuery({
    queryKey: INBOX_QUERY_KEYS.agents(),
    queryFn: ({ signal }) => inboxApi.listAgents(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

export function useInboxTeamsQuery(enabled = true) {
  return useQuery({
    queryKey: INBOX_QUERY_KEYS.teams(),
    queryFn: ({ signal }) => inboxApi.listTeams(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

export function useInboxReportsQuery(enabled = true) {
  return useQuery({
    queryKey: INBOX_QUERY_KEYS.reports(),
    queryFn: ({ signal }) => inboxApi.getReports(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

function useInvalidateInboxChannelQueries() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.channels() })
    void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.conversationsRoot() })
    void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.teams() })
    void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.reports() })
  }
}

export function useCreateInboxChannelMutation() {
  const invalidate = useInvalidateInboxChannelQueries()
  return useMutation({
    mutationFn: (input: CreateInboxChannelInput) => inboxApi.createChannel(input),
    onSuccess: invalidate,
  })
}

export function useUpdateInboxChannelMutation() {
  const invalidate = useInvalidateInboxChannelQueries()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number
      input: UpdateInboxChannelInput
    }) => inboxApi.updateChannel(id, input),
    onSuccess: invalidate,
  })
}

export function useDeleteInboxChannelMutation() {
  const invalidate = useInvalidateInboxChannelQueries()
  return useMutation({
    mutationFn: (id: number) => inboxApi.deleteChannel(id),
    onSuccess: invalidate,
  })
}

export function useCreateInboxConversationMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateInboxConversationInput) =>
      inboxApi.createConversation(input),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: INBOX_QUERY_KEYS.conversationsRoot(),
      })
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.reports() })
    },
  })
}

export function useUpdateInboxConversationMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number
      input: UpdateInboxConversationInput
    }) => inboxApi.updateConversation(id, input),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: INBOX_QUERY_KEYS.conversationsRoot(),
      })
      void qc.invalidateQueries({
        queryKey: INBOX_QUERY_KEYS.conversation(variables.id),
      })
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.reports() })
    },
  })
}

export function useCreateInboxMessageMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      conversationId,
      input,
    }: {
      conversationId: number
      input: CreateInboxMessageInput
    }) => inboxApi.createMessage(conversationId, input),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: INBOX_QUERY_KEYS.conversation(variables.conversationId),
      })
      void qc.invalidateQueries({
        queryKey: INBOX_QUERY_KEYS.conversationsRoot(),
      })
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.reports() })
    },
  })
}

export function useCreateInboxAgentMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateInboxAgentInput) => inboxApi.createAgent(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.agents() })
    },
  })
}

export function useUpdateInboxAgentMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number
      input: UpdateInboxAgentInput
    }) => inboxApi.updateAgent(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.agents() })
    },
  })
}

export function useDeleteInboxAgentMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => inboxApi.deleteAgent(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.agents() })
    },
  })
}

export function useCreateInboxTeamMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateInboxTeamInput) => inboxApi.createTeam(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.teams() })
    },
  })
}

export function useUpdateInboxTeamMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number
      input: UpdateInboxTeamInput
    }) => inboxApi.updateTeam(id, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.teams() })
    },
  })
}

export function useDeleteInboxTeamMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => inboxApi.deleteTeam(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: INBOX_QUERY_KEYS.teams() })
    },
  })
}
