import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { expensesApi } from "../api/expensesApi"
import type {
  ExpenseHeadWriteInput,
  ExpenseVoucherWriteInput,
  ExpenseVouchersListParams,
} from "../types/expenses"

export const expenseQueryKeys = {
  all: ["admin", "expenses"] as const,
  heads: () => [...expenseQueryKeys.all, "heads"] as const,
  headsList: (q?: string) => [...expenseQueryKeys.heads(), "list", q ?? ""] as const,
  vouchers: () => [...expenseQueryKeys.all, "vouchers"] as const,
  vouchersList: (params: ExpenseVouchersListParams = {}) =>
    [...expenseQueryKeys.vouchers(), "list", params] as const,
}

function useInvalidateExpenses() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: expenseQueryKeys.all })
  }
}

export function useExpenseHeadsQuery(params: { q?: string } = {}, enabled = true) {
  const q = params.q?.trim() || undefined
  return useQuery({
    queryKey: expenseQueryKeys.headsList(q),
    queryFn: ({ signal }) => expensesApi.listHeads({ q }, signal),
    enabled,
    staleTime: 10 * 1000,
  })
}

export function useExpenseVouchersQuery(
  params: ExpenseVouchersListParams,
  enabled = true,
) {
  return useQuery({
    queryKey: expenseQueryKeys.vouchersList(params),
    queryFn: ({ signal }) => expensesApi.listVouchers(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 10 * 1000,
  })
}

export function useCreateExpenseHeadMutation() {
  const invalidate = useInvalidateExpenses()
  return useMutation({
    mutationFn: (payload: ExpenseHeadWriteInput) => expensesApi.createHead(payload),
    onSuccess: invalidate,
  })
}

export function useUpdateExpenseHeadMutation() {
  const invalidate = useInvalidateExpenses()
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ExpenseHeadWriteInput }) =>
      expensesApi.updateHead(id, payload),
    onSuccess: invalidate,
  })
}

export function useDeleteExpenseHeadMutation() {
  const invalidate = useInvalidateExpenses()
  return useMutation({
    mutationFn: (id: number) => expensesApi.removeHead(id),
    onSuccess: invalidate,
  })
}

export function useCreateExpenseVoucherMutation() {
  const invalidate = useInvalidateExpenses()
  return useMutation({
    mutationFn: (payload: ExpenseVoucherWriteInput) =>
      expensesApi.createVoucher(payload),
    onSuccess: invalidate,
  })
}

export function useUpdateExpenseVoucherMutation() {
  const invalidate = useInvalidateExpenses()
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number
      payload: ExpenseVoucherWriteInput
    }) => expensesApi.updateVoucher(id, payload),
    onSuccess: invalidate,
  })
}

export function useDeleteExpenseVoucherMutation() {
  const invalidate = useInvalidateExpenses()
  return useMutation({
    mutationFn: (id: number) => expensesApi.removeVoucher(id),
    onSuccess: invalidate,
  })
}
