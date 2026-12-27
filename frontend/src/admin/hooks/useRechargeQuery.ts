import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { rechargeApi } from "../api/rechargeApi"
import { useAuth } from "../auth/AuthProvider"
import type {
  ApproveRechargeInput,
  RejectRechargeInput,
  ShopRechargeListParams,
  SubmitRechargeInput,
  SuperRechargeListParams,
  UpdateRechargeAmountInput,
} from "../types/recharge"

export const rechargeQueryKeys = {
  all: ["admin", "recharges"] as const,
  balance: () => [...rechargeQueryKeys.all, "balance"] as const,
  shopLists: () => [...rechargeQueryKeys.all, "shop", "list"] as const,
  shopList: (params: ShopRechargeListParams = {}) =>
    [...rechargeQueryKeys.shopLists(), params] as const,
  superLists: () => [...rechargeQueryKeys.all, "super", "list"] as const,
  superList: (params: SuperRechargeListParams = {}) =>
    [...rechargeQueryKeys.superLists(), params] as const,
}

function useInvalidateRechargeData() {
  const queryClient = useQueryClient()

  return () => {
    void queryClient.invalidateQueries({ queryKey: rechargeQueryKeys.balance() })
    void queryClient.invalidateQueries({
      queryKey: rechargeQueryKeys.shopLists(),
    })
    void queryClient.invalidateQueries({
      queryKey: rechargeQueryKeys.superLists(),
    })
  }
}

export function useShopBalanceQuery(enabled = true) {
  const { state } = useAuth()
  const shopId = state.status === "authenticated" ? state.user.shopId : null

  return useQuery({
    queryKey: [...rechargeQueryKeys.balance(), shopId ?? "anon"],
    queryFn: ({ signal }) => rechargeApi.getBalance(signal),
    enabled: enabled && shopId !== null,
    staleTime: 15 * 1000,
  })
}

export function useShopRechargesQuery(
  params: ShopRechargeListParams,
  enabled = true
) {
  const { state } = useAuth()
  const shopId = state.status === "authenticated" ? state.user.shopId : null

  return useQuery({
    queryKey: [...rechargeQueryKeys.shopList(params), shopId ?? "anon"],
    queryFn: ({ signal }) => rechargeApi.list(params, signal),
    enabled: enabled && shopId !== null,
    placeholderData: keepPreviousData,
    staleTime: 10 * 1000,
  })
}

export function useSubmitRechargeMutation() {
  const invalidateRechargeData = useInvalidateRechargeData()

  return useMutation({
    mutationFn: (payload: SubmitRechargeInput) => rechargeApi.submit(payload),
    onSuccess: invalidateRechargeData,
  })
}

export function useSuperRechargesQuery(
  params: SuperRechargeListParams,
  enabled = true
) {
  return useQuery({
    queryKey: rechargeQueryKeys.superList(params),
    queryFn: ({ signal }) => rechargeApi.superList(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 10 * 1000,
  })
}

export function useUpdateRechargeAmountMutation() {
  const invalidateRechargeData = useInvalidateRechargeData()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number
      payload: UpdateRechargeAmountInput
    }) => rechargeApi.superUpdateAmount(id, payload),
    onSuccess: invalidateRechargeData,
  })
}

export function useApproveRechargeMutation() {
  const invalidateRechargeData = useInvalidateRechargeData()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number
      payload: ApproveRechargeInput
    }) => rechargeApi.superApprove(id, payload),
    onSuccess: invalidateRechargeData,
  })
}

export function useRejectRechargeMutation() {
  const invalidateRechargeData = useInvalidateRechargeData()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number
      payload: RejectRechargeInput
    }) => rechargeApi.superReject(id, payload),
    onSuccess: invalidateRechargeData,
  })
}
