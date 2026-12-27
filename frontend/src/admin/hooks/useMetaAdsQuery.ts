import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { metaAdsApi } from "../api/metaAdsApi"
import type {
  MetaAdsAccountLimits,
  MetaAdsSettings,
  MetaCampaignStatus,
  MetaConnectInput,
  MetaCreateCampaignInput,
  MetaCreateCreativeInput,
  MetaCreateExpenseInput,
  MetaExpenseFilter,
  MetaFormatFilter,
  MetaUpdateLimitsInput,
  MetaUpdateSettingsInput,
  MetaVerdictFilter,
} from "../types/metaAds"

const all = ["admin", "automation", "meta-ads"] as const

export const META_ADS_QUERY_KEYS = {
  all,
  summary: () => [...all, "summary"] as const,
  settings: () => [...all, "settings"] as const,
  limits: () => [...all, "limits"] as const,
  campaignsRoot: () => [...all, "campaigns"] as const,
  campaigns: (q: string, verdict: MetaVerdictFilter) =>
    [...all, "campaigns", { q, verdict }] as const,
  creativesRoot: () => [...all, "creatives"] as const,
  creatives: (format: MetaFormatFilter) => [...all, "creatives", format] as const,
  expensesRoot: () => [...all, "expenses"] as const,
  expenses: (status: MetaExpenseFilter) => [...all, "expenses", status] as const,
}

export function useMetaAdsSummaryQuery(enabled = true) {
  return useQuery({
    queryKey: META_ADS_QUERY_KEYS.summary(),
    queryFn: ({ signal }) => metaAdsApi.getSummary(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

export function useMetaAdsSettingsQuery(enabled = true) {
  return useQuery({
    queryKey: META_ADS_QUERY_KEYS.settings(),
    queryFn: ({ signal }) => metaAdsApi.getSettings(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

export function useMetaAdsLimitsQuery(enabled = true) {
  return useQuery({
    queryKey: META_ADS_QUERY_KEYS.limits(),
    queryFn: ({ signal }) => metaAdsApi.getLimits(signal),
    staleTime: 30 * 1000,
    enabled,
  })
}

export function useMetaCampaignsQuery(
  q: string,
  verdict: MetaVerdictFilter,
  enabled = true,
) {
  return useQuery({
    queryKey: META_ADS_QUERY_KEYS.campaigns(q, verdict),
    queryFn: ({ signal }) => metaAdsApi.listCampaigns({ q, verdict }, signal),
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useMetaCreativesQuery(
  format: MetaFormatFilter,
  enabled = true,
) {
  return useQuery({
    queryKey: META_ADS_QUERY_KEYS.creatives(format),
    queryFn: ({ signal }) => metaAdsApi.listCreatives(format, signal),
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useMetaExpensesQuery(
  status: MetaExpenseFilter,
  enabled = true,
) {
  return useQuery({
    queryKey: META_ADS_QUERY_KEYS.expenses(status),
    queryFn: ({ signal }) => metaAdsApi.listExpenses(status, signal),
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useConnectMetaAdsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: MetaConnectInput) => metaAdsApi.connect(input),
    onSuccess: (updated) => {
      qc.setQueryData<MetaAdsSettings>(META_ADS_QUERY_KEYS.settings(), updated)
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.summary() })
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.limits() })
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.expensesRoot() })
    },
  })
}

export function useDisconnectMetaAdsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => metaAdsApi.disconnect(),
    onSuccess: (updated) => {
      qc.setQueryData<MetaAdsSettings>(META_ADS_QUERY_KEYS.settings(), updated)
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.summary() })
    },
  })
}

export function useSyncMetaAdsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => metaAdsApi.sync(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.summary() })
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.settings() })
    },
  })
}

export function useUpdateMetaAdsSettingsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: MetaUpdateSettingsInput) =>
      metaAdsApi.updateSettings(input),
    onSuccess: (updated) => {
      qc.setQueryData<MetaAdsSettings>(META_ADS_QUERY_KEYS.settings(), updated)
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.summary() })
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.limits() })
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.expensesRoot() })
    },
  })
}

export function useUpdateMetaAdsLimitsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: MetaUpdateLimitsInput) => metaAdsApi.updateLimits(input),
    onSuccess: (updated) => {
      qc.setQueryData<MetaAdsAccountLimits>(
        META_ADS_QUERY_KEYS.limits(),
        updated,
      )
      void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.summary() })
    },
  })
}

function useInvalidateCampaignData() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.campaignsRoot() })
    void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.summary() })
    void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.limits() })
  }
}

export function useCreateMetaCampaignMutation() {
  const invalidate = useInvalidateCampaignData()
  return useMutation({
    mutationFn: (input: MetaCreateCampaignInput) =>
      metaAdsApi.createCampaign(input),
    onSuccess: invalidate,
  })
}

export function useUpdateMetaCampaignMutation() {
  const invalidate = useInvalidateCampaignData()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number
      input: Partial<MetaCreateCampaignInput>
    }) => metaAdsApi.updateCampaign(id, input),
    onSuccess: invalidate,
  })
}

export function useUpdateMetaCampaignStatusMutation() {
  const invalidate = useInvalidateCampaignData()
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: MetaCampaignStatus }) =>
      metaAdsApi.updateCampaignStatus(id, status),
    onSuccess: invalidate,
  })
}

export function useDeleteMetaCampaignMutation() {
  const invalidate = useInvalidateCampaignData()
  return useMutation({
    mutationFn: (id: number) => metaAdsApi.deleteCampaign(id),
    onSuccess: invalidate,
  })
}

function useInvalidateCreativeData() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.creativesRoot() })
    void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.summary() })
  }
}

export function useCreateMetaCreativeMutation() {
  const invalidate = useInvalidateCreativeData()
  return useMutation({
    mutationFn: (input: MetaCreateCreativeInput) =>
      metaAdsApi.createCreative(input),
    onSuccess: invalidate,
  })
}

export function useUpdateMetaCreativeMutation() {
  const invalidate = useInvalidateCreativeData()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number
      input: Partial<MetaCreateCreativeInput>
    }) => metaAdsApi.updateCreative(id, input),
    onSuccess: invalidate,
  })
}

export function useDeleteMetaCreativeMutation() {
  const invalidate = useInvalidateCreativeData()
  return useMutation({
    mutationFn: (id: number) => metaAdsApi.deleteCreative(id),
    onSuccess: invalidate,
  })
}

function useInvalidateExpenseData() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.expensesRoot() })
    void qc.invalidateQueries({ queryKey: META_ADS_QUERY_KEYS.summary() })
  }
}

export function useCreateMetaExpenseMutation() {
  const invalidate = useInvalidateExpenseData()
  return useMutation({
    mutationFn: (input: MetaCreateExpenseInput) =>
      metaAdsApi.createExpense(input),
    onSuccess: invalidate,
  })
}

export function useDeleteMetaExpenseMutation() {
  const invalidate = useInvalidateExpenseData()
  return useMutation({
    mutationFn: (id: number) => metaAdsApi.deleteExpense(id),
    onSuccess: invalidate,
  })
}

export function useSyncMetaExpenseMutation() {
  const invalidate = useInvalidateExpenseData()
  return useMutation({
    mutationFn: (id: number) => metaAdsApi.syncExpense(id),
    onSuccess: invalidate,
  })
}

export function useSyncAllMetaExpensesMutation() {
  const invalidate = useInvalidateExpenseData()
  return useMutation({
    mutationFn: () => metaAdsApi.syncAllPendingExpenses(),
    onSuccess: invalidate,
  })
}
