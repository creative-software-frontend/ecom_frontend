import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { useQueries } from "@tanstack/react-query"
import JsBarcode from "jsbarcode"
import QRCode from "qrcode"
import { ArrowLeft, Printer, Store, Tag } from "lucide-react"
import { useCompanyInfo } from "@/hooks/useCompanyInfo"
import { ordersApi, orderQueryKeys } from "../api/ordersApi"
import type { OrderDetail } from "../types/order"
import { formatOrderDate, formatTaka } from "../lib/orderStatus"
import { useAuth } from "../auth/AuthProvider"
import { can } from "../lib/permissions"
import { useStoreSettingsQuery } from "../hooks/useSettingsQuery"

type ApiLike = {
  get(id: number | string, signal?: AbortSignal): Promise<OrderDetail>
}
type QueryKeysLike = {
  detail(id: number | string): readonly unknown[]
}

export type InvoicePrintPageProps = {
  api?: ApiLike
  queryKeys?: QueryKeysLike
}

type InvoiceSize = "A4" | "A5" | "3in" | "3x3" | "2x3"
type InvoiceMode = "invoice" | "label"

type SizeOption = {
  key: InvoiceSize
  label: string
}

type SizeConfig = {
  width: string
  height?: string
  pageSize: string
  pageMargin: string
}

type PrintShop = {
  id: number
  name: string
  slug: string
  status: string
}

/** Store profile used on the printed sheets (empty for super admins). */
type StoreProfile = {
  name: string
  logo: string | null
  phone: string | null
  address: string | null
}

type SheetProps = {
  order: OrderDetail
  shop: PrintShop | null
  store: StoreProfile | null
  platformName: string
  pageBreak: boolean
}

/* ── Toolbar options (exact size sets per mode) ── */
const INVOICE_SIZES: readonly SizeOption[] = [
  { key: "A4", label: "A4" },
  { key: "A5", label: "A5" },
  { key: "3in", label: "3in" },
]

const LABEL_SIZES: readonly SizeOption[] = [
  { key: "3x3", label: "3 × 3 in" },
  { key: "2x3", label: "2 × 3 in" },
]

const SIZE_CONFIG: Record<InvoiceSize, SizeConfig> = {
  A4: {
    width: "210mm",
    pageSize: "210mm 297mm",
    pageMargin: "6mm",
  },
  A5: {
    width: "148mm",
    pageSize: "148mm 210mm",
    pageMargin: "5mm",
  },
  "3in": {
    width: "76.2mm",
    pageSize: "76.2mm 150mm",
    pageMargin: "0",
  },
  "3x3": {
    width: "76.2mm",
    height: "76.2mm",
    pageSize: "76.2mm 76.2mm",
    pageMargin: "0",
  },
  "2x3": {
    width: "50.8mm",
    height: "76.2mm",
    pageSize: "50.8mm 76.2mm",
    pageMargin: "0",
  },
}

const SHEET_SIZE_CLASS: Record<InvoiceSize, string> = {
  A4: "",
  A5: "",
  "3in": "print-sheet--thermal-3in",
  "3x3": "print-sheet--label-3x3",
  "2x3": "print-sheet--label-2x3",
}

/* ============================================================
   Small helpers
   ============================================================ */

function getPrintCodeValue(order: OrderDetail): string {
  const latestShipment = order.shipments?.[0]
  return latestShipment?.trackingCode?.trim() || order.orderNumber
}

function getTracking(order: OrderDetail): string | null {
  const latestShipment = order.shipments?.[0]
  return (
    latestShipment?.trackingCode?.trim() ||
    latestShipment?.consignmentId?.trim() ||
    null
  )
}

function getDueAmount(order: OrderDetail): number {
  return order.dueAmount ?? Math.max(0, order.total - (order.advance ?? 0))
}

