import { Banknote } from "lucide-react"
import { formatTaka } from "../../lib/orderStatus"
import type { DeliveryArea, ShippingZone } from "../../types/order"

const DELIVERY_AREA_OPTIONS: DeliveryArea[] = [
  "Inside Dhaka",
  "Sub-Dhaka",
  "Outside Dhaka",
]

type PricingCardProps = {
  shippingZones: ShippingZone[]
  shippingZoneId: string
  onShippingChange: (id: string) => void
  deliveryArea?: DeliveryArea
  onDeliveryAreaChange: (area: DeliveryArea | "") => void
  deliveryAreaError?: string
  advance: number
  onAdvanceChange: (v: number) => void
  discount: number
  onDiscountChange: (v: number) => void
  subtotal: number
}

export function PricingCard({
  shippingZones,
  shippingZoneId,
  onShippingChange,
  deliveryArea,
  onDeliveryAreaChange,
  deliveryAreaError,
  advance,
  onAdvanceChange,
  discount,
  onDiscountChange,
  subtotal,
}: PricingCardProps) {
  const selectedZone = shippingZones.find((z) => z.id === shippingZoneId)
  const shippingFee = selectedZone?.fee ?? 0
  const orderTotal = Math.max(0, subtotal + shippingFee - discount)
  const dueAmount = Math.max(0, orderTotal - advance)

  return (
    <section className="rounded-lg border border-(--border-light) bg-(--bg-surface)">
      <div className="flex items-center gap-2 border-b border-(--border-light) px-5 py-4">
        <Banknote className="size-4 text-(--primary)" />
        <h2 className="text-sm font-semibold text-(--text-primary)">Pricing</h2>
      </div>

      <div className="space-y-3 px-5 py-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-(--text-primary)">
            Shipping Charge
          </label>
          <select
            value={shippingZoneId}
            onChange={(e) => onShippingChange(e.target.value)}
            className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20"
          >
            <option value="">
              Select shipping zone {shippingFee === 0 ? "(৳ 0)" : ""}
            </option>
            {shippingZones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} (৳ {z.fee})
              </option>
            ))}
          </select>
        </div>

        {shippingZoneId === "free" ? (
          <div>
            <label
              htmlFor="pricing-delivery-area"
              className="mb-1.5 block text-xs font-medium text-(--text-primary)"
            >
              Delivery Area <span className="text-(--primary)">*</span>
            </label>
            <select
              id="pricing-delivery-area"
              value={deliveryArea ?? ""}
              onChange={(event) =>
                onDeliveryAreaChange(
                  event.target.value as DeliveryArea | ""
                )
              }
              aria-invalid={Boolean(deliveryAreaError)}
              className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20"
            >
              <option value="">Select delivery area</option>
              {DELIVERY_AREA_OPTIONS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
            {deliveryAreaError ? (
              <p className="mt-1 text-[11px] text-red-600">
                {deliveryAreaError}
              </p>
            ) : null}
          </div>
        ) : null}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-(--text-primary)">
            Advance (৳)
          </label>
          <input
            type="number"
            min={0}
            value={advance || ""}
            onChange={(e) => onAdvanceChange(Number(e.target.value) || 0)}
            placeholder="0"
            className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-(--text-primary)">
            Discount (৳)
          </label>
          <input
            type="number"
            min={0}
            value={discount || ""}
            onChange={(e) => onDiscountChange(Number(e.target.value) || 0)}
            placeholder="0"
            className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20"
          />
        </div>

        <div className="mt-4 space-y-2 border-t border-(--border-light) pt-4 text-sm">
          <div className="flex justify-between text-(--text-muted)">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatTaka(subtotal)}</span>
          </div>
          <div className="flex justify-between text-(--text-muted)">
            <span>Shipping Fee</span>
            <span className="tabular-nums">{formatTaka(shippingFee)}</span>
          </div>
          <div className="flex justify-between text-(--text-muted)">
            <span>Discount</span>
            <span className="tabular-nums">− {formatTaka(discount)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-(--border-light) pt-3">
            <span className="text-sm font-semibold text-(--text-primary)">
              Order Total
            </span>
            <span className="text-lg font-bold text-(--primary) tabular-nums">
              {formatTaka(orderTotal)}
            </span>
          </div>
          <div className="flex justify-between text-(--text-muted)">
            <span>Advance Paid</span>
            <span className="tabular-nums">− {formatTaka(advance)}</span>
          </div>
          <div className="flex items-center justify-between rounded-md bg-(--primary-soft) px-3 py-2">
            <span className="text-sm font-semibold text-(--text-primary)">
              Amount to Collect (Due)
            </span>
            <span className="text-base font-bold text-(--primary) tabular-nums">
              {formatTaka(dueAmount)}
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
