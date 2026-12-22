import { apiRequest } from "./client"
import type {
  SmsAudienceDaysFilter,
  SmsAudienceSourceFilter,
  SmsAudienceSummary,
  SmsBroadcastInput,
  SmsBroadcastResult,
  SmsGatewayAccount,
  SmsGatewayTestResult,
  SmsProviderMode,
  TestSmsGatewayInput,
  UpdateSmsGatewayInput,
} from "../types/smsGateway"

const BASE = "/shop/settings/sms/gateway"
const LOGS_BASE = "/shop/settings/sms/logs"
const CAMPAIGN_BASE = "/shop/settings/sms/campaign"

export type SmsLogStatus = "sent" | "failed"

export type SmsLog = {
  id: number
  orderId: number | null
  event: string
  title: string
  mobile: string
  message: string
  status: SmsLogStatus
  errorMessage: string | null
  providerMode: SmsProviderMode
  smsParts: number
  cost: number
  createdAt: string
}

export type SmsLogsResult = {
  items: SmsLog[]
  total: number
  page: number
  limit: number
}

export type SmsLogsFilter = "all" | SmsLogStatus

export type SmsLogsQueryParams = {
  page?: number
  limit?: number
  status?: SmsLogsFilter
}

export type SmsAudienceQueryParams = {
  q?: string
  source: SmsAudienceSourceFilter
  days: SmsAudienceDaysFilter
}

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

  updateMode(smsMode: SmsProviderMode): Promise<SmsGatewayAccount> {
    return apiRequest<SmsGatewayAccount>(`${BASE}/mode`, {
      method: "PATCH",
      body: { smsMode },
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

  listLogs(
    params: SmsLogsQueryParams = {},
    signal?: AbortSignal
  ): Promise<SmsLogsResult> {
    const query = new URLSearchParams()
    query.set("page", String(params.page ?? 1))
    query.set("limit", String(params.limit ?? 20))
    query.set("status", params.status ?? "all")
    return apiRequest<SmsLogsResult>(`${LOGS_BASE}?${query.toString()}`, {
      signal,
    })
  },

  getAudience(
    params: SmsAudienceQueryParams,
    signal?: AbortSignal
  ): Promise<SmsAudienceSummary> {
    const query = new URLSearchParams()
    if (params.q?.trim()) query.set("q", params.q.trim())
    query.set("source", params.source)
    query.set("days", params.days)
    return apiRequest<SmsAudienceSummary>(`${CAMPAIGN_BASE}/audience?${query.toString()}`, {
      signal,
    })
  },

  broadcastCampaign(input: SmsBroadcastInput): Promise<SmsBroadcastResult> {
    return apiRequest<SmsBroadcastResult>(`${CAMPAIGN_BASE}/broadcast`, {
      method: "POST",
      body: input,
    })
  },
}
