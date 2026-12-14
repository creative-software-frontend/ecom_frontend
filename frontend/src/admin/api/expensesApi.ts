import { apiRequest } from "./client"
import { buildQueryString, withQuery } from "./queryParams"
import type {
  ExpenseHead,
  ExpenseHeadWriteInput,
  ExpenseHeadsListResponse,
  ExpenseVoucher,
  ExpenseVoucherWriteInput,
  ExpenseVouchersListParams,
  ExpenseVouchersListResponse,
} from "../types/expenses"

export const expensesApi = {
  listHeads(
    params: { q?: string } = {},
    signal?: AbortSignal,
  ): Promise<ExpenseHeadsListResponse> {
    const qs = buildQueryString({ q: params.q?.trim() || undefined })
    return apiRequest<ExpenseHeadsListResponse>(
      withQuery("/shop/expenses/heads", qs),
      { signal },
    )
  },

  createHead(input: ExpenseHeadWriteInput): Promise<ExpenseHead> {
    return apiRequest<ExpenseHead>("/shop/expenses/heads", {
      method: "POST",
      body: input,
    })
  },

  updateHead(id: number, input: ExpenseHeadWriteInput): Promise<ExpenseHead> {
    return apiRequest<ExpenseHead>(
      `/shop/expenses/heads/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: input },
    )
  },

  removeHead(id: number): Promise<void> {
    return apiRequest<void>(
      `/shop/expenses/heads/${encodeURIComponent(String(id))}`,
      { method: "DELETE" },
    )
  },

  listVouchers(
    params: ExpenseVouchersListParams = {},
    signal?: AbortSignal,
  ): Promise<ExpenseVouchersListResponse> {
    const qs = buildQueryString({
      q: params.q?.trim() || undefined,
      headId: params.headId,
      dateFrom: params.dateFrom || undefined,
      dateTo: params.dateTo || undefined,
      page: params.page,
      limit: params.limit,
    })
    return apiRequest<ExpenseVouchersListResponse>(
      withQuery("/shop/expenses/vouchers", qs),
      { signal },
    )
  },

  createVoucher(input: ExpenseVoucherWriteInput): Promise<ExpenseVoucher> {
    return apiRequest<ExpenseVoucher>("/shop/expenses/vouchers", {
      method: "POST",
      body: input,
    })
  },

  updateVoucher(
    id: number,
    input: ExpenseVoucherWriteInput,
  ): Promise<ExpenseVoucher> {
    return apiRequest<ExpenseVoucher>(
      `/shop/expenses/vouchers/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: input },
    )
  },

  removeVoucher(id: number): Promise<void> {
    return apiRequest<void>(
      `/shop/expenses/vouchers/${encodeURIComponent(String(id))}`,
      { method: "DELETE" },
    )
  },
}
