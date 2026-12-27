import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { aiStudioApi } from "../api/aiStudioApi"
import type {
  AiCreateLibraryItemInput,
  AiGenerateInput,
  AiIdeaBatch,
  AiLibraryFilter,
  AiStudioSettings,
  AiUpdateSettingsInput,
} from "../types/aiStudio"

const all = ["admin", "automation", "ai-studio"] as const

export const AI_STUDIO_QUERY_KEYS = {
  all,
  products: () => [...all, "products"] as const,
  ideasRoot: () => [...all, "ideas"] as const,
  ideas: (batch: AiIdeaBatch) => [...all, "ideas", batch] as const,
  libraryRoot: () => [...all, "library"] as const,
  library: (mode: AiLibraryFilter) => [...all, "library", mode] as const,
  settings: () => [...all, "settings"] as const,
  adDoctor: () => [...all, "ad-doctor"] as const,
}

export function useAiStudioProductsQuery(enabled = true) {
  return useQuery({
    queryKey: AI_STUDIO_QUERY_KEYS.products(),
    queryFn: ({ signal }) => aiStudioApi.listProducts(signal),
    staleTime: 60 * 1000,
    enabled,
  })
}

export function useAiIdeasQuery(batch: AiIdeaBatch, enabled = true) {
  return useQuery({
    queryKey: AI_STUDIO_QUERY_KEYS.ideas(batch),
    queryFn: ({ signal }) => aiStudioApi.listIdeas(batch, signal),
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useAiLibraryQuery(mode: AiLibraryFilter, enabled = true) {
  return useQuery({
    queryKey: AI_STUDIO_QUERY_KEYS.library(mode),
    queryFn: ({ signal }) => aiStudioApi.listLibrary(mode, signal),
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useAiStudioSettingsQuery(enabled = true) {
  return useQuery({
    queryKey: AI_STUDIO_QUERY_KEYS.settings(),
    queryFn: ({ signal }) => aiStudioApi.getSettings(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

export function useAiAdDoctorQuery(enabled = true) {
  return useQuery({
    queryKey: AI_STUDIO_QUERY_KEYS.adDoctor(),
    queryFn: ({ signal }) => aiStudioApi.getAdDoctor(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

export function useDismissAiIdeaMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ideaKey: string) => aiStudioApi.dismissIdea(ideaKey),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: AI_STUDIO_QUERY_KEYS.ideasRoot() })
    },
  })
}

export function useRestoreAiIdeasMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => aiStudioApi.restoreIdeas(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: AI_STUDIO_QUERY_KEYS.ideasRoot() })
    },
  })
}

export function useGenerateAiContentMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AiGenerateInput) => aiStudioApi.generate(input),
    onSuccess: (res) => {
      qc.setQueryData<AiStudioSettings>(AI_STUDIO_QUERY_KEYS.settings(), (prev) =>
        prev ? { ...prev, usedToday: res.usedToday, dailyLimit: res.dailyLimit } : prev
      )
      void qc.invalidateQueries({ queryKey: AI_STUDIO_QUERY_KEYS.settings() })
    },
  })
}

export function useCreateAiLibraryItemMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AiCreateLibraryItemInput) =>
      aiStudioApi.createLibraryItem(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: AI_STUDIO_QUERY_KEYS.libraryRoot() })
    },
  })
}

export function useDeleteAiLibraryItemMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => aiStudioApi.deleteLibraryItem(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: AI_STUDIO_QUERY_KEYS.libraryRoot() })
    },
  })
}

export function useUpdateAiStudioSettingsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AiUpdateSettingsInput) =>
      aiStudioApi.updateSettings(input),
    onSuccess: (updated) => {
      qc.setQueryData<AiStudioSettings>(AI_STUDIO_QUERY_KEYS.settings(), updated)
    },
  })
}
