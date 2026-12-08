export type RechargePurpose = "sms" | "general"
export type RechargeMethod = "bkash" | "nagad" | "qr"
export type RechargeStatus = "pending" | "approved" | "rejected"
export type RechargeStatusFilter = RechargeStatus | "all"

export type ShopBalance = {
  accountBalance: number
  smsBalance: number
  orderFee?: number
  lowBalanceThreshold?: number
  isLowBalance?: boolean
}

export type RechargeRecord = {
  id: number
  shopId: number
  submittedById: number
  purpose: RechargePurpose
  method: RechargeMethod
  accountNumber: string
  userTrxId: string
  internalTrxId: string | null
  amount: number
  proofImageUrl: string | null
  status: RechargeStatus
  adminNote: string | null
  reviewedById: number | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
}

export type ShopRechargeSummary = {
  totalApprovedAmount: number
  pendingCount: number
  approvedCount: number
  rejectedCount: number
}

export type ShopRechargeListParams = {
  purpose?: RechargePurpose
  status?: RechargeStatusFilter
  q?: string
  page?: number
  limit?: number
}

export type ShopRechargeListResponse = {
  items: RechargeRecord[]
  total: number
  page: number
  limit: number
  balances: ShopBalance
  summary: ShopRechargeSummary
}

export type SubmitRechargeInput = {
  purpose: RechargePurpose
  method: RechargeMethod
  accountNumber: string
  userTrxId: string
  amount: number
  proofImageUrl?: string | null
}

export type SuperRechargeRecord = {
  id: number
  shopId: number
  purpose: RechargePurpose
  method: RechargeMethod
  accountNumber: string
  userTrxId: string
  internalTrxId: string | null
  amount: number
  proofImageUrl: string | null
  status: RechargeStatus
  adminNote: string | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
  shop: {
    id: number
    name: string
    slug: string
    accountBalance: number
    smsBalance: number
  }
  submittedBy: {
    id: number
    name: string
    email: string
  }
  reviewedBy: {
    id: number
    name: string
  } | null
}

export type SuperRechargeSummary = {
  pendingCount: number
  approvedCount: number
  approvedTotal: number
}

export type SuperRechargeListParams = {
  purpose?: RechargePurpose | "all"
  status?: RechargeStatusFilter
  q?: string
  shopId?: number
  page?: number
  limit?: number
}

export type SuperRechargeListResponse = {
  items: SuperRechargeRecord[]
  total: number
  page: number
  limit: number
  summary: {
    sms: SuperRechargeSummary
    general: SuperRechargeSummary
  }
}

export type UpdateRechargeAmountInput = {
  amount: number
  adminNote?: string | null
}

export type UpdateRechargeAmountResult = {
  id: number
  purpose: RechargePurpose
  amount: number
  adminNote: string | null
  status: "pending"
}

export type ApproveRechargeInput = {
  amount?: number
  adminNote?: string | null
}

export type ApproveRechargeResult = {
  id: number
  shopId: number
  purpose: RechargePurpose
  amount: number
  userTrxId: string
  internalTrxId: string
  status: "approved"
  balances: ShopBalance
}

export type RejectRechargeInput = {
  adminNote: string
}

export type RejectRechargeResult = {
  id: number
  status: "rejected"
  adminNote: string
}