/** Courier slug -> display label. Only real order/courier data is shown. */
function humanizeCourier(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

function getAreaText(order: OrderDetail): string {
  return order.deliveryArea?.trim() || humanizeCourier(order.courier) || "—"
}

function getShopName(
  order: OrderDetail,
  shop: PrintShop | null,
  store: StoreProfile | null
): string {
  return store?.name || shop?.name || order.shopName || "Your Shop"
}

function getItemSummary(order: OrderDetail): string {
  const firstItem = order.items[0]
  if (!firstItem) return "No items"
  const firstLabel = `${firstItem.product.name} (${firstItem.quantity}×${formatTaka(firstItem.unitPrice)})`
  return order.items.length > 1
    ? `${firstLabel} +${order.items.length - 1} more`
    : firstLabel
}

function sheetClassName(sizeKey: InvoiceSize, pageBreak: boolean): string {
  return [
    "print-sheet mx-auto bg-white shadow-md",
    SHEET_SIZE_CLASS[sizeKey],
    pageBreak ? "print:break-after-page" : "",
  ]
    .filter(Boolean)
    .join(" ")
}

/* ============================================================
   Barcode (CODE128) — genuine #111827 ink for scanner contrast
   ============================================================ */

function BarcodeSvg({
  value,
  height = 40,
  barWidth = 1.2,
  maxHeight,
  className,
}: {
  value: string
  height?: number
  barWidth?: number
  maxHeight?: string
  className?: string
}) {
  const svgRef = useRef<SVGSVGElement | null>(null)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    if (!value) {
      svg.replaceChildren()
      return
    }
    try {
      JsBarcode(svg, value, {
        format: "CODE128",
        displayValue: false,
        margin: 0,
        lineColor: "#111827",
        background: "transparent",
        width: barWidth,
        height,
      })

      // JsBarcode emits a fixed pixel size that can be wider than the sheet.
      // Convert it to a scalable viewBox so it shrinks instead of clipping.
      const renderedWidth = Number.parseFloat(svg.getAttribute("width") ?? "")
      const renderedHeight = Number.parseFloat(svg.getAttribute("height") ?? "")
      if (
        Number.isFinite(renderedWidth) &&
        renderedWidth > 0 &&
        Number.isFinite(renderedHeight) &&
        renderedHeight > 0
      ) {
        svg.setAttribute("viewBox", `0 0 ${renderedWidth} ${renderedHeight}`)
      }
      if (svg.getAttribute("viewBox")) {
        svg.setAttribute("preserveAspectRatio", "xMidYMid meet")
        svg.removeAttribute("width")
        svg.removeAttribute("height")
      }
    } catch {
      svg.replaceChildren()
    }
  }, [barWidth, height, value])

  if (!value) return null
  return (
    <svg
      ref={svgRef}
      className={className}
      style={{
        display: "block",
        width: "100%",
        maxWidth: "100%",
        height: "auto",
        maxHeight,
      }}
      aria-label={`Barcode ${value}`}
      role="img"
    />
  )
}

/* ============================================================
   QR code image — #111827 modules on #FFFFFF for scanner contrast
   ============================================================ */

function QrCodeImage({
  value,
  size = 72,
  className,
}: {
  value: string
  size?: number
  className?: string
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  const [renderedFor, setRenderedFor] = useState<{
    value: string
    size: number
  } | null>(null)

  useEffect(() => {
    let active = true
    if (!value) {
      return () => {
        active = false
      }
    }

    void QRCode.toDataURL(value, {
      type: "image/png",
      margin: 0,
      width: size,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) {
          setDataUrl(url)
          setRenderedFor({ value, size })
        }
      })
      .catch(() => {
        if (active) {
          setDataUrl(null)
          setRenderedFor({ value, size })
        }
      })

    return () => {
      active = false
    }
  }, [size, value])

  const isCurrent = renderedFor?.value === value && renderedFor.size === size
  if (!value || !isCurrent || !dataUrl) return null
  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={`QR code ${value}`}
      className={className}
    />
  )
}

/* ============================================================
   Shared print primitives
   ============================================================ */

function InvoiceMetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-end gap-2">
      <span className="shrink-0 text-[9px] font-medium tracking-wide text-(--text-muted) uppercase">
        {label}
      </span>
      <span className="max-w-[54mm] truncate font-semibold text-gray-800 tabular-nums">
        {value}
      </span>
    </div>
  )
}

function ThermalMetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-[7.5px]">
      <span className="shrink-0 font-medium tracking-wide text-(--text-muted) uppercase">
        {label}
      </span>
      <span className="min-w-0 truncate text-right font-semibold text-gray-800 tabular-nums">
        {value}
      </span>
    </div>
  )
}

