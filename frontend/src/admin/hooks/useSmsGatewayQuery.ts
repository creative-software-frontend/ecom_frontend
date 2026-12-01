import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { smsGatewayApi } from "../api/smsGatewayApi"
import type {
  SmsGatewayAccount,
  TestSmsGatewayInput,
  UpdateSmsGatewayInput,
} from "../types/smsGateway"

export const SMS_GATEWAY_QUERY_KEY = [
  "admin",
  "settings",
  "sms",
  "gateway",
] as const

export function useSmsGatewayQuery() {
  return useQuery({
    queryKey: SMS_GATEWAY_QUERY_KEY,
    queryFn: ({ signal }) => smsGatewayApi.get(signal),
    staleTime: 30 * 1000,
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
    },
  })
}
