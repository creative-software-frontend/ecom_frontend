import { apiRequest } from "./client"
import type {
  OAuthProviderKey,
  PlatformOAuthConfig,
  UpdatePlatformOAuthConfigInput,
} from "../types/platformOAuth"

const BASE = "/admin/super/oauth-config"

export const platformOAuthApi = {
  get(signal?: AbortSignal): Promise<PlatformOAuthConfig> {
    return apiRequest<PlatformOAuthConfig>(BASE, { signal })
  },

  update(input: UpdatePlatformOAuthConfigInput): Promise<PlatformOAuthConfig> {
    return apiRequest<PlatformOAuthConfig>(BASE, {
      method: "PUT",
      body: input,
    })
  },

  disconnect(provider: OAuthProviderKey): Promise<PlatformOAuthConfig> {
    return apiRequest<PlatformOAuthConfig>(`${BASE}/${provider}`, {
      method: "DELETE",
    })
  },
}
