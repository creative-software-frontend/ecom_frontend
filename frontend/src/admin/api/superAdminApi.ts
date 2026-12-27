import { apiRequest } from "./client"
import { buildQueryString, withQuery } from "./queryParams"
import type {
  SuperAdminUser,
  UsersListResponse,
  UserListParams,
  SuperAdminRole,
  SuperAdminShop,
  CreateUserInput,
  UpdateUserInput,
  UpdateRoleInput,
  CreateRoleInput,
  SuperAdminDashboardData,
  SuperAdminShopListItem,
  ShopsListResponse,
  AuditLogResponse,
  AuditLogQueryParams,
  AuditFilterOptions,
  UpdateShopInput,
  CreateShopInput,
  ShopListParams,
  ShopSummaryData,
} from "../types/superAdmin"
import type { CompanyInfo } from "@/lib/companyInfo"

export type DemoRequestStatus =
  | "new"
  | "contacted"
  | "scheduled"
  | "closed"
  | "spam"

export type DemoRequestRecord = {
  id: number
  fullName: string
  email: string
  phone: string
  countryCode: string | null
  countryName: string | null
  whatsapp: string | null
  company: string
  companySize: string | null
  service: string | null
  message: string | null
  status: DemoRequestStatus
  adminNote: string | null
  ipAddress: string | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
  reviewedBy: { id: number; name: string; email: string } | null
}

export type DemoRequestListParams = {
  page?: number
  limit?: number
  status?: DemoRequestStatus | "all"
  q?: string
}

export type DemoRequestListResponse = {
  items: DemoRequestRecord[]
  page: number
  limit: number
  total: number
  summary: {
    newCount: number
    contactedCount: number
    scheduledCount: number
    closedCount: number
    spamCount: number
    total: number
  }
}

export type UpdateDemoRequestInput = {
  status?: DemoRequestStatus
  adminNote?: string | null
}

const BASE = "/admin/super"

