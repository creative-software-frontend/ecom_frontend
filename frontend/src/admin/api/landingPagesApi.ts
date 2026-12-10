import { apiRequest } from "./client"
import type {
  LandingPageItem,
  LandingPagesListResponse,
  LandingPageWriteInput,
  LandingStatus,
} from "../types/landingPages"

const BASE = "/shop/landing-pages"

export const landingPagesApi = {
  list(signal?: AbortSignal): Promise<LandingPagesListResponse> {
    return apiRequest<LandingPagesListResponse>(BASE, { signal })
  },

  get(id: number | string, signal?: AbortSignal): Promise<LandingPageItem> {
    return apiRequest<LandingPageItem>(
      `${BASE}/${encodeURIComponent(String(id))}`,
      { signal }
    )
  },

  create(payload: LandingPageWriteInput): Promise<LandingPageItem> {
    return apiRequest<LandingPageItem>(BASE, {
      method: "POST",
      body: payload,
    })
  },

  update(
    id: number | string,
    payload: LandingPageWriteInput
  ): Promise<LandingPageItem> {
    return apiRequest<LandingPageItem>(
      `${BASE}/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: payload }
    )
  },

  updateStatus(
    id: number | string,
    status: LandingStatus
  ): Promise<LandingPageItem> {
    return apiRequest<LandingPageItem>(
      `${BASE}/${encodeURIComponent(String(id))}/status`,
      { method: "PATCH", body: { status } }
    )
  },

  setPrimary(id: number | string): Promise<LandingPageItem> {
    return apiRequest<LandingPageItem>(
      `${BASE}/${encodeURIComponent(String(id))}/primary`,
      { method: "PATCH" }
    )
  },

  remove(id: number | string): Promise<void> {
    return apiRequest<void>(`${BASE}/${encodeURIComponent(String(id))}`, {
      method: "DELETE",
    })
  },
}

export const landingPageQueryKeys = {
  all: ["admin", "landing-pages"] as const,
  lists: () => [...landingPageQueryKeys.all, "list"] as const,
  list: () => [...landingPageQueryKeys.lists()] as const,
  detail: (id: number | string) =>
    [...landingPageQueryKeys.all, "detail", String(id)] as const,
}
