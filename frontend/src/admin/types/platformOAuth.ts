export type PlatformOAuthConfig = {
  id: number
  publicBaseUrl: string | null
  metaEnabled: boolean
  metaAppId: string | null
  metaGraphVersion: string
  hasMetaAppSecret: boolean
  metaAppSecretPreview: string
  metaConfigured: boolean
  tiktokEnabled: boolean
  tiktokClientKey: string | null
  tiktokScopes: string
  hasTiktokClientSecret: boolean
  tiktokClientSecretPreview: string
  tiktokConfigured: boolean
  metaCallbackUrl: string
  tiktokCallbackUrl: string
  updatedAt: string
}

export type UpdatePlatformOAuthConfigInput = {
  publicBaseUrl?: string | null
  metaEnabled?: boolean
  metaAppId?: string | null
  metaAppSecret?: string
  metaGraphVersion?: string
  tiktokEnabled?: boolean
  tiktokClientKey?: string | null
  tiktokClientSecret?: string
  tiktokScopes?: string
}

export type OAuthProviderKey = "meta" | "tiktok"
