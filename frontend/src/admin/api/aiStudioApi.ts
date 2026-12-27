import { apiRequest } from "./client"
import type {
  AiAdDoctorResponse,
  AiCreateLibraryItemInput,
  AiContentItem,
  AiDismissIdeaResponse,
  AiGenerateInput,
  AiGenerateResponse,
  AiIdeaBatch,
  AiIdeasResponse,
  AiLibraryFilter,
  AiLibraryResponse,
  AiRestoreIdeasResponse,
  AiStudioProductsResponse,
  AiStudioSettings,
  AiUpdateSettingsInput,
} from "../types/aiStudio"

const BASE = "/shop/automation/ai-studio"

/** Shop-scoped AI Studio endpoints. Shop identity always comes from the session. */
export const aiStudioApi = {
  listProducts(signal?: AbortSignal): Promise<AiStudioProductsResponse> {
    return apiRequest<AiStudioProductsResponse>(`${BASE}/products`, { signal })
  },

  listIdeas(batch: AiIdeaBatch, signal?: AbortSignal): Promise<AiIdeasResponse> {
    return apiRequest<AiIdeasResponse>(`${BASE}/ideas?batch=${batch}`, { signal })
  },

  dismissIdea(ideaKey: string): Promise<AiDismissIdeaResponse> {
    return apiRequest<AiDismissIdeaResponse>(`${BASE}/ideas/dismiss`, {
      method: "POST",
      body: { ideaKey },
    })
  },

  restoreIdeas(): Promise<AiRestoreIdeasResponse> {
    return apiRequest<AiRestoreIdeasResponse>(`${BASE}/ideas/dismiss`, {
      method: "DELETE",
    })
  },

  generate(input: AiGenerateInput): Promise<AiGenerateResponse> {
    return apiRequest<AiGenerateResponse>(`${BASE}/generate`, {
      method: "POST",
      body: input,
    })
  },

  listLibrary(
    mode: AiLibraryFilter,
    signal?: AbortSignal
  ): Promise<AiLibraryResponse> {
    return apiRequest<AiLibraryResponse>(`${BASE}/library?mode=${mode}`, {
      signal,
    })
  },

  createLibraryItem(input: AiCreateLibraryItemInput): Promise<AiContentItem> {
    return apiRequest<AiContentItem>(`${BASE}/library`, {
      method: "POST",
      body: input,
    })
  },

  deleteLibraryItem(id: number): Promise<{ deleted: true }> {
    return apiRequest<{ deleted: true }>(`${BASE}/library/${id}`, {
      method: "DELETE",
    })
  },

  getSettings(signal?: AbortSignal): Promise<AiStudioSettings> {
    return apiRequest<AiStudioSettings>(`${BASE}/settings`, { signal })
  },

  updateSettings(input: AiUpdateSettingsInput): Promise<AiStudioSettings> {
    return apiRequest<AiStudioSettings>(`${BASE}/settings`, {
      method: "PUT",
      body: input,
    })
  },

  getAdDoctor(signal?: AbortSignal): Promise<AiAdDoctorResponse> {
    return apiRequest<AiAdDoctorResponse>(`${BASE}/ad-doctor`, { signal })
  },
}
