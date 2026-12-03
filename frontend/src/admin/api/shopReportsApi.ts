import { apiRequest } from "./client"
import { buildQueryString, withQuery } from "./queryParams"

export type ReportPeriod = "today" | "7d" | "30d" | "month"

export type ReportStatusCounts = {
  pending: number
  confirmed: number
  shipped: number
  delivered: number
  returned: number
  cancelled: number
}

export type ReportPaymentBreakdown = {
  codOrders: number
  digitalOrders: number
  paidRevenue: number
  unpaidRevenue: number
}

export type ReportSummary = {
  period: ReportPeriod
  startDate: string
  endDate: string
  totalOrders: number
  validOrders: number
  validRevenue: number
  avgOrderValue: number
  deliveredOrders: number
  deliveredRevenue: number
  statusCounts: ReportStatusCounts
  paymentBreakdown: ReportPaymentBreakdown
}

export type SalesTrendItem = {
  date: string
  label: string
  totalOrders: number
  validOrders: number
  revenue: number
}

export type SalesTrendResponse = {
  period: ReportPeriod
  items: SalesTrendItem[]
}

export type TopProduct = {
  productId: number
  name: string
  slug: string
  stockQuantity: number
  quantitySold: number
  revenue: number
}

export type TopProductsParams = {
  period: ReportPeriod
  limit?: number
}

export type TopProductsResponse = {
  period: ReportPeriod
  items: TopProduct[]
}

export const shopReportsApi = {
  summary(period: ReportPeriod, signal?: AbortSignal): Promise<ReportSummary> {
    const qs = buildQueryString({ period })
    return apiRequest<ReportSummary>(
      withQuery("/shop/reports/summary", qs),
      { signal }
    )
  },

  salesTrend(
    period: ReportPeriod,
    signal?: AbortSignal
  ): Promise<SalesTrendResponse> {
    const qs = buildQueryString({ period })
    return apiRequest<SalesTrendResponse>(
      withQuery("/shop/reports/sales-trend", qs),
      { signal }
    )
  },

  topProducts(
    params: TopProductsParams,
    signal?: AbortSignal
  ): Promise<TopProductsResponse> {
    const qs = buildQueryString({
      period: params.period,
      limit: params.limit,
    })
    return apiRequest<TopProductsResponse>(
      withQuery("/shop/reports/top-products", qs),
      { signal }
    )
  },
}

export const shopReportQueryKeys = {
  all: ["admin", "shop-reports"] as const,
  summary: (period: ReportPeriod) =>
    [...shopReportQueryKeys.all, "summary", period] as const,
  salesTrend: (period: ReportPeriod) =>
    [...shopReportQueryKeys.all, "sales-trend", period] as const,
  topProducts: (params: TopProductsParams) =>
    [...shopReportQueryKeys.all, "top-products", params] as const,
}