function AmountRow({
  label,
  value,
  dense = false,
}: {
  label: string
  value: string
  dense?: boolean
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 ${dense ? "text-[7.5px]" : "text-[10px]"} text-(--text-muted)`}
    >
      <span className="tracking-wide uppercase">{label}</span>
      <span className="shrink-0 font-medium text-gray-800 tabular-nums">
        {value}
      </span>
    </div>
  )
}

function LabelInfoRow({
  label,
  value,
  dense,
}: {
  label: string
  value: string
  dense: boolean
}) {
  return (
    <div className="flex items-baseline gap-[1.2mm]">
      <span
        className={`${dense ? "w-[8mm] text-[4.5px]" : "w-[9.5mm] text-[5px]"} shrink-0 font-semibold tracking-wide text-(--text-muted) uppercase`}
      >
        {label}
      </span>
      <span
        className={`min-w-0 flex-1 truncate font-semibold text-gray-900 ${dense ? "text-[5.5px]" : "text-[6.5px]"}`}
      >
        {value}
      </span>
    </div>
  )
}

function LabelRow({
  label,
  value,
  dense,
  lines = 2,
  italic = false,
  valueClassName,
}: {
  label: string
  value: string
  dense: boolean
  lines?: 1 | 2
  italic?: boolean
  valueClassName?: string
}) {
  return (
    <div className="flex items-start gap-[1.2mm]">
      <span
        className={`${dense ? "w-[8mm] text-[4.5px]" : "w-[9.5mm] text-[5px]"} shrink-0 pt-px font-semibold tracking-wide text-(--text-muted) uppercase`}
      >
        {label}
      </span>
      <span
        className={`min-w-0 flex-1 leading-tight ${
          dense ? "text-[5.5px]" : "text-[6.5px]"
        } ${lines === 1 ? "line-clamp-1" : "line-clamp-2"} ${
          italic ? "italic" : ""
        } ${valueClassName ?? ""}`}
      >
        {value}
      </span>
    </div>
  )
}

/* ============================================================
   Page
   ============================================================ */

export default function InvoicePrintPage({
  api = ordersApi,
  queryKeys = orderQueryKeys,
}: InvoicePrintPageProps = {}) {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { state } = useAuth()
  const { data: companyInfo } = useCompanyInfo()

  const user = state.status === "authenticated" ? state.user : null
  const shop = user?.shop ?? null

  const [mode, setMode] = useState<InvoiceMode>("invoice")
  const [size, setSize] = useState<InvoiceSize>("A4")
  const [printedAt] = useState(() =>
    formatOrderDate(new Date().toISOString())
  )

  // Store settings are shop-scoped. Super admins (and roles without
  // `settings:read`) must never call /api/shop/settings/store — it returns 403.
  const canReadStoreSettings = Boolean(
    user &&
      user.role !== "super_admin" &&
      user.shopId &&
      can(user, "settings", "read")
  )
  const storeSettings = useStoreSettingsQuery(canReadStoreSettings)

  const store = useMemo<StoreProfile | null>(() => {
    // Never surface cached store settings for shop-less (super admin) sessions.
    if (!canReadStoreSettings) return null
    const data = storeSettings.data
    if (!data) return null
    return {
      name: data.name.trim(),
      logo: data.logo,
      phone: data.contact.phone.trim() || data.contact.phone_2.trim() || null,
      address: data.contact.address.trim() || null,
    }
  }, [canReadStoreSettings, storeSettings.data])

  const platformName = companyInfo.companyName || "DZKOM"

  // Parse comma-separated order IDs from URL ?ids=1,2,3
  const rawIds = searchParams.get("ids") ?? ""
  const orderIds = rawIds
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)

  const results = useQueries({
    queries: orderIds.map((id) => ({
      queryKey: queryKeys.detail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.get(id, signal),
      staleTime: 60 * 1000,
    })),
  })

  const loading = results.some((result) => result.isPending)
  const orders = results.flatMap((result) =>
    result.status === "success" && result.data ? [result.data] : []
  )

  const { pageSize, pageMargin } = SIZE_CONFIG[size]
  const sizeOptions = mode === "invoice" ? INVOICE_SIZES : LABEL_SIZES

  function handleModeChange(nextMode: InvoiceMode) {
    setMode(nextMode)
    setSize(nextMode === "label" ? "3x3" : "A4")
  }

  function handlePrint() {
    window.print()
  }

  return (
    <div className="invoice-print-root min-h-screen bg-(--bg-app)">
      <style>{`
        @page {
          size: ${pageSize};
          margin: ${pageMargin};
        }

        @media print {
          *,
          *::before,
          *::after {
            box-sizing: border-box;
          }

          html,
          body {
            margin: 0;
            padding: 0;
            background: white;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          .invoice-print-root {
            min-height: 0 !important;
            background: white !important;
          }

          /* A4 / A5: fill the printable box so printer margins can never
             clip the right edge. @page already provides the margin. */
          .print-sheet {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            box-shadow: none !important;
            break-inside: avoid;
          }

          .print-sheet svg,
          .print-sheet img {
            max-width: 100% !important;
          }

          /* 3in thermal invoice (76.2 × 150mm) */
          .print-sheet--thermal-3in {
            width: 76.2mm !important;
            max-width: 76.2mm !important;
          }

          /* 3 × 3 in label — pinned so a single order never spills */
          .print-sheet--label-3x3 {
            width: 76.2mm !important;
            max-width: 76.2mm !important;
            height: 76.2mm !important;
            max-height: 76.2mm !important;
            overflow: hidden !important;
          }

          /* 2 × 3 in label — pinned so a single order never spills */
          .print-sheet--label-2x3 {
            width: 50.8mm !important;
            max-width: 50.8mm !important;
            height: 76.2mm !important;
            max-height: 76.2mm !important;
            overflow: hidden !important;
          }
        }
      `}</style>

      {/* ── Top Control Bar (hidden on print) ── */}
      <div className="sticky top-14 z-10 flex flex-wrap items-center gap-3 border-b border-(--border-light) bg-(--bg-surface) px-4 py-3 shadow-sm print:hidden">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex h-8 items-center gap-1 text-xs text-(--text-muted) transition-colors hover:text-primary"
        >
          <ArrowLeft className="size-3" /> Back to Order
        </button>

        {/* Mode toggle */}
        <button
          type="button"
          onClick={() =>
            handleModeChange(mode === "invoice" ? "label" : "invoice")
          }
          className="admin-template-button admin-template-button--secondary h-8 px-3"
        >
          <Tag className="size-3.5" />
          {mode === "invoice" ? "Label" : "Invoice"}
        </button>

        {/* Size selector — A4 / A5 / 3in in invoice mode, 3 × 3 in / 2 × 3 in
            in label mode. */}
        <div className="flex items-center overflow-hidden rounded-md border border-(--border-light)">
          {sizeOptions.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setSize(option.key)}
              aria-pressed={size === option.key}
              className={`h-8 px-3 text-xs font-medium transition-colors ${
                size === option.key
                  ? "bg-primary text-white"
                  : "bg-(--bg-surface) text-(--text-muted) hover:bg-(--bg-surface-hover)"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        <button
          type="button"
          onClick={handlePrint}
          className="admin-template-button admin-template-button--primary h-8 px-4"
        >
          <Printer className="size-3.5" />
          {mode === "invoice" ? "Print invoice" : "Print Label"}
        </button>
      </div>

      {/* ── Sheets ── */}
      <div className="flex flex-col items-center gap-6 py-8 print:block print:py-0">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-sm text-(--text-muted)">
            Loading invoices…
          </div>
        ) : orders.length === 0 ? (
          <div className="flex items-center justify-center py-20 text-sm text-(--text-muted)">
            No orders found.
          </div>
        ) : (
          orders.map((order, index) =>
            mode === "invoice" ? (
              <InvoiceSheet
                key={order.id}
                order={order}
                shop={shop}
                store={store}
                platformName={platformName}
                sizeKey={size}
                pageBreak={index < orders.length - 1}
              />
            ) : (
              <LabelSheet
                key={order.id}
                order={order}
                shop={shop}
                store={store}
                platformName={platformName}
                printedAt={printedAt}
                sizeKey={size}
                pageBreak={index < orders.length - 1}
              />
            )
          )
        )}
      </div>
    </div>
  )
}

