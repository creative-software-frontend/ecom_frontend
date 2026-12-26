import { apiRequest } from "./client"
import type {
  MetaAdsAccountLimits,
  MetaAdsSettings,
  MetaAdsSummary,
  MetaAdCampaign,
  MetaAdCreative,
  MetaAdExpense,
  MetaCampaignsResponse,
  MetaConnectInput,
  MetaCreateCampaignInput,
  MetaCreateCreativeInput,
  MetaCreateExpenseInput,
  MetaCreativesResponse,
  MetaExpenseFilter,
  MetaExpensesResponse,
  MetaFormatFilter,
  MetaSyncAllResponse,
  MetaSyncExpenseResponse,
  MetaSyncResponse,
  MetaUpdateLimitsInput,
  MetaUpdateSettingsInput,
  MetaVerdictFilter,
  MetaCampaignStatus,
} from "../types/metaAds"

const BASE = "/shop/automation/meta-ads"

/** Shop-scoped Meta Ads preview ledger endpoints. Never sends shopId. */
export const metaAdsApi = {
  getSummary(signal?: AbortSignal): Promise<MetaAdsSummary> {
    return apiRequest<MetaAdsSummary>(`${BASE}/summary`, { signal })
  },

  getSettings(signal?: AbortSignal): Promise<MetaAdsSettings> {
    return apiRequest<MetaAdsSettings>(`${BASE}/settings`, { signal })
  },

  updateSettings(input: MetaUpdateSettingsInput): Promise<MetaAdsSettings> {
    return apiRequest<MetaAdsSettings>(`${BASE}/settings`, {
      method: "PUT",
      body: input,
    })
  },

  connect(input: MetaConnectInput): Promise<MetaAdsSettings> {
    return apiRequest<MetaAdsSettings>(`${BASE}/connect`, {
      method: "POST",
      body: input,
    })
  },

  disconnect(): Promise<MetaAdsSettings> {
    return apiRequest<MetaAdsSettings>(`${BASE}/disconnect`, {
      method: "POST",
    })
  },

  sync(): Promise<MetaSyncResponse> {
    return apiRequest<MetaSyncResponse>(`${BASE}/sync`, { method: "POST" })
  },

  getLimits(signal?: AbortSignal): Promise<MetaAdsAccountLimits> {
    return apiRequest<MetaAdsAccountLimits>(`${BASE}/limits`, { signal })
  },

  updateLimits(input: MetaUpdateLimitsInput): Promise<MetaAdsAccountLimits> {
    return apiRequest<MetaAdsAccountLimits>(`${BASE}/limits`, {
      method: "PUT",
      body: input,
    })
  },

  listCampaigns(
    params: { q?: string; verdict: MetaVerdictFilter },
    signal?: AbortSignal,
  ): Promise<MetaCampaignsResponse> {
    const query = new URLSearchParams()
    if (params.q && params.q.trim()) query.set("q", params.q.trim())
    query.set("verdict", params.verdict)
    return apiRequest<MetaCampaignsResponse>(
      `${BASE}/campaigns?${query.toString()}`,
      { signal },
    )
  },

  createCampaign(input: MetaCreateCampaignInput): Promise<MetaAdCampaign> {
    return apiRequest<MetaAdCampaign>(`${BASE}/campaigns`, {
      method: "POST",
      body: input,
    })
  },

  updateCampaign(
    id: number,
    input: Partial<MetaCreateCampaignInput>,
  ): Promise<MetaAdCampaign> {
    return apiRequest<MetaAdCampaign>(`${BASE}/campaigns/${id}`, {
      method: "PUT",
      body: input,
    })
  },

  updateCampaignStatus(
    id: number,
    status: MetaCampaignStatus,
  ): Promise<MetaAdCampaign> {
    return apiRequest<MetaAdCampaign>(`${BASE}/campaigns/${id}/status`, {
      method: "PATCH",
      body: { status },
    })
  },

  deleteCampaign(id: number): Promise<{ id: number }> {
    return apiRequest<{ id: number }>(`${BASE}/campaigns/${id}`, {
      method: "DELETE",
    })
  },

  listCreatives(
    format: MetaFormatFilter,
    signal?: AbortSignal,
  ): Promise<MetaCreativesResponse> {
    const query = new URLSearchParams({ format })
    return apiRequest<MetaCreativesResponse>(
      `${BASE}/creatives?${query.toString()}`,
      { signal },
    )
  },

  createCreative(input: MetaCreateCreativeInput): Promise<MetaAdCreative> {
    return apiRequest<MetaAdCreative>(`${BASE}/creatives`, {
      method: "POST",
      body: input,
    })
  },

  updateCreative(
    id: number,
    input: Partial<MetaCreateCreativeInput>,
  ): Promise<MetaAdCreative> {
    return apiRequest<MetaAdCreative>(`${BASE}/creatives/${id}`, {
      method: "PUT",
      body: input,
    })
  },

  deleteCreative(id: number): Promise<{ id: number }> {
    return apiRequest<{ id: number }>(`${BASE}/creatives/${id}`, {
      method: "DELETE",
    })
  },

  listExpenses(
    status: MetaExpenseFilter,
    signal?: AbortSignal,
  ): Promise<MetaExpensesResponse> {
    const query = new URLSearchParams({ status })
    return apiRequest<MetaExpensesResponse>(
      `${BASE}/expenses?${query.toString()}`,
      { signal },
    )
  },

  createExpense(input: MetaCreateExpenseInput): Promise<MetaAdExpense> {
    return apiRequest<MetaAdExpense>(`${BASE}/expenses`, {
      method: "POST",
      body: input,
    })
  },

  syncExpense(id: number): Promise<MetaSyncExpenseResponse> {
    return apiRequest<MetaSyncExpenseResponse>(`${BASE}/expenses/${id}/sync`, {
      method: "POST",
    })
  },

  syncAllPendingExpenses(): Promise<MetaSyncAllResponse> {
    return apiRequest<MetaSyncAllResponse>(`${BASE}/expenses/sync-pending`, {
      method: "POST",
    })
  },

  deleteExpense(id: number): Promise<{ id: number }> {
    return apiRequest<{ id: number }>(`${BASE}/expenses/${id}`, {
      method: "DELETE",
    })
  },
}
