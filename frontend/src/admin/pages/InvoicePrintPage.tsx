import { useEffect, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { useQueries } from "@tanstack/react-query"
import JsBarcode from "jsbarcode"
import QRCode from "qrcode"
import { ArrowLeft, Printer, Tag } from "lucide-react"
import { ordersApi, orderQueryKeys } from "../api/ordersApi"
import type { OrderDetail } from "../types/order"
import { formatOrderDate, formatTaka } from "../lib/orderStatus"
import { useAuth } from "../auth/AuthProvider"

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

type InvoiceSize = "A4" | "A5" | "3in" | "75mm"
type InvoiceMode = "invoice" | "label"

const SIZE_CONFIG: Record<
  InvoiceSize,
  {
    width: string
    pageSize: string
    pageMargin: string
  }
> = {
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
  "75mm": {
    width: "75mm",
    pageSize: "75mm 75mm",
    pageMargin: "0",
  },
}

function getPrintCodeValue(order: OrderDetail): string {
  const latestShipment = order.shipments?.[0]
  return latestShipment?.trackingCode || order.orderNumber
}

function getDueAmount(order: OrderDetail): number {
  return order.dueAmount ?? Math.max(0, order.total - (order.advance ?? 0))
}

function sheetClassName(sizeKey: InvoiceSize, pageBreak: boolean): string {
  return [
    "print-sheet mx-auto bg-white shadow-md",
    sizeKey === "75mm"
      ? "print-sheet--thermal-75"
      : sizeKey === "3in"
        ? "print-sheet--thermal-3in"
        : "",
    pageBreak ? "print:break-after-page" : "",
  ]
    .filter(Boolean)
    .join(" ")
}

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

      // JsBarcode can emit a fixed pixel size (wider than a 75mm label).
      // Prefer an explicit viewBox so the SVG scales down to its container
      // instead of clipping horizontally.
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

export default function InvoicePrintPage({
  api = ordersApi,
  queryKeys = orderQueryKeys,
}: InvoicePrintPageProps = {}) {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { state } = useAuth()
  const shop = state.status === "authenticated" ? state.user.shop : null

  const [size, setSize] = useState<InvoiceSize>("A4")
  const [mode, setMode] = useState<InvoiceMode>("invoice")

  // Parse comma-separated order IDs from URL ?ids=1,2,3
  const rawIds = searchParams.get("ids") ?? ""
  const orderIds = rawIds
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  const results = useQueries({
    queries: orderIds.map((id) => ({
      queryKey: queryKeys.detail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.get(id, signal),
      staleTime: 60 * 1000,
    })),
  })

  const loading = results.some((r) => r.isPending)
  const orders = results
    .filter((r) => r.status === "success")
    .map((r) => r.data!)

  const { pageSize, pageMargin } = SIZE_CONFIG[size]

  function handleModeChange(nextMode: InvoiceMode) {
    setMode(nextMode)
    if (nextMode === "label") {
      setSize("75mm")
    } else if (size === "75mm") {
      setSize("A4")
    }
  }

  function handlePrint() {
    window.print()
  }

  return (
    <div className="invoice-print-root min-h-screen bg-gray-100">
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

          /* Thermal 75 x 75mm: pin to the exact label and hard-cap height so
             a single order can never spill onto page 2 / 3. */
          .print-sheet--thermal-75 {
            width: 75mm !important;
            max-width: 75mm !important;
            height: 75mm !important;
            max-height: 75mm !important;
            overflow: hidden !important;
          }

          .print-sheet--thermal-3in {
            width: 76.2mm !important;
            max-width: 76.2mm !important;
          }
        }
      `}</style>

      {/* ── Top Control Bar (hidden on print) ── */}
      <div className="sticky top-14 z-10 flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 shadow-sm print:hidden">
        <button
          onClick={() => navigate(-1)}
          className="flex h-8 items-center gap-1 text-xs text-(--text-muted) hover:text-(--primary)"
        >
          <ArrowLeft className="size-3" /> Back to Order
        </button>

        {/* Mode toggle */}
        <button
          type="button"
          onClick={() =>
            handleModeChange(mode === "invoice" ? "label" : "invoice")
          }
          className="admin-template-button admin-template-button--secondary flex h-8 items-center gap-1.5 px-3 text-xs"
        >
          <Tag className="size-3.5" />
          {mode === "invoice" ? "Label" : "Invoice"}
        </button>

        {/* Size selector */}
        <div className="flex items-center overflow-hidden rounded-md border border-gray-200">
          {(["A4", "A5", "3in", "75mm"] as InvoiceSize[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSize(s)}
              className={`h-8 px-3 text-xs font-medium transition-colors ${
                size === s
                  ? "bg-primary text-white"
                  : "bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {s === "75mm" ? "75×75" : s}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        <button
          type="button"
          onClick={handlePrint}
          className="admin-template-button admin-template-button--primary flex h-8 items-center gap-1.5 px-4 text-xs"
        >
          <Printer className="size-3.5" />
          {mode === "label" ? "Print label" : "Print invoice"}
        </button>
      </div>

      {/* ── Invoice Sheets ── */}
      <div className="flex flex-col items-center gap-6 py-8 print:block print:py-0">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-sm text-gray-500">
            Loading invoices…
          </div>
        ) : orders.length === 0 ? (
          <div className="flex items-center justify-center py-20 text-sm text-gray-500">
            No orders found.
          </div>
        ) : (
          orders.map((order, idx) =>
            mode === "invoice" ? (
              <InvoiceSheet
                key={order.id}
                order={order}
                shop={shop}
                sizeKey={size}
                pageBreak={idx < orders.length - 1}
              />
            ) : (
              <LabelSheet
                key={order.id}
                order={order}
                shop={shop}
                sizeKey={size}
                pageBreak={idx < orders.length - 1}
              />
            )
          )
        )}
      </div>
    </div>
  )
}