/* ============================================================
   Invoice sheet — A4 / A5 / 3in thermal
   ============================================================ */

function InvoiceSheet({
  order,
  shop,
  store,
  platformName,
  sizeKey,
  pageBreak,
}: SheetProps & { sizeKey: InvoiceSize }) {
  const width = SIZE_CONFIG[sizeKey].width
  const isA4 = sizeKey === "A4"
  const isThermal = sizeKey === "3in"

  const codeValue = getPrintCodeValue(order)
  const dueAmount = getDueAmount(order)
  const tracking = getTracking(order)
  const shopName = getShopName(order, shop, store)
  const shopPhone = store?.phone ?? null
  const shopAddress = store?.address ?? null
  const areaText = getAreaText(order)

  const deliveryCharge = order.deliveryCharge ?? 0
  const discount = order.discount ?? 0
  const advance = order.advance ?? 0
  const hasAdjustments = deliveryCharge > 0 || discount > 0 || advance > 0

  const sheetClass = sheetClassName(sizeKey, pageBreak)

  /* ── 3in (76.2 × 150mm) thermal receipt invoice ── */
  if (isThermal) {
    return (
      <div style={{ width }} className={sheetClass}>
        <div className="p-[3mm] text-[8px] leading-snug text-gray-900">
          {/* Shop header */}
          <div className="border-b border-gray-900 pb-1 text-center">
            <p className="text-[12px] leading-tight font-bold">{shopName}</p>
            <p className="text-[7px] text-(--text-muted)">
              Shop ID: #{order.shopId}
            </p>
            {shopPhone ? (
              <p className="text-[7px] text-(--text-muted) tabular-nums">
                {shopPhone}
              </p>
            ) : null}
            {shopAddress ? (
              <p className="text-[7px] leading-tight text-(--text-muted)">
                {shopAddress}
              </p>
            ) : null}
          </div>

          {/* Invoice heading + meta */}
          <div className="py-1">
            <p className="text-center text-[13px] leading-none font-black tracking-[0.18em] text-gray-900">
              INVOICE
            </p>
            <div className="mt-1 space-y-0.5">
              <ThermalMetaRow
                label="Invoice no"
                value={`#${order.orderNumber}`}
              />
              <ThermalMetaRow label="Order ID" value={`#${order.id}`} />
              <ThermalMetaRow
                label="Date"
                value={formatOrderDate(order.createdAt)}
              />
              {tracking ? (
                <ThermalMetaRow label="Tracking" value={tracking} />
              ) : null}
            </div>
          </div>

          {/* Deliver To */}
          <div className="border-y border-(--border-light) py-1.5">
            <p className="text-[7px] font-semibold tracking-wide text-(--text-muted) uppercase">
              Deliver To
            </p>
            <p className="text-[10px] font-bold text-gray-900">
              {order.customerName}
            </p>
            <p className="text-[8.5px] font-semibold text-gray-700 tabular-nums">
              {order.customerPhone}
            </p>
            <p className="text-[8px] leading-snug text-gray-700">
              {order.customerAddress}
            </p>
            <p className="mt-0.5 inline-block bg-(--primary-soft) px-1 py-px text-[7px] font-semibold text-primary">
              {areaText}
            </p>
          </div>

          {/* Barcode + QR (stacked, centered) */}
          <div className="flex flex-col items-center border-b border-(--border-light) py-1.5">
            <BarcodeSvg
              value={codeValue}
              height={34}
              barWidth={1.2}
              maxHeight="9.5mm"
              className="w-full"
            />
            <p className="mt-0.5 w-full truncate text-center font-mono text-[7.5px] tracking-[0.12em] text-gray-800">
              {codeValue}
            </p>
            <QrCodeImage
              value={codeValue}
              size={176}
              className="mt-1 size-[14mm] border border-(--border-light) bg-white p-0.5"
            />
          </div>

          {/* Items */}
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-gray-900">
                <th className="py-1 text-left text-[7px] font-semibold tracking-wide text-(--text-muted) uppercase">
                  Description
                </th>
                <th className="w-[20mm] py-1 text-right text-[7px] font-semibold tracking-wide text-(--text-muted) uppercase">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-(--border-light) align-top"
                >
                  <td className="py-0.5 pr-1.5">
                    <p className="font-medium text-gray-800">
                      {item.product.name}
                    </p>
                    <p className="text-[7px] text-(--text-muted) tabular-nums">
                      {item.quantity} × {formatTaka(item.unitPrice)}
                    </p>
                  </td>
                  <td className="py-0.5 text-right font-medium whitespace-nowrap text-gray-800 tabular-nums">
                    {formatTaka(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Breakdown */}
          <div className="mt-1 space-y-0.5">
            {hasAdjustments ? (
              <AmountRow
                label="Subtotal"
                value={formatTaka(order.subtotal)}
                dense
              />
            ) : null}
            {deliveryCharge > 0 ? (
              <AmountRow
                label="Delivery"
                value={formatTaka(deliveryCharge)}
                dense
              />
            ) : null}
            {discount > 0 ? (
              <AmountRow
                label="Discount"
                value={`− ${formatTaka(discount)}`}
                dense
              />
            ) : null}
            {advance > 0 ? (
              <AmountRow
                label="Advance"
                value={`− ${formatTaka(advance)}`}
                dense
              />
            ) : null}
            <div className="flex items-center justify-between gap-2 border-t border-gray-900 pt-1 text-[9px]">
              <span className="font-semibold tracking-wide text-gray-900 uppercase">
                Total
              </span>
              <span className="font-bold whitespace-nowrap text-gray-900 tabular-nums">
                {formatTaka(order.total)}
              </span>
            </div>
          </div>

          {/* Amount to Collect */}
          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-(--primary)/35 bg-(--primary-soft) px-2 py-1.5">
            <span className="text-[8.5px] font-bold tracking-wide whitespace-nowrap text-primary uppercase">
              Amount to Collect
            </span>
            <span className="text-[12px] font-bold whitespace-nowrap text-primary tabular-nums">
              {formatTaka(dueAmount)}
            </span>
          </div>

          {/* Note */}
          {order.notes ? (
            <div className="mt-1.5 border-l-2 border-(--border-light) pl-2">
              <p className="text-[6.5px] font-semibold tracking-widest text-(--text-muted) uppercase">
                Note
              </p>
              <p className="line-clamp-2 text-[7.5px] leading-snug text-gray-700 wrap-break-word">
                {order.notes}
              </p>
            </div>
          ) : null}

          {/* Footer */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-(--border-light) pt-1.5">
            <p className="truncate text-[7px] text-(--text-muted)">
              Thank you for your order.
            </p>
            <p className="shrink-0 text-[7px] text-(--text-muted)">
              Powered by{" "}
              <span className="font-semibold text-gray-700">
                {platformName}
              </span>
            </p>
          </div>
        </div>
      </div>
    )
  }

  /* ── A4 / A5 ── */
  return (
    <div style={{ width }} className={sheetClass}>
      <div className={isA4 ? "p-5 text-sm" : "p-4 text-xs"}>
        {/* Header: shop identity | invoice meta */}
        <div className="flex items-start justify-between gap-4 border-b border-(--border-light) pb-3">
          <div className="min-w-0">
            <p
              className={`${isA4 ? "text-lg" : "text-base"} leading-tight font-bold text-gray-900`}
            >
              {shopName}
            </p>
            <p className="mt-0.5 text-[11px] text-(--text-muted)">
              Shop ID: #{order.shopId}
            </p>
            {shopPhone ? (
              <p className="mt-0.5 text-[11px] text-(--text-muted) tabular-nums">
                {shopPhone}
              </p>
            ) : null}
            {shopAddress ? (
              <p className="mt-0.5 max-w-[85mm] text-[11px] leading-snug text-(--text-muted)">
                {shopAddress}
              </p>
            ) : null}
          </div>

          <div className="shrink-0 text-right">
            <p className="text-2xl font-black tracking-[0.12em] text-gray-900">
              INVOICE
            </p>
            <div className="mt-1.5 space-y-0.5 text-[11px]">
              <InvoiceMetaRow
                label="Invoice no"
                value={`#${order.orderNumber}`}
              />
              <InvoiceMetaRow label="Order ID" value={`#${order.id}`} />
              <InvoiceMetaRow
                label="Date"
                value={formatOrderDate(order.createdAt)}
              />
              {tracking ? (
                <InvoiceMetaRow label="Tracking" value={tracking} />
              ) : null}
            </div>
          </div>
        </div>

        {/* Deliver to | barcode + QR side by side */}
        <div className="flex items-start justify-between gap-4 border-b border-(--border-light) py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold tracking-wide text-(--text-muted) uppercase">
              Deliver To
            </p>
            <p className="mt-0.5 font-bold text-gray-900">
              {order.customerName}
            </p>
            <p className="text-gray-700 tabular-nums">{order.customerPhone}</p>
            <p className="mt-1 text-xs leading-snug text-gray-700">
              {order.customerAddress}
            </p>
            <p className="mt-1 inline-block bg-(--primary-soft) px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              {areaText}
            </p>
          </div>

          <div
            className={`flex shrink-0 items-center gap-3 ${isA4 ? "w-[76mm]" : "w-[58mm]"}`}
          >
            <div className="min-w-0 flex-1">
              <BarcodeSvg
                value={codeValue}
                height={40}
                barWidth={1.1}
                className="w-full"
              />
              <p className="mt-0.5 truncate text-center font-mono text-[9px] tracking-[0.12em] text-gray-700">
                {codeValue}
              </p>
            </div>
            <QrCodeImage
              value={codeValue}
              size={isA4 ? 240 : 200}
              className={`${isA4 ? "size-[20mm]" : "size-[16mm]"} shrink-0 border border-(--border-light) bg-white p-0.5`}
            />
          </div>
        </div>

        {/* Items */}
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-gray-900">
              <th className="py-1.5 text-left text-[10px] font-semibold tracking-wide text-(--text-muted) uppercase">
                Description
              </th>
              <th className="w-28 py-1.5 text-right text-[10px] font-semibold tracking-wide text-(--text-muted) uppercase">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr
                key={item.id}
                className="border-b border-(--border-light) align-top"
              >
                <td className="py-1.5 pr-3">
                  <p className="font-medium text-gray-800 wrap-break-word">
                    {item.product.name}
                  </p>
                  <p className="text-[10px] text-(--text-muted) tabular-nums">
                    {item.quantity} × {formatTaka(item.unitPrice)}
                  </p>
                </td>
                <td className="py-1.5 text-right font-medium whitespace-nowrap text-gray-800 tabular-nums">
                  {formatTaka(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Breakdown */}
        <div className="mt-3 flex justify-end">
          <div className={`space-y-1 ${isA4 ? "w-64" : "w-56"}`}>
            {hasAdjustments ? (
              <AmountRow
                label="Subtotal"
                value={formatTaka(order.subtotal)}
              />
            ) : null}
            {deliveryCharge > 0 ? (
              <AmountRow
                label="Delivery"
                value={formatTaka(deliveryCharge)}
              />
            ) : null}
            {discount > 0 ? (
              <AmountRow
                label="Discount"
                value={`− ${formatTaka(discount)}`}
              />
            ) : null}
            {advance > 0 ? (
              <AmountRow label="Advance" value={`− ${formatTaka(advance)}`} />
            ) : null}
            <div
              className={`flex items-center justify-between gap-3 border-t border-gray-900 pt-1 ${isA4 ? "text-[12px]" : "text-[11px]"}`}
            >
              <span className="font-semibold tracking-wide text-gray-900 uppercase">
                Total
              </span>
              <span className="font-bold whitespace-nowrap text-gray-900 tabular-nums">
                {formatTaka(order.total)}
              </span>
            </div>
          </div>
        </div>

        {/* Amount to Collect */}
        <div
          className={`mt-3 flex items-center justify-between gap-3 rounded-md border border-(--primary)/35 bg-(--primary-soft) ${
            isA4 ? "px-4 py-2.5" : "px-3 py-2"
          }`}
        >
          <span
            className={`${isA4 ? "text-[11px]" : "text-[10px]"} font-bold tracking-wide whitespace-nowrap text-primary uppercase`}
          >
            Amount to Collect
          </span>
          <span
            className={`${isA4 ? "text-lg" : "text-base"} font-bold whitespace-nowrap text-primary tabular-nums`}
          >
            {formatTaka(dueAmount)}
          </span>
        </div>

        {/* Note */}
        {order.notes ? (
          <div className="mt-3 border-l-2 border-(--border-light) pl-3">
            <p className="text-[9px] font-semibold tracking-widest text-(--text-muted) uppercase">
              Note
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-gray-700 wrap-break-word">
              {order.notes}
            </p>
          </div>
        ) : null}

        {/* Footer */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-(--border-light) pt-2.5">
          <p className="text-[10px] text-(--text-muted)">
            Thank you for your order.
          </p>
          <p className="text-[10px] text-(--text-muted)">
            Powered by{" "}
            <span className="font-semibold text-gray-700">{platformName}</span>
          </p>
        </div>
      </div>
    </div>
  )
}

/* ============================================================
   Label sheet — 3 × 3 in and 2 × 3 in
   ============================================================ */

function LabelSheet({
  order,
  shop,
  store,
  platformName,
  printedAt,
  sizeKey,
  pageBreak,
}: SheetProps & { sizeKey: InvoiceSize; printedAt: string }) {
  const dense = sizeKey === "2x3"
  const config = SIZE_CONFIG[sizeKey]
  const codeValue = getPrintCodeValue(order)
  const dueAmount = getDueAmount(order)
  const totalQty = order.items.reduce((sum, item) => sum + item.quantity, 0)
  const itemSummary = getItemSummary(order)
  const shopName = getShopName(order, shop, store)
  const areaText = getAreaText(order)
  const sheetClass = sheetClassName(sizeKey, pageBreak)

  return (
    <div
      style={{ width: config.width, height: config.height }}
      className={`${sheetClass} overflow-hidden`}
    >
      <div
        className={`flex h-full flex-col overflow-hidden text-gray-900 ${
          dense
            ? "px-[2mm] py-[1.8mm] text-[5.5px] leading-tight"
            : "px-[2.6mm] py-[2mm] text-[6.5px] leading-tight"
        }`}
      >
        {/* Header: shop logo | shop name + Shop ID */}
        <div className="flex shrink-0 items-center gap-[1.5mm] border-b border-gray-900 pb-[1mm]">
          {store?.logo ? (
            <img
              src={store.logo}
              alt={`${shopName} logo`}
              className={`${dense ? "size-[6mm]" : "size-[7.5mm]"} shrink-0 rounded-full border border-(--border-light) bg-white object-cover`}
            />
          ) : (
            <span
              className={`${dense ? "size-[6mm]" : "size-[7.5mm]"} flex shrink-0 items-center justify-center rounded-full border border-(--border-light) bg-(--primary-soft)`}
            >
              <Store
                className={`${dense ? "size-[3.4mm]" : "size-[4.2mm]"} text-primary`}
                aria-hidden="true"
              />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p
              className={`${dense ? "text-[8px]" : "text-[9.5px]"} truncate leading-tight font-bold`}
            >
              {shopName}
            </p>
            <p className="truncate text-[6.5px] text-(--text-muted)">
              Shop ID: #{order.shopId}
            </p>
          </div>
        </div>

        {/* Full-width Code-128 barcode + code text */}
        <div className="shrink-0 border-b border-(--border-light) py-[1mm]">
          <BarcodeSvg
            value={codeValue}
            height={dense ? 30 : 38}
            barWidth={dense ? 1.1 : 1.5}
            maxHeight={dense ? "7.5mm" : "9mm"}
            className="w-full"
          />
          <p
            className={`mt-[0.4mm] w-full truncate text-center font-mono font-semibold tracking-[0.12em] text-gray-800 ${
              dense ? "text-[6px]" : "text-[7px]"
            }`}
          >
            {codeValue}
          </p>
        </div>

        {/* QR + invoice / area / items */}
        <div className="flex shrink-0 items-start gap-[2mm] border-b border-(--border-light) py-[1mm]">
          <QrCodeImage
            value={codeValue}
            size={dense ? 144 : 176}
            className={`${dense ? "size-[11mm]" : "size-[14mm]"} shrink-0 border border-(--border-light) bg-white p-px`}
          />
          <div className="min-w-0 flex-1 space-y-[0.6mm]">
            <LabelInfoRow
              label="Invoice"
              value={`#${order.orderNumber}`}
              dense={dense}
            />
            <LabelInfoRow label="Area" value={areaText} dense={dense} />
            <LabelInfoRow
              label="Items"
              value={`${totalQty} pcs`}
              dense={dense}
            />
          </div>
        </div>

        {/* Key-value rows */}
        <div className="min-h-0 flex-1 space-y-[0.3mm] overflow-hidden py-[0.6mm]">
          <LabelRow
            label="Name"
            value={order.customerName}
            dense={dense}
            lines={2}
          />
          <LabelRow
            label="Phone"
            value={order.customerPhone}
            dense={dense}
            lines={1}
            valueClassName="tabular-nums"
          />
          <LabelRow
            label="Address"
            value={order.customerAddress}
            dense={dense}
            lines={2}
          />
          <LabelRow label="Area" value={areaText} dense={dense} lines={1} />
          <LabelRow
            label="Item"
            value={itemSummary}
            dense={dense}
            lines={2}
          />
          {order.notes ? (
            <LabelRow
              label="Note"
              value={order.notes}
              dense={dense}
              lines={dense ? 1 : 2}
              italic
            />
          ) : null}
        </div>

        {/* Boxed COD bar */}
        <div className="mt-[0.8mm] flex shrink-0 items-center justify-between gap-1 border border-gray-900 px-[1.2mm] py-[0.8mm]">
          <span
            className={`${dense ? "text-[5.5px]" : "text-[6.5px]"} font-bold tracking-wide whitespace-nowrap uppercase`}
          >
            Cash on Delivery
          </span>
          <span
            className={`${dense ? "text-[8.5px]" : "text-[10px]"} font-bold whitespace-nowrap tabular-nums`}
          >
            {formatTaka(dueAmount)}
          </span>
        </div>

        {/* Footer: printed timestamp | platform brand */}
        <div className="mt-[0.8mm] flex shrink-0 items-center justify-between gap-1 text-[5.5px] text-(--text-muted)">
          <span className="truncate">Printed: {printedAt}</span>
          <span className="shrink-0 font-semibold">{platformName}</span>
        </div>
      </div>
    </div>
  )
}
