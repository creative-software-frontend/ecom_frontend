import { apiRequest } from "./client"
import type { CourierAccount, CourierSlug } from "../types/courier"
import type { MarketingSettings } from "../types/settings"
import type { SmsGatewayAccount } from "../types/smsGateway"

const BASE = "/admin/super"

/** Platform-side API credential lock management. Never returns secrets. */
export const superAdminCourierApi = {
  listAccounts(shopId: number, signal?: AbortSignal): Promise<CourierAccount[]> {
    return apiRequest<CourierAccount[]>(
      `${BASE}/shops/${shopId}/courier-accounts`,
      { signal }
    )
  },

  setLock(
    shopId: number,
    slug: CourierSlug,
    isLocked: boolean
  ): Promise<CourierAccount> {
    return apiRequest<CourierAccount>(
      `${BASE}/shops/${shopId}/courier-accounts/${slug}/lock`,
      { method: "PATCH", body: { isLocked } }
    )
  },

  getSmsGateway(
    shopId: number,
    signal?: AbortSignal
  ): Promise<SmsGatewayAccount> {
    return apiRequest<SmsGatewayAccount>(
      `${BASE}/shops/${shopId}/sms-gateway`,
      { signal }
    )
  },

  setSmsGatewayLock(
    shopId: number,
    isLocked: boolean
  ): Promise<SmsGatewayAccount> {
    return apiRequest<SmsGatewayAccount>(
      `${BASE}/shops/${shopId}/sms-gateway/lock`,
      { method: "PATCH", body: { isLocked } }
    )
  },

  getMarketing(
    shopId: number,
    signal?: AbortSignal
  ): Promise<MarketingSettings> {
    return apiRequest<MarketingSettings>(`${BASE}/shops/${shopId}/marketing`, {
      signal,
    })
  },

  setMarketingLock(
    shopId: number,
    isLocked: boolean
  ): Promise<MarketingSettings> {
    return apiRequest<MarketingSettings>(
      `${BASE}/shops/${shopId}/marketing/lock`,
      { method: "PATCH", body: { isLocked } }
    )
  },
}
