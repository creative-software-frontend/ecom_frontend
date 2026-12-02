import type { PublicMarketing } from "@/lib/storefrontApi"

type TrackingItem = {
  productId: number
  name?: string
  price?: number
  quantity: number
}

type ProductViewInput = {
  productId: number
  name: string
  price: number
}

type PurchaseInput = {
  orderNumber: string
  value: number
  items: readonly TrackingItem[]
}

type FbqFunction = {
  (...args: unknown[]): void
  callMethod?: (...args: unknown[]) => void
  queue: unknown[][]
  loaded: boolean
  version: string
  push: (...args: unknown[]) => void
}

type TtqFunction = {
  track: (event: string, params?: Record<string, unknown>, options?: Record<string, unknown>) => void
  page: () => void
  load: (pixelId: string) => void
  _t?: Record<string, number>
  _i?: Record<string, unknown[]>
  methods?: string[]
}

declare global {
  interface Window {
    fbq?: FbqFunction
    _fbq?: FbqFunction
    ttq?: TtqFunction
    dataLayer?: unknown[]
  }
}

const injectedIds = new Set<string>()
const initializedFbPixels = new Set<string>()
const initializedTtPixels = new Set<string>()
const initializedGtmContainers = new Set<string>()

const FB_PIXEL_ID_RE = /^\d{5,30}$/
const TT_PIXEL_ID_RE = /^[A-Za-z0-9_-]{4,40}$/
const GTM_CONTAINER_ID_RE = /^GTM-[A-Z0-9]{1,15}$/

function isValidFbPixelId(value: string | null | undefined): value is string {
  return typeof value === "string" && FB_PIXEL_ID_RE.test(value)
}

function isValidTtPixelId(value: string | null | undefined): value is string {
  return typeof value === "string" && TT_PIXEL_ID_RE.test(value)
}

function isValidGtmContainerId(value: string | null | undefined): value is string {
  return typeof value === "string" && GTM_CONTAINER_ID_RE.test(value)
}

function hasScript(attr: string, value: string): boolean {
  return document.querySelector(`script[${attr}="${value}"]`) !== null
}

function injectScript(src: string, attr: string, value: string): void {
  const key = `${attr}:${value}`
  if (injectedIds.has(key) || hasScript(attr, value)) {
    injectedIds.add(key)
    return
  }
  const script = document.createElement("script")
  script.async = true
  script.src = src
  script.setAttribute(attr, value)
  document.head.appendChild(script)
  injectedIds.add(key)
}

function ensureFbq(): void {
  if (window.fbq) return
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) {
      fbq.callMethod(...args)
    } else {
      fbq.queue.push(args)
    }
  } as unknown as FbqFunction
  fbq.push = fbq
  fbq.loaded = true
  fbq.version = "2.0"
  fbq.queue = []
  window.fbq = fbq
  window._fbq = fbq
}

function ensureTtq(): void {
  if (window.ttq) return
  const queue: unknown[][] = []
  const enqueue = (entry: unknown[]) => {
    queue.push(entry)
  }
  const ttq: TtqFunction = {
    load: (pixelId: string) => enqueue(["load", pixelId]),
    page: () => enqueue(["page"]),
    track: (
      event: string,
      params?: Record<string, unknown>,
      options?: Record<string, unknown>,
    ) => {
      const entry: unknown[] = ["track", event]
      if (params) entry.push(params)
      if (options) entry.push(options)
      enqueue(entry)
    },
  }
  window.ttq = ttq
  Object.defineProperty(ttq, "_q", {
    value: queue,
    configurable: true,
  })
}

function ensureDataLayer(): unknown[] {
  window.dataLayer ??= []
  return window.dataLayer
}

function initMetaPixel(pixelId: string): void {
  if (!isValidFbPixelId(pixelId) || initializedFbPixels.has(pixelId)) return
  ensureFbq()
  injectScript(
    "https://connect.facebook.net/en_US/fbevents.js",
    "data-pz-fb-pixel",
    pixelId,
  )
  window.fbq?.("init", pixelId)
  window.fbq?.("track", "PageView")
  initializedFbPixels.add(pixelId)
}

