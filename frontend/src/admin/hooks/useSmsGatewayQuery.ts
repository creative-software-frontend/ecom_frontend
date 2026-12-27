import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { smsGatewayApi } from "../api/smsGatewayApi"
import type { SmsAudienceQueryParams, SmsLogsQueryParams } from "../api/smsGatewayApi"
import type {
  SmsBroadcastInput,
  SmsGatewayAccount,
  SmsProviderMode,
  TestSmsGatewayInput,
  UpdateSmsGatewayInput,
} from "../types/smsGateway"
import { rechargeQueryKeys } from "./useRechargeQuery"

export const SMS_GATEWAY_QUERY_KEY = [
  "admin",
  "settings",
  "sms",
  "gateway",
] as const

export const SMS_LOGS_QUERY_KEY = [
  "admin",
  "settings",
  "sms",
  "logs",
] as const

export const SMS_AUDIENCE_QUERY_KEY = [
  "admin",
  "settings",
  "sms",
  "campaign",
  "audience",
] as const

export function useSmsGatewayQuery() {
  return useQuery({
    queryKey: SMS_GATEWAY_QUERY_KEY,
    queryFn: ({ signal }) => smsGatewayApi.get(signal),
    staleTime: 30 * 1000,
  })
}

export function useSmsLogsQuery(params: SmsLogsQueryParams) {
  return useQuery({
    queryKey: [...SMS_LOGS_QUERY_KEY, params],
    queryFn: ({ signal }) => smsGatewayApi.listLogs(params, signal),
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
  })
}

/** Shared cache replacement — only safe account fields ever reach the cache. */
function useAccountCacheMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<SmsGatewayAccount>
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (account) => {
      qc.setQueryData<SmsGatewayAccount>(SMS_GATEWAY_QUERY_KEY, account)
    },
  })
}

export function useUpdateSmsGatewayMutation() {
  return useAccountCacheMutation((input: UpdateSmsGatewayInput) =>
    smsGatewayApi.update(input)
  )
}

export function useToggleSmsGatewayMutation() {
  return useAccountCacheMutation((enabled: boolean) =>
    smsGatewayApi.toggle(enabled)
  )
}

export function useDisconnectSmsGatewayMutation() {
  return useAccountCacheMutation(() => smsGatewayApi.disconnect())
}

export function useUpdateSmsModeMutation() {
  return useAccountCacheMutation((smsMode: SmsProviderMode) =>
    smsGatewayApi.updateMode(smsMode)
  )
}

/** Test results carry the refreshed safe account, so no secrets enter the cache. */
export function useTestSmsGatewayMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: TestSmsGatewayInput) => smsGatewayApi.test(input),
    onSuccess: (result) => {
      qc.setQueryData<SmsGatewayAccount>(
        SMS_GATEWAY_QUERY_KEY,
        result.account
      )
      void qc.invalidateQueries({ queryKey: SMS_LOGS_QUERY_KEY })
    },
  })
}

export function useSmsAudienceQuery(params: SmsAudienceQueryParams) {
  return useQuery({
    queryKey: [...SMS_AUDIENCE_QUERY_KEY, params],
    queryFn: ({ signal }) => smsGatewayApi.getAudience(params, signal),
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
  })
}

export function useBroadcastSmsCampaignMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: SmsBroadcastInput) => smsGatewayApi.broadcastCampaign(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: SMS_LOGS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: SMS_GATEWAY_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: rechargeQueryKeys.balance() })
      void qc.invalidateQueries({ queryKey: rechargeQueryKeys.shopLists() })
    },
  })
}
