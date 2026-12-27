export type ExpenseHead = {
  id: number
  title: string
  description: string | null
  voucherCount: number
  createdAt: string
  updatedAt: string
}

export type ExpenseHeadsListResponse = {
  items: ExpenseHead[]
  total: number
}

export type ExpenseHeadWriteInput = {
  title: string
  description?: string | null
}

export type ExpenseVoucher = {
  id: number
  headId: number
  headTitle: string
  date: string
  amount: number
  details: string
  attachmentUrl: string | null
  createdAt: string
  updatedAt: string
}

export type ExpenseVouchersSummary = {
  totalAmount: number
  totalVouchers: number
  headCount: number
}

export type ExpenseVouchersListParams = {
  q?: string
  headId?: number
  dateFrom?: string
  dateTo?: string
  page?: number
  limit?: number
}

export type ExpenseVouchersListResponse = {
  items: ExpenseVoucher[]
  total: number
  page: number
  limit: number
  summary: ExpenseVouchersSummary
}

export type ExpenseVoucherWriteInput = {
  headId: number
  date: string
  amount: number
  details: string
  attachmentUrl?: string | null
}