function initTikTokPixel(pixelId: string): void {
  if (!isValidTtPixelId(pixelId) || initializedTtPixels.has(pixelId)) return
  ensureTtq()
  injectScript(
    "https://analytics.tiktok.com/i18n/pixel/events.js",
    "data-pz-tt-pixel",
    pixelId,
  )
  window.ttq?.load(pixelId)
  window.ttq?.page()
  initializedTtPixels.add(pixelId)
}

function initGtm(containerId: string): void {
  if (!isValidGtmContainerId(containerId) || initializedGtmContainers.has(containerId)) return
  const dataLayer = ensureDataLayer()
  dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" })
  injectScript(
    `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(containerId)}`,
    "data-pz-gtm",
    containerId,
  )
  initializedGtmContainers.add(containerId)
}

export function initStorefrontTracking(marketing?: PublicMarketing | null): void {
  if (!marketing) return
  if (isValidFbPixelId(marketing.fbPixelId)) initMetaPixel(marketing.fbPixelId)
  if (isValidTtPixelId(marketing.ttPixelId)) initTikTokPixel(marketing.ttPixelId)
  if (isValidGtmContainerId(marketing.gtmContainerId)) initGtm(marketing.gtmContainerId)
}

export function trackProductView(
  marketing: PublicMarketing | null | undefined,
  input: ProductViewInput,
): void {
  if (!marketing) return

  if (isValidFbPixelId(marketing.fbPixelId)) {
    initMetaPixel(marketing.fbPixelId)
    window.fbq?.("track", "ViewContent", {
      content_ids: [String(input.productId)],
      content_name: input.name,
      content_type: "product",
      currency: "BDT",
      value: input.price,
    })
  }

  if (isValidTtPixelId(marketing.ttPixelId)) {
    initTikTokPixel(marketing.ttPixelId)
    window.ttq?.track("ViewContent", {
      content_id: String(input.productId),
      content_name: input.name,
      content_type: "product",
      currency: "BDT",
      value: input.price,
    })
  }

  if (isValidGtmContainerId(marketing.gtmContainerId)) {
    initGtm(marketing.gtmContainerId)
    ensureDataLayer().push({
      event: "view_item",
      ecommerce: {
        currency: "BDT",
        value: input.price,
        items: [
          {
            item_id: String(input.productId),
            item_name: input.name,
            price: input.price,
          },
        ],
      },
    })
  }
}

export function trackPurchase(
  marketing: PublicMarketing | null | undefined,
  input: PurchaseInput,
): void {
  if (!marketing) return

  if (isValidFbPixelId(marketing.fbPixelId)) {
    initMetaPixel(marketing.fbPixelId)
    window.fbq?.(
      "track",
      "Purchase",
      {
        currency: "BDT",
        value: input.value,
        content_ids: input.items.map((item) => String(item.productId)),
        content_type: "product",
        num_items: input.items.reduce((sum, item) => sum + item.quantity, 0),
        order_id: input.orderNumber,
      },
      { eventID: input.orderNumber },
    )
  }

  if (isValidTtPixelId(marketing.ttPixelId)) {
    initTikTokPixel(marketing.ttPixelId)
    window.ttq?.track(
      "CompletePayment",
      {
        currency: "BDT",
        value: input.value,
        order_id: input.orderNumber,
        contents: input.items.map((item) => ({
          content_id: String(item.productId),
          quantity: item.quantity,
          ...(item.price !== undefined ? { price: item.price } : {}),
        })),
      },
      { event_id: input.orderNumber },
    )
  }

  if (isValidGtmContainerId(marketing.gtmContainerId)) {
    initGtm(marketing.gtmContainerId)
    ensureDataLayer().push({
      event: "purchase",
      ecommerce: {
        transaction_id: input.orderNumber,
        currency: "BDT",
        value: input.value,
        items: input.items.map((item) => ({
          item_id: String(item.productId),
          quantity: item.quantity,
          ...(item.price !== undefined ? { price: item.price } : {}),
          ...(item.name ? { item_name: item.name } : {}),
        })),
      },
    })
  }
}
