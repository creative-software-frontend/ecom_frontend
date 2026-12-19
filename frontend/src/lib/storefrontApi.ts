/**
 * Public storefront API client.
 *
 * Deliberately independent from the admin `api/client.ts`: these endpoints are
 * unauthenticated and must never pick up an admin session cookie or trigger
 * the admin 401 redirect logic. All prices returned here are display data;
 * the backend recomputes them at checkout.
 */

const API_BASE_PATH = "/api"

export const DELIVERY_AREAS = [
  "Inside Dhaka",
  "Sub-Dhaka",
  "Outside Dhaka",
] as const

export type DeliveryArea = (typeof DELIVERY_AREAS)[number]

export type PublicShop = {
  id: number
  name: string
  slug: string
}

export type PublicStore = {
  name: string
  tagline: string
  description: string
  logo: string | null
  contact: {
    phone: string
    phone_2: string
    whatsapp: string
    whatsapp_2: string
    email: string
    address: string
    google_maps_url: string
  }
  social: {
    facebook: string
    instagram: string
    youtube: string
    tiktok: string
  }
}

export type PublicBanner = {
  id: number
  imageUrl: string
  altText: string
  linkUrl: string
}

export type PublicStorefront = {
  announcement: {
    enabled: boolean
    marquee_text: string
    order_note: string
  }
  banners: PublicBanner[]
  brand_colors: {
    primary: string
    background: string
  }
}

export type PublicDelivery = {
  insideDhakaFee: number
  subDhakaFee: number
  outsideDhakaFee: number
  freeDeliveryAbove: number
}

export type PublicPageLink = {
  id: number
  title: string
  slug: string
}

/** Public tracking identifiers only — never credentials or test event codes. */
export type PublicMarketing = {
  fbPixelId: string | null
  ttPixelId: string | null
  gtmContainerId: string | null
}

export type PublicShopShell = {
  store: PublicStore
  storefront: PublicStorefront
  delivery: PublicDelivery
  marketing: PublicMarketing
  pages: PublicPageLink[]
}

export type PublicProductVariant = {
  id: number
  size: string | null
  color: string | null
  price: number
  stock: number
}

/** JSON columns are typed as `unknown` until a page normalizes them. */
export type PublicProduct = {
  id: number
  slug: string
  name: string
  brandName: string | null
  category: string | null
  subcategory: string | null
  badge: string | null
  shortDescription: string | null
  currentPrice: number
  regularPrice: number
  discountPercent: number
  inStock: boolean
  stockQuantity: number
  productType: string
  sizeOptions: unknown
  colorOptions: unknown
  isFeatured: boolean
  isFreeShipping: boolean
  maxOrderQty: number | null
  images: unknown
  orderFormConfig: unknown
  seo: unknown
  specifications: unknown
  variants: PublicProductVariant[]
}

export type PublicProductReview = {
  id: number
  name: string
  location: string | null
  rating: number
  comment: string
  createdAt: string
}

export type PublicProductDetail = PublicProduct & {
  description: string | null
  reviews: PublicProductReview[]
}

export type PublicCmsPage = {
  id: number
  title: string
  slug: string
  contentHtml: string | null
  language: string | null
  updatedAt: string
}

export type PublicLandingTemplate = "classic-cod" | "minimal-offer"

export type PublicLandingPage = {
  id: number
  title: string
  template: PublicLandingTemplate
  status: "draft" | "published"
  isPrimary: boolean
  config: unknown
  productId: number | null
}

export type StorefrontResponse = PublicShopShell & {
  shop: PublicShop
  products: PublicProduct[]
}

export type StorefrontProductResponse = PublicShopShell & {
  shop: PublicShop
  product: PublicProductDetail
}

export type StorefrontPageResponse = PublicShopShell & {
  shop: PublicShop
  page: PublicCmsPage
}

export type StorefrontLandingResponse = PublicShopShell & {
  shop: PublicShop
  landingPage: PublicLandingPage
  product: PublicProductDetail
}

export type PublicOrderItem = {
  productId: number
  quantity: number
}

export type PublicCouponPayload = {
  couponCode: string
  items: PublicOrderItem[]
}

export type PublicCouponResult = {
  code: string
  discountType: string
  discountValue: number
  discountAmount: number
  subtotal: number
}

export type PublicOrderPayload = {
  customerName: string
  customerPhone: string
  customerAddress: string
  notes?: string | null
  deliveryArea: DeliveryArea
  items: PublicOrderItem[]
  couponCode?: string | null
  landingPageId?: number | null
}

