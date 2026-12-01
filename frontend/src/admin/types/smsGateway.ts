export type SmsGatewayStatus =
  | "not_connected"
  | "ready"
  | "connected"
  | "error"

export type SmsGatewayAuthHeader = "bearer" | "x-api-key"

export type SmsGatewayAccount = {
  id: number
  shopId: number
  enabled: boolean
  isLocked: boolean
  endpointUrl: string | null
  senderId: string | null
  authHeader: SmsGatewayAuthHeader
  status: SmsGatewayStatus
  statusMessage: string | null
  testedAt: string | null
  // The API key is write-only: the server only sends these two fields.
  hasApiKey: boolean
  apiKeyPreview: string | null
  createdAt: string
  updatedAt: string
}

export type UpdateSmsGatewayInput = {
  enabled?: boolean
  endpointUrl?: string | null
  // Omit or send an empty string to preserve the stored encrypted value.
  apiKey?: string
  senderId?: string | null
  authHeader?: SmsGatewayAuthHeader
}

export type TestSmsGatewayInput = {
  mobile: string
  message?: string
}

export type SmsGatewayTestResult = {
  ok: boolean
  message: string
  account: SmsGatewayAccount
}
