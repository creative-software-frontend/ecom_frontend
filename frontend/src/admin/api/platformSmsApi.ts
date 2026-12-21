import { apiRequest } from "./client"
import type {
  PlatformOtpSettingsInput,
  PlatformSmsConfig,
  PlatformSmsTestResult,
  TestSmsGatewayInput,
  UpdatePlatformSmsInput,
} from "../types/smsGateway"

const BASE = "/admin/super/sms-gateway"

/** Platform-wide SMS gateway. API keys are write-only, never echoed back. */
export const platformSmsApi = {
  get(signal?: AbortSignal): Promise<PlatformSmsConfig> {
    return apiRequest<PlatformSmsConfig>(BASE, { signal })
  },

  update(input: UpdatePlatformSmsInput): Promise<PlatformSmsConfig> {
    return apiRequest<PlatformSmsConfig>(BASE, { method: "PUT", body: input })
  },

  toggle(enabled: boolean): Promise<PlatformSmsConfig> {
    return apiRequest<PlatformSmsConfig>(`${BASE}/toggle`, {
      method: "PATCH",
      body: { enabled },
    })
  },

  updateOtpSettings(
    input: PlatformOtpSettingsInput
  ): Promise<PlatformSmsConfig> {
    return apiRequest<PlatformSmsConfig>(`${BASE}/otp-settings`, {
      method: "PATCH",
      body: input,
    })
  },

  test(input: TestSmsGatewayInput): Promise<PlatformSmsTestResult> {
    return apiRequest<PlatformSmsTestResult>(`${BASE}/test`, {
      method: "POST",
      body: input,
    })
  },

  disconnect(): Promise<PlatformSmsConfig> {
    return apiRequest<PlatformSmsConfig>(BASE, { method: "DELETE" })
  },
}