/* ============================================================
   Invoice Sheet
   ============================================================ */
function InvoiceSheet({
  order,
  shop,
  sizeKey,
  pageBreak,
}: {
  order: OrderDetail
  shop: { id: number; name: string; slug: string; status: string } | null
  sizeKey: InvoiceSize
  pageBreak: boolean
}) {
  const is75 = sizeKey === "75mm"
  const is3in = sizeKey === "3in"
  const isA4 = sizeKey === "A4"
  const width = SIZE_CONFIG[sizeKey].width
  const codeValue = getPrintCodeValue(order)
  const dueAmount = getDueAmount(order)
  const latestShipment = order.shipments?.[0]
  const tracking =
    latestShipment?.trackingCode ?? latestShipment?.consignmentId ?? null
  const shopName = shop?.name ?? (order.shopName || "Your Shop")
  const sheetClass = sheetClassName(sizeKey, pageBreak)

  /* ── 75 × 75mm: ultra-compact, single page ── */
  if (is75) {
    return (
      <div style={{ width }} className={sheetClass}>
        <div className="flex h-[75mm] max-h-[75mm] flex-col overflow-hidden px-[2.2mm] pt-[2mm] pb-[2mm] text-[8px] leading-[1.15] text-gray-900">
          {/* Header */}
          <div className="flex items-start justify-between gap-1.5 border-b border-gray-300 pb-1">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[9.5px] leading-tight font-bold">
                {shopName}
              </p>
              <p className="truncate text-[7px] text-gray-500">
                Merchant #{order.shopId}
              </p>
            </div>
            <div className="w-[30mm] min-w-0 shrink-0 text-right">
              <p className="text-[10px] leading-none font-black tracking-wide text-gray-800">
                INVOICE
              </p>
              <p className="mt-0.5 truncate text-[7px] font-semibold text-gray-600 tabular-nums">
                #{order.id} · {order.orderNumber}
              </p>
              <p className="truncate text-[7px] text-gray-500 tabular-nums">
                {formatOrderDate(order.createdAt)}
              </p>
            </div>
          </div>

          {/* Deliver To + QR */}
          <div className="flex items-start justify-between gap-1.5 border-b border-gray-200 py-1">
            <div className="min-w-0 flex-1">
              <p className="text-[6.5px] font-semibold tracking-wide text-gray-400 uppercase">
                Deliver To
              </p>
              <p className="truncate font-bold text-gray-900">
                {order.customerName}
              </p>
              <p className="truncate text-gray-600 tabular-nums">
                {order.customerPhone}
              </p>
              <p className="mt-0.5 inline-block max-w-full truncate rounded bg-gray-100 px-1 text-[6.5px] font-semibold text-gray-700">
                {order.deliveryArea}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[7px] leading-[1.2] text-gray-600">
                {order.customerAddress}
              </p>
            </div>
            <QrCodeImage
              value={codeValue}
              size={42}
              className="size-[11mm] shrink-0 border border-gray-200 bg-white p-px"
            />
          </div>

          {/* Items (shrinkable so the COD bar + barcode always stay on page 1) */}
          <div className="mt-0.5 min-h-0 flex-1 overflow-hidden">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-gray-800">
                  <th className="py-0.5 text-left text-[7px] font-semibold text-gray-600">
                    Item
                  </th>
                  <th className="w-[16mm] py-0.5 text-right text-[7px] font-semibold text-gray-600">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-gray-100 align-top"
                  >
                    <td className="py-px pr-1">
                      <p className="truncate font-medium text-gray-800">
                        {item.product.name}
                      </p>
                      <p className="text-[7px] text-gray-500 tabular-nums">
                        {item.quantity} × {formatTaka(item.unitPrice)}
                      </p>
                    </td>
                    <td className="py-px text-right font-medium whitespace-nowrap text-gray-800 tabular-nums">
                      {formatTaka(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Total */}
          <div className="mt-1 flex items-center justify-between gap-1 border-t border-gray-300 pt-0.5">
            <span className="text-[7.5px] font-semibold tracking-wide text-gray-500 uppercase">
              Total
            </span>
            <span className="text-[8.5px] font-bold whitespace-nowrap text-gray-900 tabular-nums">
              {formatTaka(order.total)}
            </span>
          </div>

          {/* Amount to Collect */}
          <div className="mt-1 flex items-center justify-between gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5">
            <span className="text-[7px] font-bold tracking-wide whitespace-nowrap text-emerald-800 uppercase">
              Amount to Collect
            </span>
            <span className="text-[8.5px] font-bold whitespace-nowrap text-emerald-900 tabular-nums">
              {formatTaka(dueAmount)}
            </span>
          </div>

          {/* Barcode + footer */}
          <div className="mt-1 flex flex-col items-center">
            <BarcodeSvg
              value={codeValue}
              height={18}
              barWidth={0.9}
              maxHeight="5.5mm"
              className="w-full"
            />
            <p className="mt-0.5 max-w-full truncate font-mono text-[7.5px] font-semibold tracking-wide text-gray-800">
              {codeValue}
            </p>
            <p className="mt-0.5 text-[6px] leading-none text-gray-400">
              Powered by{" "}
              <span className="font-semibold text-gray-500">DZKOM</span>
            </p>
          </div>
        </div>
      </div>
    )
  }

  /* ── 3in (76.2 × 150mm) thermal receipt invoice ── */
  if (is3in) {
    return (
      <div style={{ width }} className={sheetClass}>
        <div className="p-[3mm] text-[9.5px] leading-snug text-gray-900">
          {/* Header */}
          <div className="flex items-start justify-between gap-2 border-b border-gray-300 pb-1.5">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm leading-tight font-bold">
                {shopName}
              </p>
              <p className="truncate text-[8px] text-gray-500">
                Merchant #{order.shopId}
              </p>
            </div>
            <div className="w-[30mm] min-w-0 shrink-0 text-right">
              <p className="text-base leading-none font-black tracking-wide text-gray-800">
                INVOICE
              </p>
              <p className="mt-1 truncate text-[8px] font-semibold text-gray-600 tabular-nums">
                #{order.id} · {order.orderNumber}
              </p>
              <p className="truncate text-[8px] text-gray-500 tabular-nums">
                {formatOrderDate(order.createdAt)}
              </p>
            </div>
          </div>

          {/* Deliver To + QR / barcode */}
          <div className="flex items-start justify-between gap-2 border-b border-gray-200 py-1.5">
            <div className="min-w-0 flex-1">
              <p className="text-[7px] font-semibold tracking-wide text-gray-400 uppercase">
                Deliver To
              </p>
              <p className="truncate text-[10.5px] font-bold text-gray-900">
                {order.customerName}
              </p>
              <p className="truncate text-[9px] font-semibold text-gray-700 tabular-nums">
                {order.customerPhone}
              </p>
              <p className="mt-0.5 inline-block max-w-full truncate rounded bg-gray-100 px-1 text-[7px] font-semibold text-gray-700">
                {order.deliveryArea}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[8px] leading-[1.2] text-gray-600">
                {order.customerAddress}
              </p>
            </div>
            <div className="flex w-[18mm] shrink-0 flex-col items-center">
              <QrCodeImage
                value={codeValue}
                size={48}
                className="size-[12mm] border border-gray-200 bg-white p-px"
              />
            </div>
          </div>

          {/* Items */}
          <table className="mt-1.5 w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-gray-800">
                <th className="py-1 pr-1 text-left text-[8px] font-semibold text-gray-700">
                  Item
                </th>
                <th className="w-[20mm] py-1 text-right text-[8px] font-semibold text-gray-700">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-b border-gray-100 align-top">
                  <td className="py-1 pr-1 text-gray-700">
                    <p className="truncate font-medium text-gray-800">
                      {item.product.name}
                    </p>
                    <p className="text-[8px] text-gray-500 tabular-nums">
                      {item.quantity} × {formatTaka(item.unitPrice)}
                    </p>
                  </td>
                  <td className="py-1 text-right font-medium whitespace-nowrap text-gray-800 tabular-nums">
                    {formatTaka(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Total */}
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-gray-300 pt-1">
            <span className="text-[8px] font-semibold tracking-wide text-gray-500 uppercase">
              Total
            </span>
            <span className="text-[10px] font-bold whitespace-nowrap text-gray-900 tabular-nums">
              {formatTaka(order.total)}
            </span>
          </div>

          {/* Amount to Collect */}
          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1">
            <span className="text-[9px] font-bold tracking-wide whitespace-nowrap text-emerald-800 uppercase">
              Amount to Collect
            </span>
            <span className="text-xs font-bold whitespace-nowrap text-emerald-900 tabular-nums">
              {formatTaka(dueAmount)}
            </span>
          </div>

          {/* Barcode */}
          <div className="mt-2 flex flex-col items-center">
            <BarcodeSvg
              value={codeValue}
              height={30}
              barWidth={0.9}
              maxHeight="9mm"
              className="w-full"
            />
            <p className="mt-0.5 w-full truncate text-center font-mono text-[8px] tracking-wide text-gray-800">
              {codeValue}
            </p>
          </div>

          {/* Note */}
          {order.notes ? (
            <div className="mt-1.5 rounded border border-gray-200 px-2 py-1">
              <p className="text-[7px] tracking-widest text-gray-400 uppercase">
                Note
              </p>
              <p className="line-clamp-2 text-[8px] text-gray-700">
                {order.notes}
              </p>
            </div>
          ) : null}

          {/* Footer */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-gray-200 pt-1.5">
            <p className="truncate text-[7.5px] text-gray-400">
              Thank you for your order.
            </p>
            <p className="shrink-0 text-[7.5px] text-gray-400">
              Powered by{" "}
              <span className="font-semibold text-gray-600">DZKOM</span>
            </p>
          </div>
        </div>
      </div>
    )
  }

  /* ── A4 / A5 ── */
  return (
    <div style={{ width }} className={sheetClass}>
      <div
        className={`${isA4 ? "p-5 text-sm" : "p-4 text-xs"} text-gray-900 print:p-0`}
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-gray-200 pb-3">
          <div className="min-w-0">
            <p
              className={`${isA4 ? "text-lg" : "text-base"} leading-tight font-bold text-gray-900`}
            >
              {shopName}
            </p>
            <p className="mt-0.5 text-xs text-gray-500">
              Merchant ID: {order.shopId}
            </p>
          </div>

          <div className="min-w-0 shrink-0 text-right">
            <p className="text-2xl font-black tracking-wide text-gray-800">
              INVOICE
            </p>
            <p className="mt-1 truncate text-xs font-semibold text-gray-600 tabular-nums">
              Invoice #{order.id}
            </p>
            <p className="truncate text-xs text-gray-600 tabular-nums">
              Order {order.orderNumber}
            </p>
            <p className="truncate text-xs text-gray-500 tabular-nums">
              {formatOrderDate(order.createdAt)}
            </p>
            {tracking ? (
              <p className="truncate text-xs text-gray-500">
                Tracking {tracking}
              </p>
            ) : null}
          </div>
        </div>

        {/* Deliver To + QR / barcode */}
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-gray-200 pb-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold tracking-wide text-gray-400 uppercase">
              Deliver To
            </p>
            <p className="font-bold text-gray-900">{order.customerName}</p>
            <p className="text-gray-600 tabular-nums">{order.customerPhone}</p>
            <p className="mt-0.5 inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-700">
              {order.deliveryArea}
            </p>
            <p className="mt-1 text-xs leading-snug text-gray-600">
              {order.customerAddress}
            </p>
          </div>

          <div className={`flex shrink-0 flex-col items-center gap-1 ${isA4 ? "w-[46mm]" : "w-[38mm]"}`}>
            <QrCodeImage
              value={codeValue}
              size={72}
              className={`${isA4 ? "size-[20mm]" : "size-[16mm]"} border border-gray-200 bg-white p-0.5`}
            />
            <BarcodeSvg
              value={codeValue}
              height={44}
              barWidth={1.2}
              className="w-full"
            />
            <p className="max-w-full truncate font-mono text-[10px] text-gray-700">
              {codeValue}
            </p>
          </div>
        </div>

        {/* Items */}
        <table className="mb-4 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-gray-800">
              <th className="py-1.5 pr-2 text-left text-[11px] font-semibold text-gray-700">
                Item
              </th>
              <th className="w-10 py-1.5 pr-2 text-center text-[11px] font-semibold text-gray-700">
                Qty
              </th>
              <th className="w-24 py-1.5 pr-2 text-right text-[11px] font-semibold text-gray-700">
                Price
              </th>
              <th className="w-24 py-1.5 text-right text-[11px] font-semibold text-gray-700">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id} className="border-b border-gray-100">
                <td className="py-1.5 pr-2 text-gray-700">
                  <p className="font-medium wrap-break-word text-gray-800">
                    {item.product.name}
                  </p>
                </td>
                <td className="py-1.5 pr-2 text-center text-gray-700 tabular-nums">
                  {item.quantity}
                </td>
                <td className="py-1.5 pr-2 text-right text-gray-700 tabular-nums">
                  {formatTaka(item.unitPrice)}
                </td>
                <td className="py-1.5 text-right font-medium text-gray-800 tabular-nums">
                  {formatTaka(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Total */}
        <div className="mb-3 flex justify-end">
          <div
            className={`flex items-center justify-between gap-6 border-t border-gray-300 pt-1.5 font-semibold text-gray-900 ${isA4 ? "w-56" : "w-48"}`}
          >
            <span className="text-xs tracking-wide uppercase">Total</span>
            <span className="whitespace-nowrap text-sm tabular-nums">
              {formatTaka(order.total)}
            </span>
          </div>
        </div>

        {/* Amount to Collect */}
        <div
          className={`mb-3 flex items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 ${
            isA4 ? "px-4 py-3" : "px-3 py-2"
          }`}
        >
          <span className="text-xs font-bold tracking-wide whitespace-nowrap text-emerald-800 uppercase">
            Amount to Collect
          </span>
          <span
            className={`${isA4 ? "text-base" : "text-sm"} font-bold whitespace-nowrap text-emerald-900 tabular-nums`}
          >
            {formatTaka(dueAmount)}
          </span>
        </div>

        {/* Note */}
        {order.notes ? (
          <div className="mb-3 rounded-md border border-gray-200 px-3 py-2">
            <p className="mb-0.5 text-[10px] tracking-widest text-gray-400 uppercase">
              Note
            </p>
            <p className="text-xs wrap-break-word text-gray-700">{order.notes}</p>
          </div>
        ) : null}

        {/* Footer */}
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-gray-200 pt-3">
          <p className="text-[10px] text-gray-400">Thank you for your order.</p>
          <p className="text-[10px] text-gray-400">
            Powered by{" "}
            <span className="font-semibold text-gray-600">DZKOM</span>
          </p>
        </div>
      </div>
    </div>
  )
}

/* ============================================================
   Label Sheet (Courier / parcel label)
   ============================================================ */
function LabelSheet({
  order,
  shop,
  sizeKey,
  pageBreak,
}: {
  order: OrderDetail
  shop: { id: number; name: string; slug: string; status: string } | null
  sizeKey: InvoiceSize
  pageBreak: boolean
}) {
  const is75 = sizeKey === "75mm"
  const width = SIZE_CONFIG[sizeKey].width
  const codeValue = getPrintCodeValue(order)
  const dueAmount = getDueAmount(order)
  const totalQty = order.items.reduce((sum, item) => sum + item.quantity, 0)
  const firstItem = order.items[0]
  const firstItemLabel = firstItem
    ? `${firstItem.product.name} (${firstItem.quantity}×${formatTaka(firstItem.unitPrice)})`
    : "No items"
  const itemSummary =
    order.items.length > 1
      ? `${firstItemLabel} +${order.items.length - 1} more`
      : firstItemLabel
  const latestShipment = order.shipments?.[0]
  const tracking =
    latestShipment?.trackingCode ?? latestShipment?.consignmentId ?? null
  const sheetClass = sheetClassName(sizeKey, pageBreak)

  if (is75) {
    return (
      <div
        style={{
          width,
          height: "75mm",
          minHeight: "75mm",
          maxHeight: "75mm",
        }}
        className={sheetClass}
      >
        <div className="flex h-full flex-col overflow-hidden border border-gray-800 p-[2.2mm] text-[9px] leading-[1.15] text-gray-900">
          <div className="flex items-start justify-between gap-2 border-b border-gray-300 pb-1">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold">
                {shop?.name ?? order.shopName ?? "Your Shop"}
              </p>
              <p className="text-[8px] text-gray-600">Merchant #{order.shopId}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[8px] text-gray-600">
                {formatOrderDate(order.createdAt)}
              </p>
              <p className="mt-0.5 inline-block rounded border border-gray-800 px-1 py-0.5 text-[8.5px] font-bold whitespace-nowrap tabular-nums">
                COD: {formatTaka(dueAmount)}
              </p>
            </div>
          </div>

          <div className="mt-1 flex gap-2 border-b border-gray-300 pb-1">
            <div className="min-w-0 flex-1">
              <p className="text-[7px] font-semibold tracking-wide text-gray-500 uppercase">
                To
              </p>
              <p className="truncate text-[10px] font-bold">
                {order.customerName}
              </p>
              <p className="text-[9px] font-semibold tabular-nums">
                {order.customerPhone}
              </p>
              <p className="mt-0.5 inline-block max-w-full truncate rounded bg-gray-100 px-1 py-0.5 text-[7px] font-semibold text-gray-700">
                {order.deliveryArea}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[8px] leading-[1.2] text-gray-700">
                {order.customerAddress}
              </p>
              <p className="mt-0.5 truncate text-[7px] text-gray-600">
                {totalQty} pcs • {itemSummary}
              </p>
              {tracking ? (
                <p className="mt-0.5 truncate text-[7px] font-medium text-gray-700">
                  TRK: {tracking}
                </p>
              ) : null}
            </div>
            <div className="flex w-[18mm] shrink-0 items-start justify-end">
              <QrCodeImage
                value={codeValue}
                size={64}
                className="size-[16mm] border border-gray-200 bg-white p-0.5"
              />
            </div>
          </div>

          <div className="mt-auto flex flex-col items-center justify-end pt-1">
            <BarcodeSvg
              value={codeValue}
              height={28}
              barWidth={0.9}
              maxHeight="9mm"
              className="w-full"
            />
            <p className="mt-0.5 max-w-full truncate font-mono text-[7.5px] font-semibold tracking-wide text-gray-800">
              {codeValue}
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      style={{ width }}
      className={`${sheetClass} ${sizeKey === "A4" ? "text-sm" : "text-xs"}`}
    >
      <div
        className={`p-4 ${sizeKey === "3in" ? "" : "print:p-0"}`}
      >
        <div className="mb-2 border-b border-gray-800 pb-2 text-center">
          <p className="text-base font-bold text-gray-900">
            {shop?.name ?? order.shopName ?? "Your Shop"}
          </p>
          <p className="text-xs text-gray-500">Merchant #{order.shopId}</p>
        </div>

        <div className="mb-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-gray-400 uppercase">
              Order
            </p>
            <p className="font-mono text-sm font-bold break-all text-gray-900">
              {order.orderNumber}
            </p>
            <p className="text-xs text-gray-600">
              {formatOrderDate(order.createdAt)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="mb-1 inline-block rounded border border-gray-800 px-2 py-1 text-xs font-bold whitespace-nowrap tabular-nums">
              COD: {formatTaka(dueAmount)}
            </p>
            <div className="flex justify-end">
              <QrCodeImage
                value={codeValue}
                size={64}
                className="size-[16mm] border border-gray-200 bg-white p-0.5"
              />
            </div>
          </div>
        </div>

        <div className="mb-2 border-t border-gray-200 pt-2">
          <p className="mb-0.5 text-xs font-semibold tracking-wide text-gray-400 uppercase">
            Deliver To
          </p>
          <p className="text-sm font-bold text-gray-900">
            {order.customerName}
          </p>
          <p className="text-sm font-semibold text-gray-800 tabular-nums">
            {order.customerPhone}
          </p>
          <p className="mt-0.5 text-xs leading-snug wrap-break-word text-gray-700">
            {order.customerAddress}
          </p>
          <p className="mt-1 inline-block rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
            {order.deliveryArea}
          </p>
          {tracking ? (
            <p className="mt-1 text-xs break-all text-gray-600">
              Tracking: {tracking}
            </p>
          ) : null}
        </div>

        <div className="mb-2 border-t border-gray-200 pt-2">
          <p className="mb-0.5 text-xs font-semibold tracking-wide text-gray-400 uppercase">
            Items ({totalQty})
          </p>
          <p className="text-xs wrap-break-word text-gray-700">{itemSummary}</p>
        </div>

        <div className="border-t border-dashed border-gray-400 pt-2">
          <div className="flex flex-col items-center">
            <BarcodeSvg
              value={codeValue}
              height={42}
              barWidth={1.2}
              className="w-full"
            />
            <p className="mt-1 max-w-full truncate text-center font-mono text-xs tracking-widest text-gray-700">
              {codeValue}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
