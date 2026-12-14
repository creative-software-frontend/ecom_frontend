import { apiRequest } from "./client"
import { buildQueryString, withQuery } from "./queryParams"
import type {
  OwnershipNidExtractResponse,
  OwnershipUploadResponse,
  ShopOwnershipRecord,
  SubmitOwnershipInput,
  SuperOwnershipListResponse,
  SuperOwnershipSubmission,
} from "../types/ownership"

const SHOP_BASE = "/shop/ownership"
const SUPER_BASE = "/admin/super/ownership"

export const shopOwnershipApi = {
  get(signal?: AbortSignal): Promise<ShopOwnershipRecord> {
    return apiRequest<ShopOwnershipRecord>(SHOP_BASE, { signal })
  },

  uploadDocument(file: File): Promise<OwnershipUploadResponse> {
    const formData = new FormData()
    // uploadImageMiddleware expects the file field name "image"
    formData.append("image", file)
    return apiRequest<OwnershipUploadResponse>(`${SHOP_BASE}/documents`, {
      method: "POST",
      body: formData,
    })
  },

  extractNid(input: {
    nidFrontKey?: string | null
    nidBackKey?: string | null
  }): Promise<OwnershipNidExtractResponse> {
    return apiRequest<OwnershipNidExtractResponse>(`${SHOP_BASE}/extract-nid`, {
      method: "POST",
      body: input,
    })
  },

  submit(input: SubmitOwnershipInput): Promise<ShopOwnershipRecord> {
    return apiRequest<ShopOwnershipRecord>(`${SHOP_BASE}/submit`, {
      method: "POST",
      body: input,
    })
  },
}

export type SuperOwnershipListParams = {
  q?: string
  status?: string
}

export const superOwnershipApi = {
  list(
    params: SuperOwnershipListParams = {},
    signal?: AbortSignal
  ): Promise<SuperOwnershipListResponse> {
    const qs = buildQueryString({
      q: params.q?.trim() || undefined,
      status: params.status && params.status !== "all" ? params.status : undefined,
    })
    return apiRequest<SuperOwnershipListResponse>(withQuery(SUPER_BASE, qs), {
      signal,
    })
  },

  getByShopId(
    shopId: number,
    signal?: AbortSignal
  ): Promise<SuperOwnershipSubmission> {
    return apiRequest<SuperOwnershipSubmission>(`${SUPER_BASE}/${shopId}`, {
      signal,
    })
  },

  approve(
    shopId: number,
    adminNote?: string | null
  ): Promise<SuperOwnershipSubmission | null> {
    return apiRequest<SuperOwnershipSubmission | null>(
      `${SUPER_BASE}/${shopId}/approve`,
      {
        method: "POST",
        body: { adminNote: adminNote ?? null },
      }
    )
  },

  reject(
    shopId: number,
    adminNote: string
  ): Promise<SuperOwnershipSubmission | null> {
    return apiRequest<SuperOwnershipSubmission | null>(
      `${SUPER_BASE}/${shopId}/reject`,
      {
        method: "POST",
        body: { adminNote },
      }
    )
  },
}
