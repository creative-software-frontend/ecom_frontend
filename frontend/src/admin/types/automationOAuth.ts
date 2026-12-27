export type OAuthTarget =
  | "meta_ads"
  | "messenger"
  | "instagram"
  | "whatsapp"
  | "tiktok"

export type OAuthProvidersStatus = {
  meta: {
    configured: boolean
    ads: boolean
    messenger: boolean
    instagram: boolean
    whatsapp: boolean
  }
  tiktok: {
    configured: boolean
  }
}

export type OAuthCandidate = {
  id: string
  name: string
  externalId: string
  handle?: string
  pageId?: string
  wabaId?: string
  businessId?: string
}

export type OAuthSessionData = {
  id: string
  provider: "meta" | "tiktok"
  target: OAuthTarget
  status: string
  candidates: OAuthCandidate[]
}

export type OAuthCompleteResult = {
  id: string
  provider: "meta" | "tiktok"
  target: OAuthTarget
  status: string
  candidate: {
    id: string
    name: string
    externalId: string
  }
}