export type PublicOrder = {
  id: number
  orderNumber: string
  customerName: string
  customerPhone: string
  deliveryArea: string
  subtotal: number
  deliveryCharge: number
  discount: number
  total: number
  status: string
  paymentStatus: string
  paymentMethod: string
  source: string
  shopId: number
}

export class StorefrontApiError extends Error {
  readonly status: number
  readonly fieldErrors?: Record<string, string>

  constructor(
    status: number,
    message: string,
    fieldErrors?: Record<string, string>
  ) {
    super(message)
    this.name = "StorefrontApiError"
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function readMessage(payload: Record<string, unknown> | null): string | null {
  const message = payload?.message
  return typeof message === "string" && message.trim() ? message : null
}

function readFieldErrors(errors: unknown): Record<string, string> | undefined {
  if (!isRecord(errors)) return undefined
  const fieldErrors: Record<string, string> = {}
  for (const [field, message] of Object.entries(errors)) {
    if (typeof message === "string") fieldErrors[field] = message
  }
  return Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined
}

async function request<T>(
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal } = {}
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_PATH}${path}`, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: "same-origin",
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error
    throw new StorefrontApiError(0, "সার্ভারের সাথে যোগাযোগ করা যাচ্ছে না।")
  }

  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  const envelope = isRecord(payload) ? payload : null

  if (!response.ok) {
    throw new StorefrontApiError(
      response.status,
      readMessage(envelope) ?? "অনুরোধটি সম্পন্ন করা যায়নি।",
      readFieldErrors(envelope?.errors)
    )
  }

  if (!envelope || envelope.success !== true || !("data" in envelope)) {
    throw new StorefrontApiError(
      response.status,
      readMessage(envelope) ?? "সার্ভার থেকে অবৈধ রেসপন্স পাওয়া গেছে।",
      readFieldErrors(envelope?.errors)
    )
  }

  return envelope.data as T
}

/** Public storefront URLs are keyed by slug — never by the numeric shop ID. */
function encodeShopSlug(shopSlug: string): string {
  return encodeURIComponent(shopSlug.trim().toLowerCase())
}

export function getStorefront(
  shopSlug: string,
  signal?: AbortSignal
): Promise<StorefrontResponse> {
  return request<StorefrontResponse>(
    `/storefront/${encodeShopSlug(shopSlug)}`,
    { signal }
  )
}

export function getStorefrontProduct(
  shopSlug: string,
  productSlug: string,
  signal?: AbortSignal
): Promise<StorefrontProductResponse> {
  return request<StorefrontProductResponse>(
    `/storefront/${encodeShopSlug(shopSlug)}/products/${encodeURIComponent(productSlug)}`,
    { signal }
  )
}

export function getStorefrontPage(
  shopSlug: string,
  pageSlug: string,
  signal?: AbortSignal
): Promise<StorefrontPageResponse> {
  return request<StorefrontPageResponse>(
    `/storefront/${encodeShopSlug(shopSlug)}/pages/${encodeURIComponent(pageSlug)}`,
    { signal }
  )
}

export function getStorefrontLanding(
  shopSlug: string,
  signal?: AbortSignal
): Promise<StorefrontLandingResponse> {
  return request<StorefrontLandingResponse>(
    `/storefront/${encodeShopSlug(shopSlug)}/landing`,
    { signal }
  )
}

export function getStorefrontLandingById(
  shopSlug: string,
  landingId: number | string,
  signal?: AbortSignal
): Promise<StorefrontLandingResponse> {
  return request<StorefrontLandingResponse>(
    `/storefront/${encodeShopSlug(shopSlug)}/landing/${encodeURIComponent(String(landingId))}`,
    { signal }
  )
}

export function validatePublicCoupon(
  payload: PublicCouponPayload
): Promise<PublicCouponResult> {
  return request<PublicCouponResult>("/orders/validate-coupon", {
    method: "POST",
    body: payload,
  })
}

export function placePublicOrder(
  payload: PublicOrderPayload
): Promise<PublicOrder> {
  return request<PublicOrder>("/orders", {
    method: "POST",
    body: payload,
  })
}

/** JSON `images` columns are arrays of URLs in the storefront schema. */
export function productImages(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
}

type SpecificationRow = { key: string; value: string }

function isSpecificationRow(value: unknown): value is SpecificationRow {
  return (
    isRecord(value) &&
    typeof value.key === "string" &&
    typeof value.value === "string"
  )
}

/** JSON `specifications` columns are `{ key, value }` rows. */
export function productSpecifications(value: unknown): SpecificationRow[] {
  if (!Array.isArray(value)) return []
  return value.filter(isSpecificationRow).map((row) => ({
    key: row.key,
    value: row.value,
  }))
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError"
}
