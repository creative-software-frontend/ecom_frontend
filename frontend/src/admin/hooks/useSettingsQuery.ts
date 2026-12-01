import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { settingsApi } from "../api/settingsApi"
import type { MarketingFormValues } from "../schemas/marketingSchema"
import type {
  OrderSettings,
  StorefrontSettings,
  StoreSettings,
} from "../types/settings"

export const SETTINGS_QUERY_KEY = ["admin", "settings"] as const
export const STORE_SETTINGS_QUERY_KEY = [...SETTINGS_QUERY_KEY, "store"] as const
export const STOREFRONT_SETTINGS_QUERY_KEY = [
  ...SETTINGS_QUERY_KEY,
  "storefront",
] as const
export const ORDER_SETTINGS_QUERY_KEY = [...SETTINGS_QUERY_KEY, "orders"] as const
export const MARKETING_SETTINGS_QUERY_KEY = [
  ...SETTINGS_QUERY_KEY,
  "marketing",
] as const

export function useStoreSettingsQuery() {
  return useQuery({
    queryKey: STORE_SETTINGS_QUERY_KEY,
    queryFn: ({ signal }) => settingsApi.get(signal),
    staleTime: 60 * 1000,
  })
}

export function useUpdateStoreSettingsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: StoreSettings) => settingsApi.updateStore(input),
    onSuccess: (updated) => {
      qc.setQueryData(STORE_SETTINGS_QUERY_KEY, updated)
    },
  })
}

export function useStorefrontSettingsQuery() {
  return useQuery({
    queryKey: STOREFRONT_SETTINGS_QUERY_KEY,
    queryFn: ({ signal }) => settingsApi.getStorefront(signal),
    staleTime: 60 * 1000,
  })
}

export function useUpdateStorefrontSettingsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: StorefrontSettings) =>
      settingsApi.updateStorefront(input),
    onSuccess: (updated) => {
      qc.setQueryData(STOREFRONT_SETTINGS_QUERY_KEY, updated)
    },
  })
}

export function useOrderSettingsQuery() {
  return useQuery({
    queryKey: ORDER_SETTINGS_QUERY_KEY,
    queryFn: ({ signal }) => settingsApi.getOrders(signal),
    staleTime: 60 * 1000,
  })
}

export function useUpdateOrderSettingsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: OrderSettings) => settingsApi.updateOrders(input),
    onSuccess: (updated) => {
      qc.setQueryData(ORDER_SETTINGS_QUERY_KEY, updated)
    },
  })
}

export function useMarketingSettingsQuery() {
  return useQuery({
    queryKey: MARKETING_SETTINGS_QUERY_KEY,
    queryFn: ({ signal }) => settingsApi.getMarketing(signal),
    staleTime: 60 * 1000,
  })
}

export function useUpdateMarketingSettingsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: MarketingFormValues) => settingsApi.updateMarketing(input),
    onSuccess: (updated) => {
      qc.setQueryData(MARKETING_SETTINGS_QUERY_KEY, updated)
    },
  })
}
