/* ================================================================
   Meta Ads — types & exact BigInt decimal helpers.
   Types mirror backend/src/controllers/adminMetaAds.controller.ts and
   backend/src/schemas/metaAds.schema.ts verbatim. Money math uses
   BigInt-scaled integers only; zero JS floating-point arithmetic.
   ================================================================ */

export type MetaAdsTab =
  | "summary"
  | "performance"
  | "creatives"
  | "limits"
  | "expenses"
  | "settings"

export const META_AD_TABS: readonly { key: MetaAdsTab; label: string }[] = [
  { key: "summary", label: "Summary" },
  { key: "performance", label: "Ad Performance" },
  { key: "creatives", label: "Ad Creatives" },
  { key: "limits", label: "Account Limits" },
  { key: "expenses", label: "Expenses" },
  { key: "settings", label: "Settings" },
]

export type MetaVerdict = "scale" | "watch" | "pause"
export type MetaCampaignStatus = "active" | "paused"
export type MetaCreativeFormat = "Image 1:1" | "Reel 9:16" | "Carousel"
export type MetaCreativeStatus = "winner" | "fresh" | "fatigue"
export type MetaExpenseCategory = "ads_spend" | "boost" | "creative"
export type MetaExpenseStatus = "pending" | "synced"
export type MetaSyncFrequency = "hourly" | "every_6_hours" | "manual"
export type MetaAttributionWindow = "7d_click_1d_view" | "1d_click"
export type MetaAccountHealth = "healthy" | "warning" | "restricted"

export type MetaVerdictFilter = "all" | MetaVerdict
export type MetaFormatFilter = "all" | MetaCreativeFormat
export type MetaExpenseFilter = "all" | MetaExpenseStatus

export type MetaAdsSettings = {
  id: number
  shopId: number
  connected: boolean
  accountName: string
  adAccountId: string
  usdRate: string
  targetRealCpaBdt: number
  syncFrequency: MetaSyncFrequency
  attributionWindow: MetaAttributionWindow
  lastSyncedAt: string | null
  hasAccessToken?: boolean
  connectionMode?: "manual" | "oauth"
  tokenExpiresAt?: string | null
  createdAt: string
  updatedAt: string
}

export type MetaConnectInput = {
  accountName: string
  adAccountId: string
  usdRate?: string
}

export type MetaUpdateSettingsInput = {
  accountName?: string
  adAccountId?: string
  usdRate?: string
  targetRealCpaBdt?: number
  syncFrequency?: MetaSyncFrequency
  attributionWindow?: MetaAttributionWindow
}

export type MetaSyncResponse = {
  connected: true
  lastSyncedAt: string | null
  providerMode: "manual_preview"
}

export type MetaAdsAccountLimits = {
  id: number
  shopId: number
  accountName: string
  adAccountId: string
  accountHealth: MetaAccountHealth
  paymentCardLast4: string
  dailySpendLimitUsd: string
  monthlySpendLimitUsd: string
  currentDailySpendUsd: string
  currentMonthlySpendUsd: string
  maxActiveCampaigns: number
  activeCampaigns: number
  alertsEnabled: boolean
  spendCapWarningEnabled: boolean
  spendCapWarningPercent: number
  highReturnEnabled: boolean
  highReturnRateAlertPercent: number
  highCpaEnabled: boolean
  highRealCpaAlertBdt: number
  createdAt: string
  updatedAt: string
}

export type MetaUpdateLimitsInput = {
  accountHealth?: MetaAccountHealth
  paymentCardLast4?: string
  dailySpendLimitUsd?: string
  monthlySpendLimitUsd?: string
  currentDailySpendUsd?: string
  currentMonthlySpendUsd?: string
  maxActiveCampaigns?: number
  alertsEnabled?: boolean
  spendCapWarningEnabled?: boolean
  spendCapWarningPercent?: number
  highReturnEnabled?: boolean
  highReturnRateAlertPercent?: number
  highCpaEnabled?: boolean
  highRealCpaAlertBdt?: number
}

