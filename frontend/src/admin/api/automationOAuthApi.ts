import { apiRequest } from "./client"
import type {
  OAuthCompleteResult,
  OAuthProvidersStatus,
  OAuthSessionData,
  OAuthTarget,
} from "../types/automationOAuth"

const BASE = "/shop/automation/oauth"

export const automationOAuthApi = {
  getProviders(signal?: AbortSignal): Promise<OAuthProvidersStatus> {
    return apiRequest<OAuthProvidersStatus>(`${BASE}/providers`, { signal })
  },

  start(target: OAuthTarget): Promise<{ authorizeUrl: string }> {
    return apiRequest<{ authorizeUrl: string }>(`${BASE}/start`, {
      method: "POST",
      body: { target },
    })
  },

  getSession(id: string, signal?: AbortSignal): Promise<OAuthSessionData> {
    return apiRequest<OAuthSessionData>(`${BASE}/sessions/${id}`, { signal })
  },

  completeSession(
    id: string,
    candidateId?: string,
  ): Promise<OAuthCompleteResult> {
    return apiRequest<OAuthCompleteResult>(`${BASE}/sessions/${id}/complete`, {
      method: "POST",
      body: candidateId ? { candidateId } : {},
    })
  },
}
