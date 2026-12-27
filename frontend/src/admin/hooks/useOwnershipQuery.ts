import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  shopOwnershipApi,
  superOwnershipApi,
  type SuperOwnershipListParams,
} from "../api/ownershipApi"
import type { SubmitOwnershipInput } from "../types/ownership"
import {
  ADMIN_SHOPS_LIST_QUERY_KEY,
  ADMIN_SHOPS_QUERY_KEY,
} from "./useAdminUsers"

export const ownershipQueryKeys = {
  shop: () => ["admin", "shop", "ownership"] as const,
  superAll: () => ["admin", "super", "ownership"] as const,
  superList: (params: SuperOwnershipListParams) =>
    ["admin", "super", "ownership", "list", params] as const,
  superDetail: (shopId: number) =>
    ["admin", "super", "ownership", "detail", shopId] as const,
}

export function useShopOwnershipQuery() {
  return useQuery({
    queryKey: ownershipQueryKeys.shop(),
    queryFn: ({ signal }) => shopOwnershipApi.get(signal),
    staleTime: 30_000,
  })
}

export function useUploadOwnershipDocumentMutation() {
  return useMutation({
    mutationFn: (file: File) => shopOwnershipApi.uploadDocument(file),
  })
}

export function useExtractOwnershipNidMutation() {
  return useMutation({
    mutationFn: (input: { nidFrontKey?: string | null; nidBackKey?: string | null }) =>
      shopOwnershipApi.extractNid(input),
  })
}

export function useSubmitOwnershipMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: SubmitOwnershipInput) => shopOwnershipApi.submit(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ownershipQueryKeys.shop() })
    },
  })
}

export function useSuperOwnershipListQuery(params: SuperOwnershipListParams = {}) {
  return useQuery({
    queryKey: ownershipQueryKeys.superList(params),
    queryFn: ({ signal }) => superOwnershipApi.list(params, signal),
    staleTime: 30_000,
  })
}

export function useSuperOwnershipDetailQuery(shopId: number | null) {
  return useQuery({
    queryKey: ownershipQueryKeys.superDetail(shopId ?? 0),
    queryFn: ({ signal }) => {
      if (shopId === null) {
        throw new Error("shopId is required")
      }
      return superOwnershipApi.getByShopId(shopId, signal)
    },
    enabled: shopId !== null,
    staleTime: 30_000,
  })
}

function invalidateSuperOwnership(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ownershipQueryKeys.superAll() })
  void qc.invalidateQueries({ queryKey: ADMIN_SHOPS_LIST_QUERY_KEY })
  void qc.invalidateQueries({ queryKey: ADMIN_SHOPS_QUERY_KEY })
}

export function useApproveOwnershipMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      shopId,
      adminNote,
    }: {
      shopId: number
      adminNote?: string | null
    }) => superOwnershipApi.approve(shopId, adminNote),
    onSuccess: () => {
      invalidateSuperOwnership(qc)
    },
  })
}

export function useRejectOwnershipMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ shopId, adminNote }: { shopId: number; adminNote: string }) =>
      superOwnershipApi.reject(shopId, adminNote),
    onSuccess: () => {
      invalidateSuperOwnership(qc)
    },
  })
}
