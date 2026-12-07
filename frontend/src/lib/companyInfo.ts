import { APP_NAME } from "@/lib/appConfig"

/**
 * Platform company information — shared by the public homepage, shop
 * support pages and the admin shell. Always fetches the public endpoint
 * directly (never the admin API client) so it cannot trigger admin auth
 * redirects on unauthenticated routes.
 */
export type CompanyInfo = {
  companyName: string
  tagline: string
  logoUrl: string | null
  hotline: string
  whatsappNumber: string
  supportHours: string
  supportEmail: string
  officeAddress: string
  facebookUrl: string | null
  xUrl: string | null
  linkedinUrl: string | null
  instagramUrl: string | null
  youtubeUrl: string | null
  copyrightText: string | null
}

export const DEFAULT_COMPANY_INFO: CompanyInfo = {
  companyName: APP_NAME,
  tagline: "Smart Order Management",
  logoUrl: null,
  hotline: "01891614300",
  whatsappNumber: "8801891614300",
  supportHours: "9 AM – 10 PM",
  supportEmail: "hello@dzkom.com",
  officeAddress: "Level 5, Gulshan Avenue, Dhaka 1212, Bangladesh",
  facebookUrl: null,
  xUrl: null,
  linkedinUrl: null,
  instagramUrl: null,
  youtubeUrl: null,
  copyrightText: null,
}

type CompanyInfoListener = () => void

let cachedCompanyInfo: CompanyInfo = DEFAULT_COMPANY_INFO
let hasLoaded = false
let version = 0
let pendingRequest: Promise<CompanyInfo> | null = null
const listeners = new Set<CompanyInfoListener>()

function emitChange() {
  for (const listener of listeners) listener()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null
}

function parseCompanyInfo(payload: unknown): CompanyInfo | null {
  if (!isRecord(payload) || payload.success !== true) return null
  if (!isRecord(payload.data)) return null

  const data = payload.data
  return {
    companyName: asString(data.companyName, DEFAULT_COMPANY_INFO.companyName),
    tagline: asString(data.tagline, DEFAULT_COMPANY_INFO.tagline),
    logoUrl: asNullableString(data.logoUrl),
    hotline: asString(data.hotline, DEFAULT_COMPANY_INFO.hotline),
    whatsappNumber: asString(
      data.whatsappNumber,
      DEFAULT_COMPANY_INFO.whatsappNumber
    ),
    supportHours: asString(
      data.supportHours,
      DEFAULT_COMPANY_INFO.supportHours
    ),
    supportEmail: asString(
      data.supportEmail,
      DEFAULT_COMPANY_INFO.supportEmail
    ),
    officeAddress: asString(
      data.officeAddress,
      DEFAULT_COMPANY_INFO.officeAddress
    ),
    facebookUrl: asNullableString(data.facebookUrl),
    xUrl: asNullableString(data.xUrl),
    linkedinUrl: asNullableString(data.linkedinUrl),
    instagramUrl: asNullableString(data.instagramUrl),
    youtubeUrl: asNullableString(data.youtubeUrl),
    copyrightText: asNullableString(data.copyrightText),
  }
}

/**
 * Turn a local/foreign WhatsApp number into a wa.me URL.
 * Handles 018..., +880 18..., 88018... and formatted variants.
 */
export function buildWhatsAppUrl(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  if (!digits) return "https://wa.me/"
  const international = digits.startsWith("880")
    ? digits
    : digits.startsWith("0")
      ? `88${digits}`
      : digits
  return `https://wa.me/${international}`
}

export function getCompanyInfoSnapshot(): CompanyInfo {
  return cachedCompanyInfo
}

export function subscribeCompanyInfo(listener: CompanyInfoListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Invalidate the module cache so every mounted hook refetches. */
export function invalidateCompanyInfo(): void {
  version += 1
  hasLoaded = false
  pendingRequest = null
  emitChange()
}

/** Monotonic invalidation counter — lets hooks react to a global refresh. */
export function getCompanyInfoVersion(): number {
  return version
}

/** Fetch the public company info once and update the shared cache. */
export function fetchPublicCompanyInfo(signal?: AbortSignal): Promise<CompanyInfo> {
  if (pendingRequest) return pendingRequest

  pendingRequest = fetch("/api/public/company-info", {
    headers: { Accept: "application/json" },
    credentials: "same-origin",
    signal,
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Company info request failed (${response.status})`)
      }
      const payload: unknown = await response.json()
      const parsed = parseCompanyInfo(payload)
      if (!parsed) throw new Error("Invalid company info response")
      cachedCompanyInfo = parsed
      hasLoaded = true
      emitChange()
      return parsed
    })
    .finally(() => {
      pendingRequest = null
    })

  return pendingRequest
}

export function hasCompanyInfoLoaded(): boolean {
  return hasLoaded
}
