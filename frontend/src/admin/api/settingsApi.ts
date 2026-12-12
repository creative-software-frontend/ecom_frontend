import { apiRequest } from "./client"
import type {
  Banner,
  ChangePasswordInput,
  GeneratedShopApiKey,
  MarketingSettings,
  OrderSettings,
  ShopApiKeyStatus,
  StorefrontSettings,
  StoreSettings,
} from "../types/settings"
import type { MarketingFormValues } from "../schemas/marketingSchema"

type ApiBanner = {
  id?: number | string
  image_url: string
  alt_text: string
  link_url: string
  is_active: boolean
}

type StorefrontApiData = Omit<StorefrontSettings, "banners"> & {
  banners: ApiBanner[]
}

function text(value: unknown): string {
  return typeof value === "string" ? value : ""
}

/** Keep the frontend form shape stable regardless of optional API fields. */
function normalizeStoreSettings(value: StoreSettings): StoreSettings {
  return {
    ...value,
    name: text(value.name),
    tagline: text(value.tagline),
    description: text(value.description),
    logo: value.logo || null,
    contact: {
      phone: text(value.contact?.phone),
      phone_2: text(value.contact?.phone_2),
      whatsapp: text(value.contact?.whatsapp),
      whatsapp_2: text(value.contact?.whatsapp_2),
      email: text(value.contact?.email),
      address: text(value.contact?.address),
      google_maps_url: text(value.contact?.google_maps_url),
    },
    social: {
      facebook: text(value.social?.facebook),
      instagram: text(value.social?.instagram),
      youtube: text(value.social?.youtube),
      tiktok: text(value.social?.tiktok),
    },
  }
}

function bannerFromApi(b: ApiBanner): Banner {
  return {
    id: String(b.id),
    image: b.image_url ? b.image_url : null,
    alt: b.alt_text ?? "",
    link: b.link_url ?? "",
    active: b.is_active,
  }
}

function bannerToApi(b: Banner): ApiBanner {
  return {
    id: /^\d+$/.test(b.id) ? Number(b.id) : b.id,
    image_url: b.image ?? "",
    alt_text: b.alt ?? "",
    link_url: b.link ?? "",
    is_active: b.active,
  }
}

function storefrontFromApi(value: StorefrontApiData): StorefrontSettings {
  return {
    announcement: {
      enabled: value.announcement.enabled,
      marquee_text: text(value.announcement.marquee_text),
      order_note: text(value.announcement.order_note),
    },
    banners: value.banners.map(bannerFromApi),
    brand_colors: {
      primary: text(value.brand_colors.primary),
      background: text(value.brand_colors.background),
    },
  }
}

function storefrontToApi(value: StorefrontSettings): StorefrontApiData {
  return {
    announcement: {
      enabled: value.announcement.enabled,
      marquee_text: text(value.announcement.marquee_text),
      order_note: text(value.announcement.order_note),
    },
    banners: value.banners.map(bannerToApi),
    brand_colors: {
      primary: text(value.brand_colors.primary),
      background: text(value.brand_colors.background),
    },
  }
}

export const settingsApi = {
  get(signal?: AbortSignal): Promise<StoreSettings> {
    return apiRequest<StoreSettings>("/shop/settings/store", { signal }).then(
      normalizeStoreSettings
    )
  },

  updateStore(data: StoreSettings): Promise<StoreSettings> {
    return apiRequest<StoreSettings>("/shop/settings/store", {
      method: "PUT",
      body: normalizeStoreSettings(data),
    }).then(normalizeStoreSettings)
  },

  getStorefront(signal?: AbortSignal): Promise<StorefrontSettings> {
    return apiRequest<StorefrontApiData>("/shop/settings/storefront", {
      signal,
    }).then(storefrontFromApi)
  },

  updateStorefront(data: StorefrontSettings): Promise<StorefrontSettings> {
    return apiRequest<StorefrontApiData>("/shop/settings/storefront", {
      method: "PUT",
      body: storefrontToApi(data),
    }).then(storefrontFromApi)
  },

  getOrders(signal?: AbortSignal): Promise<OrderSettings> {
    return apiRequest<OrderSettings>("/shop/settings/orders", { signal })
  },

  updateOrders(data: OrderSettings): Promise<OrderSettings> {
    return apiRequest<OrderSettings>("/shop/settings/orders", {
      method: "PUT",
      body: data,
    })
  },

  getMarketing(signal?: AbortSignal): Promise<MarketingSettings> {
    return apiRequest<MarketingSettings>("/shop/settings/marketing", { signal })
  },

  updateMarketing(data: MarketingFormValues): Promise<MarketingSettings> {
    return apiRequest<MarketingSettings>("/shop/settings/marketing", {
      method: "PUT",
      body: data,
    })
  },

  changePassword(data: ChangePasswordInput): Promise<{ message: string }> {
    return apiRequest<{ message: string }>("/auth/password", {
      method: "PUT",
      body: data,
    })
  },

  getApiKey(signal?: AbortSignal): Promise<ShopApiKeyStatus> {
    return apiRequest<ShopApiKeyStatus>("/shop/settings/api-key", { signal })
  },

  generateApiKey(): Promise<GeneratedShopApiKey> {
    return apiRequest<GeneratedShopApiKey>("/shop/settings/api-key", {
      method: "POST",
    })
  },

  revokeApiKey(): Promise<ShopApiKeyStatus> {
    return apiRequest<ShopApiKeyStatus>("/shop/settings/api-key", {
      method: "DELETE",
    })
  },
}
