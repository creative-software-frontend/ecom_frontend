import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { automationOAuthApi } from "../api/automationOAuthApi"
import { INBOX_QUERY_KEYS } from "./useInboxQuery"
import { META_ADS_QUERY_KEYS } from "./useMetaAdsQuery"
import type { OAuthTarget } from "../types/automationOAuth"

const PROVIDERS_KEY = ["admin", "automation", "oauth", "providers"] as const
const sessionKey = (id: string) =>
  ["admin", "automation", "oauth", "session", id] as const

export function useOAuthProvidersQuery(enabled = true) {
  return useQuery({
    queryKey: PROVIDERS_KEY,
    queryFn: ({ signal }) => automationOAuthApi.getProviders(signal),
    enabled,
    staleTime: 30 * 1000,
  })
}

export function useOAuthSessionQuery(sessionId: string | null, enabled = true) {
  return useQuery({
    queryKey: sessionId ? sessionKey(sessionId) : ["admin", "automation", "oauth", "session"],
    queryFn: ({ signal }) => automationOAuthApi.getSession(sessionId ?? "", signal),
    enabled: enabled && Boolean(sessionId),
    retry: false,
  })
}

export function useStartOAuthMutation() {
  return useMutation({
    mutationFn: (target: OAuthTarget) => automationOAuthApi.start(target),
  })
}

export function useCompleteOAuthSessionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      sessionId,
      candidateId,
    }: {
      sessionId: string
      candidateId?: string
    }) => automationOAuthApi.completeSession(sessionId, candidateId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: META_ADS_QUERY_KEYS.summary(),
      })
      void queryClient.invalidateQueries({
        queryKey: META_ADS_QUERY_KEYS.settings(),
      })
      void queryClient.invalidateQueries({
        queryKey: META_ADS_QUERY_KEYS.limits(),
      })
      void queryClient.invalidateQueries({
        queryKey: INBOX_QUERY_KEYS.channels(),
      })
      void queryClient.invalidateQueries({
        queryKey: INBOX_QUERY_KEYS.teams(),
      })
      void queryClient.invalidateQueries({
        queryKey: INBOX_QUERY_KEYS.reports(),
      })
    },
  })
}
