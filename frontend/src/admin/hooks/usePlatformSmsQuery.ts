import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { platformSmsApi } from "../api/platformSmsApi"
import type {
  PlatformOtpSettingsInput,
  PlatformSmsConfig,
  TestSmsGatewayInput,
  UpdatePlatformSmsInput,
} from "../types/smsGateway"

export const PLATFORM_SMS_QUERY_KEY = [
  "admin",
  "super",
  "sms-gateway",
] as const

export function usePlatformSmsQuery() {
  return useQuery({
    queryKey: PLATFORM_SMS_QUERY_KEY,
    queryFn: ({ signal }) => platformSmsApi.get(signal),
    staleTime: 30 * 1000,
  })
}

/** Shared cache replacement — safe fields only, same rule as shop gateways. */
function useConfigMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<PlatformSmsConfig>
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (config) => {
      qc.setQueryData<PlatformSmsConfig>(PLATFORM_SMS_QUERY_KEY, config)
    },
  })
}

export function useUpdatePlatformSmsMutation() {
  return useConfigMutation((input: UpdatePlatformSmsInput) =>
    platformSmsApi.update(input)
  )
}

export function useTogglePlatformSmsMutation() {
  return useConfigMutation((enabled: boolean) => platformSmsApi.toggle(enabled))
}

export function usePlatformOtpSettingsMutation() {
  return useConfigMutation((input: PlatformOtpSettingsInput) =>
    platformSmsApi.updateOtpSettings(input)
  )
}

export function useDisconnectPlatformSmsMutation() {
  return useConfigMutation(() => platformSmsApi.disconnect())
}

/** Test results carry the refreshed safe config, so secrets never enter cache. */
export function useTestPlatformSmsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: TestSmsGatewayInput) => platformSmsApi.test(input),
    onSuccess: (result) => {
      qc.setQueryData<PlatformSmsConfig>(PLATFORM_SMS_QUERY_KEY, result.account)
    },
  })
}