export type MetaAdCampaign = {
  id: number
  shopId: number
  externalCampaignId: string | null
  name: string
  objective: string
  status: MetaCampaignStatus
  verdict: MetaVerdict
  spendUsd: string
  clicks: number
  ctr: string
  orders: number
  delivered: number
  returned: number
  revenueBdt: number
  recommendation: string
  createdAt: string
  updatedAt: string
}

export type MetaCampaignCounts = {
  all: number
  scale: number
  watch: number
  pause: number
}

export type MetaCampaignsResponse = {
  items: MetaAdCampaign[]
  counts: MetaCampaignCounts
}

export type MetaCreateCampaignInput = {
  name: string
  externalCampaignId?: string | null
  objective?: string
  status?: MetaCampaignStatus
  verdict?: MetaVerdict
  spendUsd?: string
  clicks?: number
  ctr?: string
  orders?: number
  delivered?: number
  returned?: number
  revenueBdt?: number
  recommendation?: string
}

export type MetaAdCreative = {
  id: number
  shopId: number
  campaignId: number | null
  title: string
  format: MetaCreativeFormat
  campaignName: string
  hook: string
  spendUsd: string
  ctr: string
  orders: number
  delivered: number
  status: MetaCreativeStatus
  createdAt: string
  updatedAt: string
}

export type MetaCreativeCounts = {
  all: number
  "Image 1:1": number
  "Reel 9:16": number
  Carousel: number
}

export type MetaCreativesResponse = {
  items: MetaAdCreative[]
  counts: MetaCreativeCounts
}

export type MetaCreateCreativeInput = {
  campaignId?: number | null
  title: string
  format: MetaCreativeFormat
  campaignName?: string
  hook?: string
  spendUsd?: string
  ctr?: string
  orders?: number
  delivered?: number
  status?: MetaCreativeStatus
}

export type MetaAdExpense = {
  id: number
  shopId: number
  campaignId: number | null
  expenseDate: string
  campaignName: string
  description: string
  amountUsd: string
  amountBdt?: string
  category: MetaExpenseCategory
  status: MetaExpenseStatus
  expenseVoucherId: number | null
  syncedAt: string | null
  createdAt: string
  updatedAt: string
}

export type MetaExpenseCounts = {
  all: number
  pending: number
  synced: number
}

export type MetaExpenseTotals = {
  totalUsd: string
  totalBdt: string
  pendingCount: number
  pendingBdt: string
  syncedCount: number
  syncedBdt: string
}

export type MetaExpensesResponse = {
  items: MetaAdExpense[]
  counts: MetaExpenseCounts
  totals: MetaExpenseTotals
  usdRate: string
}

export type MetaCreateExpenseInput = {
  campaignId?: number | null
  expenseDate: string
  campaignName: string
  description?: string
  amountUsd: string
  category?: MetaExpenseCategory
}

export type MetaSyncExpenseResponse = {
  expense: MetaAdExpense
  voucher: { id: number; amount: string; details: string }
}

export type MetaSyncAllResponse = {
  syncedCount: number
}

export type MetaDailyTrend = {
  date: string
  spendUsd: string
  spendBdt: number
  expenseCount: number
}

export type MetaAdsSummary = {
  kpis: {
    spendUsd: string
    spendBdt: number
    orders: number
    delivered: number
    returned: number
    deliveryRate: string
    realCpaBdt: number | null
    roas: string | null
  }
  alerts: {
    topScale: number
    highReturn: number
    fatigueCount: number
  }
  dailyTrends: MetaDailyTrend[]
  usdRate: string
  targetRealCpaBdt: number
  connection: {
    connected: boolean
    accountName: string
    adAccountId: string
    lastSyncedAt: string | null
  }
}

/* ================================================================
   Exact BigInt decimal helpers (zero JS float math on money)
   ================================================================ */

const DECIMAL_PATTERN = /^\d+(\.\d+)?$/

export function parseScaledDecimal(raw: string, decimals: number): bigint {
  const value = raw.trim()
  if (!DECIMAL_PATTERN.test(value)) return 0n
  const [whole, fraction = ""] = value.split(".")
  const scaledFraction = fraction.padEnd(decimals, "0").slice(0, decimals)
  return BigInt(whole + scaledFraction)
}

