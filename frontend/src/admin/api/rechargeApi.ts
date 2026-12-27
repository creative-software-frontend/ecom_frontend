import { apiRequest } from "./client"
import { buildQueryString, withQuery } from "./queryParams"
import type {
  ApproveRechargeInput,
  ApproveRechargeResult,
  RechargeRecord,
  RejectRechargeInput,
  RejectRechargeResult,
  ShopBalance,
  ShopRechargeListParams,
  ShopRechargeListResponse,
  SubmitRechargeInput,
  SuperRechargeListParams,
  SuperRechargeListResponse,
  UpdateRechargeAmountInput,
  UpdateRechargeAmountResult,
} from "../types/recharge"

const SHOP_BASE = "/shop/recharge"
const SUPER_BASE = "/admin/super/recharges"

export const rechargeApi = {
  getBalance(signal?: AbortSignal): Promise<ShopBalance> {
    return apiRequest<ShopBalance>(`${SHOP_BASE}/balance`, { signal })
  },

  list(
    params: ShopRechargeListParams = {},
    signal?: AbortSignal
  ): Promise<ShopRechargeListResponse> {
    const qs = buildQueryString({
      purpose: params.purpose,
      status: params.status,
      q: params.q?.trim(),
      page: params.page,
      limit: params.limit,
    })
    return apiRequest<ShopRechargeListResponse>(withQuery(SHOP_BASE, qs), {
      signal,
    })
  },

  submit(payload: SubmitRechargeInput): Promise<RechargeRecord> {
    return apiRequest<RechargeRecord>(SHOP_BASE, {
      method: "POST",
      body: payload,
    })
  },

  superList(
    params: SuperRechargeListParams = {},
    signal?: AbortSignal
  ): Promise<SuperRechargeListResponse> {
    const qs = buildQueryString({
      purpose: params.purpose,
      status: params.status,
      q: params.q?.trim(),
      shopId: params.shopId,
      page: params.page,
      limit: params.limit,
    })
    return apiRequest<SuperRechargeListResponse>(withQuery(SUPER_BASE, qs), {
      signal,
    })
  },

  superUpdateAmount(
    id: number,
    payload: UpdateRechargeAmountInput
  ): Promise<UpdateRechargeAmountResult> {
    return apiRequest<UpdateRechargeAmountResult>(
      `${SUPER_BASE}/${id}/amount`,
      {
        method: "PATCH",
        body: payload,
      }
    )
  },

  superApprove(
    id: number,
    payload: ApproveRechargeInput
  ): Promise<ApproveRechargeResult> {
    return apiRequest<ApproveRechargeResult>(
      `${SUPER_BASE}/${id}/approve`,
      {
        method: "POST",
        body: payload,
      }
    )
  },

  superReject(
    id: number,
    payload: RejectRechargeInput
  ): Promise<RejectRechargeResult> {
    return apiRequest<RejectRechargeResult>(`${SUPER_BASE}/${id}/reject`, {
      method: "POST",
      body: payload,
    })
  },
}
