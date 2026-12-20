export type MetaAdsTab =
  | "summary"
  | "performance"
  | "creatives"
  | "limits"
  | "expenses"
  | "settings"

export type MetaVerdict = "scale" | "watch" | "pause"

export type MetaCampaignStatus = "active" | "paused"

export type MetaCampaignRow = {
  id: string
  name: string
  objective: string
  status: MetaCampaignStatus
  verdict: MetaVerdict
  spendUsd: number
  clicks: number
  ctr: number
  orders: number
  delivered: number
  returned: number
  revenueBdt: number
  recommendation: string
}

export type MetaCreativeFormat = "Image 1:1" | "Reel 9:16" | "Carousel"

export type MetaCreativeStatus = "winner" | "fresh" | "fatigue"

export type MetaCreativeRow = {
  id: string
  title: string
  format: MetaCreativeFormat
  campaignName: string
  hook: string
  spendUsd: number
  ctr: number
  orders: number
  delivered: number
  status: MetaCreativeStatus
}

export type MetaDailyTrendPoint = {
  dayLabel: string
  spendUsd: number
  orders: number
  delivered: number
}

export type MetaAccountHealth = "healthy" | "warning" | "restricted"

export type MetaAccountLimits = {
  accountName: string
  adAccountId: string
  accountHealth: MetaAccountHealth
  paymentCardLast4: string
  dailySpendLimitUsd: number
  monthlySpendLimitUsd: number
  currentDailySpendUsd: number
  currentMonthlySpendUsd: number
  maxActiveCampaigns: number
  activeCampaigns: number
  alertsEnabled: boolean
  spendCapWarningPercent: number
  highReturnRateAlertPercent: number
  highRealCpaAlertBdt: number
}

export type MetaExpenseCategory = "ads_spend" | "boost" | "creative"

export type MetaExpenseStatus = "pending" | "synced"

export type MetaExpenseEntry = {
  id: string
  date: string
  campaignName: string
  description: string
  amountUsd: number
  category: MetaExpenseCategory
  status: MetaExpenseStatus
}

export type MetaSyncFrequency = "hourly" | "every_6_hours" | "manual"

export type MetaAttributionWindow = "7d_click_1d_view" | "1d_click"

export type MetaAdsSettings = {
  accountName: string
  adAccountId: string
  pixelId: string
  usdRate: number
  targetRealCpaBdt: number
  syncFrequency: MetaSyncFrequency
  attributionWindow: MetaAttributionWindow
}

export const META_AD_TABS: { key: MetaAdsTab; label: string }[] = [
  { key: "summary", label: "Summary" },
  { key: "performance", label: "Ad Performance" },
  { key: "creatives", label: "Ad Creatives" },
  { key: "limits", label: "Account Limits" },
  { key: "expenses", label: "Expenses" },
  { key: "settings", label: "Settings" },
]

export const DEFAULT_USD_RATE = 122

function safeNumber(value: number): number {
  return Number.isFinite(value) ? value : 0
}

export function formatUsd(usd: number): string {
  return `$${safeNumber(usd).toFixed(2)}`
}

export function formatBdt(bdt: number): string {
  return `৳${Math.round(safeNumber(bdt)).toLocaleString("en-US")}`
}

export function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(date.getTime())) return isoDate
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export function usdToBdt(usd: number, usdRate: number): number {
  return safeNumber(usd) * safeNumber(usdRate)
}

export function calcRealCpaBdt(
  spendUsd: number,
  delivered: number,
  usdRate: number,
): number | null {
  const safeDelivered = safeNumber(delivered)
  if (safeDelivered <= 0) return null
  return usdToBdt(spendUsd, usdRate) / safeDelivered
}

export function calcDeliveryRate(orders: number, delivered: number): number {
  const safeOrders = safeNumber(orders)
  if (safeOrders <= 0) return 0
  return (safeNumber(delivered) / safeOrders) * 100
}

export function calcReturnRate(orders: number, returned: number): number {
  const safeOrders = safeNumber(orders)
  if (safeOrders <= 0) return 0
  return (safeNumber(returned) / safeOrders) * 100
}

