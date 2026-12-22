export type SmsGatewayStatus =
  | "not_connected"
  | "ready"
  | "connected"
  | "error"

export type SmsGatewayAuthHeader = "bearer" | "x-api-key" | "payload"

export type SmsGatewayHttpMethod = "POST" | "GET"
export type SmsGatewayContentType = "json" | "form"
export type SmsGatewayPhoneFormat = "local" | "880" | "plus880"
export type SmsProviderMode = "own_gateway" | "platform_sms"

export type SmsGatewayFieldMap = {
  to: string
  message: string
  senderId: string
  apiKey: string
  secretKey: string
}

export type SmsGatewayExtraParam = {
  key: string
  value: string
}

export type SmsGatewaySuccessCheck = {
  statusField: string
  successValue: string
  errorField: string
}

export type SmsGatewayRequestConfig = {
  allowHttp: boolean
  httpMethod: SmsGatewayHttpMethod
  contentType: SmsGatewayContentType
  phoneFormat: SmsGatewayPhoneFormat
  fieldMap: SmsGatewayFieldMap
  extraParams: SmsGatewayExtraParam[]
  successCheck: SmsGatewaySuccessCheck
}

export type SmsGatewayAccount = {
  id: number
  shopId: number
  enabled: boolean
  isLocked: boolean
  smsMode: SmsProviderMode
  endpointUrl: string | null
  senderId: string | null
  authHeader: SmsGatewayAuthHeader
  status: SmsGatewayStatus
  statusMessage: string | null
  testedAt: string | null
  // Secrets are write-only: the server only sends presence + masked preview.
  hasApiKey: boolean
  apiKeyPreview: string | null
  hasSecretKey: boolean
  secretKeyPreview: string | null
  requestConfig: SmsGatewayRequestConfig
  platformSmsAvailable: boolean
  platformSmsRatePerPart: number
  smsBalance: number
  createdAt: string
  updatedAt: string
}

export type UpdateSmsGatewayInput = {
  enabled?: boolean
  endpointUrl?: string | null
  // Omit or send an empty string to preserve the stored encrypted value.
  apiKey?: string
  secretKey?: string
  senderId?: string | null
  authHeader?: SmsGatewayAuthHeader
  requestConfig?: SmsGatewayRequestConfig
}

export type TestSmsGatewayInput = {
  mobile: string
  message?: string
}

export type SmsGatewayTestResult = {
  ok: boolean
  message: string
  httpStatus?: number | null
  responsePreview?: string | null
  errorCode?: string | null
  unverifiedSuccessCheck?: boolean
  account: SmsGatewayAccount
}

/* ================================================================
   Platform-wide SMS gateway (Super Admin singleton).
   Secrets are write-only here too — the API returns presence and a
   masked preview only. The request config shape is shared with shops.
   ================================================================ */

export type PlatformSmsConfig = Omit<
  SmsGatewayAccount,
  "shopId" | "isLocked" | "smsMode" | "platformSmsAvailable" | "platformSmsRatePerPart" | "smsBalance"
> & {
  registerOtpEnabled: boolean
  loginOtpEnabled: boolean
  shopSmsEnabled: boolean
  smsRatePerPart: number
}

export type UpdatePlatformSmsInput = UpdateSmsGatewayInput

export type PlatformOtpSettingsInput = {
  registerOtpEnabled?: boolean
  loginOtpEnabled?: boolean
  shopSmsEnabled?: boolean
  smsRatePerPart?: number
}

export type PlatformSmsTestResult = Omit<SmsGatewayTestResult, "account"> & {
  account: PlatformSmsConfig
}

export type SmsAudienceSourceFilter = "all" | "website" | "manual"
export type SmsAudienceDaysFilter = "7" | "30" | "90" | "all"

export type SmsAudienceSample = {
  name: string
  orderNumber: string
  productName: string
  trackingCode: string
}

export type SmsAudienceSummary = {
  totalRecipients: number
  maxBatchSize: number
  exceedsLimit: boolean
  sample: SmsAudienceSample | null
}

export type SmsBroadcastInput = {
  title?: string
  message: string
  q?: string
  source: SmsAudienceSourceFilter
  days: SmsAudienceDaysFilter
}

export type SmsBroadcastResult = {
  totalRecipients: number
  sentCount: number
  failedCount: number
  smsMode?: SmsProviderMode
  chargedAmount?: number
  remainingSmsBalance?: number | null
}