export const superAdminApi = {
  users: {
    list(
      params: UserListParams = {},
      signal?: AbortSignal
    ): Promise<UsersListResponse> {
      const qs = buildQueryString({
        page: params.page,
        limit: params.limit,
        q: params.q?.trim(),
        roleId: params.roleId,
        shopId: params.shopId,
        status: params.status,
      })
      return apiRequest<UsersListResponse>(withQuery(`${BASE}/users`, qs), {
        signal,
      })
    },
    create(data: CreateUserInput): Promise<SuperAdminUser> {
      return apiRequest<SuperAdminUser>(`${BASE}/users`, {
        method: "POST",
        body: data,
      })
    },
    update(id: number, data: UpdateUserInput): Promise<SuperAdminUser> {
      return apiRequest<SuperAdminUser>(`${BASE}/users/${id}`, {
        method: "PATCH",
        body: data,
      })
    },
    resetPassword(id: number, password: string): Promise<SuperAdminUser> {
      return apiRequest<SuperAdminUser>(`${BASE}/users/${id}/password`, {
        method: "PATCH",
        body: { password },
      })
    },
    deactivate(id: number): Promise<SuperAdminUser> {
      return apiRequest<SuperAdminUser>(`${BASE}/users/${id}`, {
        method: "DELETE",
      })
    },
  },
  roles: {
    list(signal?: AbortSignal): Promise<SuperAdminRole[]> {
      return apiRequest<SuperAdminRole[]>(`${BASE}/roles`, { signal })
    },
    create(data: CreateRoleInput): Promise<SuperAdminRole> {
      return apiRequest<SuperAdminRole>(`${BASE}/roles`, {
        method: "POST",
        body: data,
      })
    },
    update(id: number, data: UpdateRoleInput): Promise<SuperAdminRole> {
      return apiRequest<SuperAdminRole>(`${BASE}/roles/${id}`, {
        method: "PATCH",
        body: data,
      })
    },
    remove(id: number): Promise<void> {
      return apiRequest<void>(`${BASE}/roles/${id}`, { method: "DELETE" })
    },
  },
  shops: {
    // ১. ব্যাকএন্ড থেকে সরাসরি লিস্ট আনা (Raw)
    list(signal?: AbortSignal): Promise<SuperAdminShop[]> {
      return apiRequest<SuperAdminShop[]>(`${BASE}/shops`, { signal })
    },

    // ২. নতুন শপ তৈরি করা
    create(data: CreateShopInput): Promise<SuperAdminShop> {
      return apiRequest<SuperAdminShop>(`${BASE}/shops`, {
        method: "POST",
        body: data,
      })
    },

    // ৩. শপ আপডেট করা (ভবিষ্যতে Edit/Suspend এর জন্য কাজে লাগবে)
    update(id: number, data: UpdateShopInput): Promise<SuperAdminShop> {
      return apiRequest<SuperAdminShop>(`${BASE}/shops/${id}`, {
        method: "PATCH",
        body: data,
      })
    },

    // ৪. ফ্রন্টএন্ডে ফিল্টার এবং পেজিনেশন
    summary(signal?: AbortSignal): Promise<ShopSummaryData> {
      return apiRequest<ShopSummaryData>(`${BASE}/shops/summary`, { signal })
    },

    getPaginated(
      params: ShopListParams = {},
      signal?: AbortSignal
    ): Promise<ShopsListResponse> {
      return this.list(signal).then((shops) => {
        // ব্যাকএন্ড ডেটাকে ফ্রন্টএন্ডের UI মডেলে রূপান্তর
        let items: SuperAdminShopListItem[] = shops.map((shop) => {
          const raw = shop as unknown as { ownershipStatus?: string; accountBalance?: number; smsBalance?: number; orderFee?: number; ordersLast30Days?: number }
          const ownershipStatus =
            raw.ownershipStatus === "pending" ||
            raw.ownershipStatus === "verified" ||
            raw.ownershipStatus === "rejected"
              ? raw.ownershipStatus
              : "unverified"
          return {
            id: shop.id,
            name: shop.name,
            slug: shop.slug,
            division: shop.division,
            ownerName: shop.ownerName || "N/A",
            ownerMobile: shop.mobile || "N/A",
            status: (shop.status as "active" | "trial" | "inactive") || "active",
            ownershipStatus,
            userCount: shop.userCount || 0,
            accountBalance: Number(raw.accountBalance ?? 0),
            smsBalance: Number(raw.smsBalance ?? 0),
            orderFee: Number(raw.orderFee ?? 2),
            ordersLast30Days: Number(raw.ordersLast30Days ?? 0),
          }
        })

        // সার্চ ফিল্টার (Name বা Slug দিয়ে)
        if (params.q) {
          const query = params.q.toLowerCase()
          items = items.filter(
            (i) =>
              i.name.toLowerCase().includes(query) ||
              i.slug.toLowerCase().includes(query)
          )
        }

        // স্ট্যাটাস ফিল্টার
        if (params.status && params.status !== "all") {
          items = items.filter((i) => i.status === params.status)
        }

        // কাউন্ট ক্যালকুলেশন (পেজিনেশনের আগে)
        const counts = {
          total: items.length,
          active: items.filter((i) => i.status === "active").length,
          trial: items.filter((i) => i.status === "trial").length,
          inactive: items.filter((i) => i.status === "inactive").length,
        }

        // লোকাল পেজিনেশন
        const page = params.page || 1
        const limit = params.limit || 10
        const total = items.length
        const paginatedItems = items.slice((page - 1) * limit, page * limit)

        return {
          items: paginatedItems,
          page,
          limit,
          total,
          counts,
        }
      })
    },
  },

  dashboard: {
    get(signal?: AbortSignal): Promise<SuperAdminDashboardData> {
      return apiRequest<SuperAdminDashboardData>(`${BASE}/dashboard`, {
        signal,
      })
    },
  },

  demoRequests: {
    list(
      params: DemoRequestListParams = {},
      signal?: AbortSignal
    ): Promise<DemoRequestListResponse> {
      const qs = buildQueryString({
        page: params.page,
        limit: params.limit,
        status: params.status,
        q: params.q?.trim(),
      })
      return apiRequest<DemoRequestListResponse>(
        withQuery(`${BASE}/demo-requests`, qs),
        { signal }
      )
    },
    update(
      id: number,
      data: UpdateDemoRequestInput
    ): Promise<DemoRequestRecord> {
      return apiRequest<DemoRequestRecord>(`${BASE}/demo-requests/${id}`, {
        method: "PATCH",
        body: data,
      })
    },
    remove(id: number): Promise<{ id: number }> {
      return apiRequest<{ id: number }>(`${BASE}/demo-requests/${id}`, {
        method: "DELETE",
      })
    },
  },

  audit: {
    list(
      params: AuditLogQueryParams,
      signal?: AbortSignal
    ): Promise<AuditLogResponse> {
      const qs = buildQueryString({
        page: params.page,
        limit: params.limit,
        q: params.q?.trim(),
        category: params.category,
        action: params.action,
        userId: params.userId,
        shopId: params.shopId,
        dateFrom: params.dateFrom,
        dateTo: params.dateTo,
      })
      return apiRequest<AuditLogResponse>(withQuery(`${BASE}/audit`, qs), {
        signal,
      })
    },
    options(signal?: AbortSignal): Promise<AuditFilterOptions> {
      return apiRequest<AuditFilterOptions>(`${BASE}/audit/options`, {
        signal,
      })
    },
  },

  companyInfo: {
    get(signal?: AbortSignal): Promise<CompanyInfo> {
      return apiRequest<CompanyInfo>(`${BASE}/company-info`, { signal })
    },
    update(data: CompanyInfo): Promise<CompanyInfo> {
      return apiRequest<CompanyInfo>(`${BASE}/company-info`, {
        method: "PUT",
        body: data,
      })
    },
  },
}