export function calcRoas(
  revenueBdt: number,
  spendUsd: number,
  usdRate: number,
): number | null {
  const spendBdt = usdToBdt(spendUsd, usdRate)
  if (spendBdt <= 0) return null
  return safeNumber(revenueBdt) / spendBdt
}

export const DEFAULT_META_ADS_SETTINGS: MetaAdsSettings = {
  accountName: "DZKOM Demo Shop",
  adAccountId: "act_1234567890",
  pixelId: "9876543210",
  usdRate: DEFAULT_USD_RATE,
  targetRealCpaBdt: 350,
  syncFrequency: "hourly",
  attributionWindow: "7d_click_1d_view",
}

export const DEFAULT_META_ACCOUNT_LIMITS: MetaAccountLimits = {
  accountName: "DZKOM Demo Shop",
  adAccountId: "act_1234567890",
  accountHealth: "healthy",
  paymentCardLast4: "4242",
  dailySpendLimitUsd: 200,
  monthlySpendLimitUsd: 5000,
  currentDailySpendUsd: 142.5,
  currentMonthlySpendUsd: 3380.75,
  maxActiveCampaigns: 8,
  activeCampaigns: 5,
  alertsEnabled: true,
  spendCapWarningPercent: 80,
  highReturnRateAlertPercent: 35,
  highRealCpaAlertBdt: 280,
}

export const META_EXPENSE_ENTRIES: MetaExpenseEntry[] = [
  {
    id: "exp_1",
    date: "2026-12-19",
    campaignName: "Cotton Panjabi – Prospecting",
    description: "Daily ad spend",
    amountUsd: 142.5,
    category: "ads_spend",
    status: "pending",
  },
  {
    id: "exp_2",
    date: "2026-12-19",
    campaignName: "Leather Wallet – Retargeting",
    description: "Daily ad spend",
    amountUsd: 98.2,
    category: "ads_spend",
    status: "pending",
  },
  {
    id: "exp_3",
    date: "2026-12-18",
    campaignName: "Casual Polo – Lookalike",
    description: "Post boost",
    amountUsd: 24,
    category: "boost",
    status: "synced",
  },
  {
    id: "exp_4",
    date: "2026-12-18",
    campaignName: "Kitchen Organizer – Interest",
    description: "Creative production",
    amountUsd: 18.5,
    category: "creative",
    status: "synced",
  },
]

export const META_CAMPAIGNS: MetaCampaignRow[] = [
  {
    id: "cmp_1",
    name: "Cotton Panjabi – Prospecting",
    objective: "Sales conversions",
    status: "active",
    verdict: "scale",
    spendUsd: 142.5,
    clicks: 3860,
    ctr: 2.8,
    orders: 96,
    delivered: 88,
    returned: 9,
    revenueBdt: 171000,
    recommendation:
      "Scale budget by 20% — delivery and ROAS are both above target.",
  },
  {
    id: "cmp_2",
    name: "Leather Wallet – Retargeting",
    objective: "Sales conversions",
    status: "active",
    verdict: "watch",
    spendUsd: 98.2,
    clicks: 2410,
    ctr: 2.1,
    orders: 64,
    delivered: 58,
    returned: 18,
    revenueBdt: 92000,
    recommendation:
      "High return rate — review COD confirmation notes before scaling.",
  },
  {
    id: "cmp_3",
    name: "Casual Polo – Lookalike",
    objective: "Sales conversions",
    status: "active",
    verdict: "scale",
    spendUsd: 76.4,
    clicks: 1980,
    ctr: 3.1,
    orders: 61,
    delivered: 57,
    returned: 4,
    revenueBdt: 105000,
    recommendation: "Best ROAS in the account — raise the daily cap gradually.",
  },
  {
    id: "cmp_4",
    name: "Kitchen Organizer – Interest",
    objective: "Sales conversions",
    status: "active",
    verdict: "watch",
    spendUsd: 64,
    clicks: 1520,
    ctr: 1.9,
    orders: 28,
    delivered: 24,
    returned: 3,
    revenueBdt: 43000,
    recommendation: "CPA is drifting up — watch delivery for two more days.",
  },
  {
    id: "cmp_5",
    name: "Winter Hoodie – Broad",
    objective: "Traffic",
    status: "paused",
    verdict: "pause",
    spendUsd: 118.75,
    clicks: 2980,
    ctr: 1.4,
    orders: 19,
    delivered: 16,
    returned: 5,
    revenueBdt: 32000,
    recommendation:
      "Real CPA is far above target — keep paused until the creative refresh.",
  },
  {
    id: "cmp_6",
    name: "Cotton Panjabi – Retargeting",
    objective: "Sales conversions",
    status: "active",
    verdict: "watch",
    spendUsd: 52.3,
    clicks: 1310,
    ctr: 2.6,
    orders: 33,
    delivered: 30,
    returned: 4,
    revenueBdt: 56000,
    recommendation: "Stable CPA — hold spend and test a new hook.",
  },
]

