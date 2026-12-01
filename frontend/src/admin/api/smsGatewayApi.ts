import { apiRequest } from "./client"
import type {
  SmsGatewayAccount,
  SmsGatewayTestResult,
  TestSmsGatewayInput,
  UpdateSmsGatewayInput,
} from "../types/smsGateway"

const BASE = "/shop/settings/sms/gateway"

/** Shop-scoped custom SMS gateway. The API key is write-only. */
export const smsGatewayApi = {
  get(signal?: AbortSignal): Promise<SmsGatewayAccount> {
    return apiRequest<SmsGatewayAccount>(BASE, { signal })
  },

  update(input: UpdateSmsGatewayInput): Promise<SmsGatewayAccount> {
    return apiRequest<SmsGatewayAccount>(BASE, { method: "PUT", body: input })
  },

  toggle(enabled: boolean): Promise<SmsGatewayAccount> {
    return apiRequest<SmsGatewayAccount>(`${BASE}/toggle`, {
      method: "PATCH",
      body: { enabled },
    })
  },

  test(input: TestSmsGatewayInput): Promise<SmsGatewayTestResult> {
    return apiRequest<SmsGatewayTestResult>(`${BASE}/test`, {
      method: "POST",
      body: input,
    })
  },

  disconnect(): Promise<SmsGatewayAccount> {
    return apiRequest<SmsGatewayAccount>(`${BASE}/credentials`, {
      method: "DELETE",
    })
  },
}