export function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) return 0n
  const negative = numerator < 0n
  const absolute = negative ? -numerator : numerator
  const quotient = absolute / denominator
  const remainder = absolute % denominator
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient
  return negative ? -rounded : rounded
}

export function usdToBdtRounded(amountUsd: string, usdRate: string): number {
  const scaled = divRoundHalfUp(
    parseScaledDecimal(amountUsd, 2) * parseScaledDecimal(usdRate, 4),
    10n ** 6n,
  )
  return Number(scaled)
}

export function calcRealCpaBdt(
  spendUsd: string,
  delivered: number,
  usdRate: string,
): number | null {
  if (!Number.isFinite(delivered) || delivered <= 0) return null
  const scaled = divRoundHalfUp(
    parseScaledDecimal(spendUsd, 2) * parseScaledDecimal(usdRate, 4),
    BigInt(Math.trunc(delivered)) * 10n ** 6n,
  )
  return Number(scaled)
}

function formatScaled2(cents: bigint): string {
  const safe = cents < 0n ? 0n : cents
  return `${safe / 100n}.${(safe % 100n).toString().padStart(2, "0")}`
}

export function calcDecimalRemainingUsd(
  capUsd: string,
  usedUsd: string,
): string {
  const remaining = parseScaledDecimal(capUsd, 2) - parseScaledDecimal(usedUsd, 2)
  return formatScaled2(remaining > 0n ? remaining : 0n)
}

export function calcDecimalPercent(part: string, total: string): number {
  const totalScaled = parseScaledDecimal(total, 2)
  if (totalScaled <= 0n) return 0
  const tenths = divRoundHalfUp(parseScaledDecimal(part, 2) * 1000n, totalScaled)
  const clamped = tenths < 0n ? 0n : tenths > 1000n ? 1000n : tenths
  return Number(`${clamped / 10n}.${clamped % 10n}`)
}

export function calcIntPercent(part: number, total: number): string {
  if (!Number.isFinite(total) || total <= 0) return "0.0"
  const safePart = Number.isFinite(part) && part > 0 ? Math.trunc(part) : 0
  const tenths = divRoundHalfUp(
    BigInt(safePart) * 1000n,
    BigInt(Math.trunc(total)),
  )
  const clamped = tenths > 1000n ? 1000n : tenths
  return `${clamped / 10n}.${clamped % 10n}`
}

export function formatUsd(raw: string): string {
  return `$${formatScaled2(parseScaledDecimal(raw, 2))}`
}

export function formatBdt(amount: number | string): string {
  const raw =
    typeof amount === "number"
      ? Number.isFinite(amount)
        ? amount.toFixed(2)
        : "0"
      : amount
  const scaled = parseScaledDecimal(raw, 2)
  const whole = scaled / 100n
  const fraction = scaled % 100n
  const formattedWhole = whole.toLocaleString("en-US")
  if (fraction === 0n) return `৳${formattedWhole}`
  const trimmedFraction = fraction.toString().padStart(2, "0").replace(/0+$/, "")
  return `৳${formattedWhole}.${trimmedFraction}`
}

export function formatUsdRate(raw: string): string {
  const scaled = parseScaledDecimal(raw, 4)
  const whole = scaled / 10000n
  const fraction = scaled % 10000n
  if (fraction === 0n) return whole.toString()
  const trimmedFraction = fraction.toString().padStart(4, "0").replace(/0+$/, "")
  return `${whole.toString()}.${trimmedFraction}`
}

function dateFromIsoPrefix(iso: string): Date | null {
  const datePart = iso.slice(0, 10)
  const date = new Date(`${datePart}T00:00:00.000Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatIsoDate(iso: string): string {
  const date = dateFromIsoPrefix(iso)
  if (!date) return iso.slice(0, 10)
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date)
}

export function formatShortDay(iso: string): string {
  const date = dateFromIsoPrefix(iso)
  if (!date) return iso.slice(0, 10)
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date)
}
