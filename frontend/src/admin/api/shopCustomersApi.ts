import { apiRequest } from "./client"
import { buildQueryString, withQuery } from "./queryParams"

/* ================================================================
   Shop customers are derived from orders on the backend, so every
   aggregate field comes from `adminCustomer.controller.ts`.
   ================================================================ */

export type ShopCustomer = {
  phone: string
  name: string
  address: string
  deliveryArea: string
  lastOrderAt: string
  totalOrders: number
  validOrders: number
  deliveredOrders: number
  cancelledOrders: number
  returnedOrders: number
  totalSpent: number
}

export type ShopCustomerSummary = {
  totalCustomers: number
  repeatCustomers: number
  totalValidRevenue: number
}

export type ShopCustomerListParams = {
  q?: string
  page?: number
  limit?: number
}

export type ShopCustomerListResponse = {
  items: ShopCustomer[]
  total: number
  page: number
  limit: number
  summary: ShopCustomerSummary
}

export type ShopCustomerOrderItem = {
  id: number
  quantity: number
  unitPrice: number
  lineTotal: number
  product: {
    id: number
    name: string
    slug: string
  }
}

export type ShopCustomerOrder = {
  id: number
  orderNumber: string
  customerName: string
  customerPhone: string
  customerAddress: string
  deliveryArea: string
  total: number
  status: string
  paymentStatus: string
  paymentMethod: string
  createdAt: string
  items: ShopCustomerOrderItem[]
}

export type ShopCustomerDetailsResponse = {
  customer: ShopCustomer
  orders: ShopCustomerOrder[]
}

export const shopCustomersApi = {
  list(
    params: ShopCustomerListParams = {},
    signal?: AbortSignal
  ): Promise<ShopCustomerListResponse> {
    const qs = buildQueryString({
      q: params.q?.trim(),
      page: params.page,
      limit: params.limit,
    })
    return apiRequest<ShopCustomerListResponse>(
      withQuery("/shop/customers", qs),
      { signal }
    )
  },

  details(
    phone: string,
    signal?: AbortSignal
  ): Promise<ShopCustomerDetailsResponse> {
    const qs = buildQueryString({ phone })
    return apiRequest<ShopCustomerDetailsResponse>(
      withQuery("/shop/customers/details", qs),
      { signal }
    )
  },
}

export const shopCustomerQueryKeys = {
  all: ["admin", "shop-customers"] as const,
  lists: () => [...shopCustomerQueryKeys.all, "list"] as const,
  list: (params: ShopCustomerListParams) =>
    [...shopCustomerQueryKeys.lists(), params] as const,
  details: (phone: string) =>
    [...shopCustomerQueryKeys.all, "details", phone] as const,
}