export const META_DAILY_TRENDS: MetaDailyTrendPoint[] = [
  { dayLabel: "Mon", spendUsd: 78.2, orders: 42, delivered: 38 },
  { dayLabel: "Tue", spendUsd: 84.6, orders: 45, delivered: 41 },
  { dayLabel: "Wed", spendUsd: 92.4, orders: 49, delivered: 44 },
  { dayLabel: "Thu", spendUsd: 76.8, orders: 41, delivered: 37 },
  { dayLabel: "Fri", spendUsd: 88.5, orders: 47, delivered: 43 },
  { dayLabel: "Sat", spendUsd: 71.3, orders: 39, delivered: 35 },
  { dayLabel: "Sun", spendUsd: 60.3, orders: 38, delivered: 35 },
]

export const META_CREATIVES: MetaCreativeRow[] = [
  {
    id: "cr_1",
    title: "Panjabi Weekend Offer",
    format: "Image 1:1",
    campaignName: "Cotton Panjabi – Prospecting",
    hook: "Look sharp this weekend without stretching your budget.",
    spendUsd: 42.5,
    ctr: 3.4,
    orders: 31,
    delivered: 29,
    status: "winner",
  },
  {
    id: "cr_2",
    title: "Wallet Slim Profile Reel",
    format: "Reel 9:16",
    campaignName: "Leather Wallet – Retargeting",
    hook: "Slip it into your pocket and forget it is there.",
    spendUsd: 33.8,
    ctr: 2.2,
    orders: 19,
    delivered: 16,
    status: "fatigue",
  },
  {
    id: "cr_3",
    title: "Polo Fabric Close-up",
    format: "Reel 9:16",
    campaignName: "Casual Polo – Lookalike",
    hook: "Feel the weave before you choose the colour.",
    spendUsd: 28.4,
    ctr: 4.1,
    orders: 24,
    delivered: 22,
    status: "winner",
  },
  {
    id: "cr_4",
    title: "Organizer Before and After",
    format: "Carousel",
    campaignName: "Kitchen Organizer – Interest",
    hook: "From a cluttered counter to a calm kitchen in one afternoon.",
    spendUsd: 21.6,
    ctr: 2.4,
    orders: 11,
    delivered: 10,
    status: "fresh",
  },
  {
    id: "cr_5",
    title: "Hoodie Winter Drop",
    format: "Image 1:1",
    campaignName: "Winter Hoodie – Broad",
    hook: "Layer up for the first cold morning.",
    spendUsd: 44.2,
    ctr: 1.3,
    orders: 7,
    delivered: 6,
    status: "fatigue",
  },
  {
    id: "cr_6",
    title: "Panjabi Colour Grid",
    format: "Carousel",
    campaignName: "Cotton Panjabi – Retargeting",
    hook: "Six colours, one perfect fit.",
    spendUsd: 19.7,
    ctr: 3,
    orders: 14,
    delivered: 13,
    status: "winner",
  },
  {
    id: "cr_7",
    title: "Wallet Gift Set",
    format: "Image 1:1",
    campaignName: "Leather Wallet – Retargeting",
    hook: "A practical gift that gets used every day.",
    spendUsd: 17.9,
    ctr: 2.7,
    orders: 12,
    delivered: 11,
    status: "fresh",
  },
  {
    id: "cr_8",
    title: "Polo Combo Pack",
    format: "Carousel",
    campaignName: "Casual Polo – Lookalike",
    hook: "Two essentials, one simple decision.",
    spendUsd: 15.3,
    ctr: 2.9,
    orders: 13,
    delivered: 12,
    status: "fresh",
  },
]
