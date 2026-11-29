import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import { useQuery } from "@tanstack/react-query"
import { MapPin, Truck } from "lucide-react"
import { courierApi } from "../../api/courierApi"
import { ordersApi } from "../../api/ordersApi"
import { useCourierAccountsQuery } from "../../hooks/useCourierQuery"
import { useEscapeKey } from "../../hooks/useEscapeKey"
import { getErrorMessage } from "../../lib/errors"
import type {
  PaymentStatus,
  OrderStatus,
  DispatchOrderPayload,
} from "../../types/order"
import type { CourierAccount, CourierSlug } from "../../types/courier"
import { ConfirmationDialog } from "../common/ConfirmationDialog"
import { DialogShell } from "../common/DialogShell"
import { InlineNotice } from "../common/InlineNotice"
import { LoadingState } from "../common/LoadingState"
import { AdminSearchSelect } from "../common/AdminSearchSelect"

const PENDING_CONFIRM_PROMPT =
  "অর্ডারটি এখনো Pending আছে। আপনি কি এটি Confirm করে কুরিয়ারে পাঠাতে চান?"

export const COURIER_LABELS: Record<CourierSlug, string> = {
  steadfast: "Steadfast",
  pathao: "Pathao",
  redx: "RedX",
  carrybee: "Carrybee",
}

export type DispatchTarget = {
  id: number
  orderNumber: string
  total: number
  advance?: number
  paymentStatus: PaymentStatus
  orderStatus: OrderStatus
  customerName?: string
  customerPhone?: string
  customerAddress?: string
  deliveryArea?: string
}

export type DispatchCourierModalProps = {
  open: boolean
  targets: DispatchTarget[]
  initialSlug?: CourierSlug | null
  onClose: () => void
  onDispatched?: () => void | Promise<void>
}

/** True only for enabled accounts whose required credentials are saved. */
export function isDispatchableAccount(account: CourierAccount): boolean {
  if (!account.enabled) return false
  const has = (value: string | null) =>
    typeof value === "string" && value.trim().length > 0
  switch (account.slug) {
    case "steadfast":
      return account.hasApiKey && account.hasSecretKey
    case "pathao":
      return (
        has(account.clientId) &&
        account.hasClientSecret &&
        has(account.username) &&
        account.hasPassword &&
        has(account.storeId)
      )
    case "redx":
      return has(account.storeId) && account.hasAccessToken
    case "carrybee":
      return (
        has(account.clientId) &&
        account.hasClientSecret &&
        has(account.storeId) &&
        has(account.clientContext)
      )
    default:
      return false
  }
}

const inputClass =
  "h-9 w-full rounded-md border border-(--border-light) bg-white px-2.5 text-xs text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
const labelClass =
  "mb-1 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"

function codFor(target: DispatchTarget): number {
  return target.paymentStatus === "paid"
    ? 0
    : Math.max(0, target.total - (target.advance ?? 0))
}

export function DispatchCourierModal({
  open,
  targets,
  initialSlug = null,
  onClose,
  onDispatched,
}: DispatchCourierModalProps) {
  const accountsQuery = useCourierAccountsQuery()
  const [slug, setSlug] = useState<CourierSlug | null>(initialSlug)
  const [cityId, setCityId] = useState<number | undefined>()
  const [zoneId, setZoneId] = useState<number | undefined>()
  const [areaId, setAreaId] = useState<number | undefined>()
  const [areaName, setAreaName] = useState("")
  const [itemWeight, setItemWeight] = useState("0.5")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [bulkFailures, setBulkFailures] = useState<
    { orderNumber: string; error: string }[]
  >([])
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEscapeKey(onClose, open && !busy && !confirmOpen)

  useEffect(() => {
    if (!open) return
    setSlug(initialSlug)
    setCityId(undefined)
    setZoneId(undefined)
    setAreaId(undefined)
    setAreaName("")
    setItemWeight("0.5")
    setNote("")
    setBusy(false)
    setError(null)
    setLocationError(null)
    setBulkFailures([])
    setConfirmOpen(false)
  }, [open, initialSlug])

  const isBulk = targets.length > 1
  const primaryTarget = targets[0]
  const dispatchable = useMemo(
    () => (accountsQuery.data ?? []).filter(isDispatchableAccount),
    [accountsQuery.data]
  )
  const selectedAccount = dispatchable.find((account) => account.slug === slug)
  const needsLocation = slug === "pathao" || slug === "carrybee"
  const bulkSlug: "steadfast" | "pathao" | "carrybee" | null =
    slug === "redx" ? null : slug
  const bulkUnsupported = isBulk && slug === "redx"
  const tooManyBulk = isBulk && targets.length > 25
  const dispatchBlocked = bulkUnsupported || tooManyBulk
  const hasPending = targets.some((target) => target.orderStatus === "pending")
  const totalCod = targets.reduce((sum, target) => sum + codFor(target), 0)

  const citiesQuery = useQuery({
    queryKey: ["admin", "courier", "locations", slug ?? "", "cities"],
    queryFn: ({ signal }) => {
      if (!slug) throw new Error("Select a courier first.")
      return courierApi.getCities(slug, signal)
    },
    enabled: open && (slug === "pathao" || slug === "carrybee"),
    staleTime: 60 * 1000,
  })

  const zonesQuery = useQuery({
    queryKey: [
      "admin",
      "courier",
      "locations",
      slug ?? "",
      "zones",
      cityId ?? 0,
    ],
    queryFn: ({ signal }) => {
      if (!slug || !cityId) throw new Error("Select a city first.")
      return courierApi.getZones(slug, cityId, signal)
    },
    enabled: open && needsLocation && Boolean(cityId),
    staleTime: 60 * 1000,
  })

  const areasQuery = useQuery({
    queryKey: [
      "admin",
      "courier",
      "locations",
      slug ?? "",
      "areas",
      cityId ?? 0,
      zoneId ?? 0,
    ],
    queryFn: ({ signal }) => {
      if (!slug) throw new Error("Select a courier first.")
      return courierApi.getAreas(slug, { cityId, zoneId }, signal)
    },
    enabled: open && (slug === "redx" || (needsLocation && Boolean(zoneId))),
    staleTime: 60 * 1000,
  })

  const redxAreaOptions = useMemo(
    () =>
      (areasQuery.data ?? []).map((option) => ({
        value: String(option.id),
        label: option.districtName
          ? `${option.districtName} — ${option.name}`
          : option.name,
      })),
    [areasQuery.data]
  )

  function handleSlugChange(next: string) {
    setSlug(next ? (next as CourierSlug) : null)
    setCityId(undefined)
    setZoneId(undefined)
    setAreaId(undefined)
    setAreaName("")
    setError(null)
    setLocationError(null)
    setBulkFailures([])
  }

  function validateLocation(): string | null {
    if (!needsLocation || isBulk) return null
    if (slug === "pathao" && cityId && !zoneId) {
      return "Select a Zone for the chosen City, or clear the City to auto-detect."
    }
    if (slug === "carrybee" && (cityId || zoneId || areaId)) {
      if (!cityId || !zoneId || !areaId) {
        return "Select City, Zone and Area for a manual override, or clear the manual location."
      }
    }
    return null
  }

  function clearManualLocation() {
    setCityId(undefined)
    setZoneId(undefined)
    setAreaId(undefined)
    setAreaName("")
    setLocationError(null)
  }

  async function runDispatch(confirmFirst: boolean) {
    if (!slug || dispatchBlocked || targets.length === 0 || busy) return
    const locationProblem = validateLocation()
    if (locationProblem) {
      setLocationError(locationProblem)
      return
    }
    setLocationError(null)
    setBulkFailures([])
    setBusy(true)
    setError(null)
    try {
      if (isBulk) {
        if (!bulkSlug) return
        const result = await ordersApi.bulkDispatch({
          orderIds: targets.map((target) => target.id),
          courierSlug: bulkSlug,
          ...(itemWeight.trim() ? { itemWeight: Number(itemWeight) } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
          confirmFirst,
        })
        await onDispatched?.()
        if (result.failedCount > 0) {
          const failures = result.results
            .filter((item) => !item.ok)
            .map((item) => ({
              orderNumber: item.orderNumber,
              error: item.error ?? "Dispatch failed.",
            }))
          setBulkFailures(failures)
          setError(
            `${result.succeededCount} order(s) dispatched; ${result.failedCount} failed. ${failures[0]?.error ?? ""}`.trim()
          )
          return
        }
      } else if (primaryTarget) {
        const payload: DispatchOrderPayload = {
          courierSlug: slug,
          ...(cityId ? { cityId } : {}),
          ...(zoneId ? { zoneId } : {}),
          ...(areaId ? { areaId } : {}),
          ...(areaName ? { areaName } : {}),
          ...(itemWeight.trim() ? { itemWeight: Number(itemWeight) } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
          confirmFirst,
        }
        await ordersApi.dispatch(primaryTarget.id, payload)
        await onDispatched?.()
      }
      onClose()
    } catch (cause: unknown) {
      setError(getErrorMessage(cause, "Could not dispatch the order."))
    } finally {
      setBusy(false)
      setConfirmOpen(false)
    }
  }

  function handleSendClick() {
    if (!slug || dispatchBlocked || targets.length === 0 || busy) return
    if (hasPending) {
      setConfirmOpen(true)
      return
    }
    void runDispatch(false)
  }

  if (!open) return null

  return (
    <>
      <DialogShell
        title="Send to courier"
        subtitle={
          <p className="text-xs text-(--text-muted)">
            {isBulk
              ? `${targets.length} orders selected`
              : (primaryTarget?.orderNumber ?? "Order")}
          </p>
        }
        icon={<Truck className="size-4" aria-hidden="true" />}
        titleId="dispatch-courier-title"
        panelClassName="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) shadow-xl"
        closeDisabled={busy}
        onClose={onClose}
      >
        <form
          className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4"
          onSubmit={(event) => {
            event.preventDefault()
            handleSendClick()
          }}
        >
          {accountsQuery.isPending ? (
            <LoadingState className="py-6 text-center text-xs text-(--text-muted)">
              Loading courier accounts…
            </LoadingState>
          ) : dispatchable.length === 0 ? (
            <InlineNotice
              variant="error"
              message="No courier is enabled and configured. Add credentials in courier settings before dispatching."
              ariaLive="polite"
              dismissLabel="Dismiss"
              onDismiss={() => setError(null)}
              className="flex items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary)"
              dismissClassName="rounded px-1.5 py-0.5 text-(--text-muted)"
            />
          ) : null}

          {dispatchable.length > 0 ? (
            <Link
              to="/shop/settings/courier"
              className="text-xs font-medium text-primary hover:underline"
            >
              Manage courier settings
            </Link>
          ) : null}

          {!isBulk &&
          primaryTarget &&
          // primaryTarget.customerName ||
          // primaryTarget.customerPhone ||
          (primaryTarget.customerAddress || primaryTarget.deliveryArea) ? (
            <section className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2.5">
              <div className="flex items-center gap-2 text-(--text-primary)">
                <MapPin
                  className="size-3.5 text-(--text-muted)"
                  aria-hidden="true"
                />
                <h3 className="text-xs font-semibold">Delivery Address</h3>
              </div>
              {/* {(primaryTarget.customerName || primaryTarget.customerPhone) && (
                <p className="mt-1.5 text-xs font-medium text-(--text-primary)">
                  {[primaryTarget.customerName, primaryTarget.customerPhone]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )} */}
              {primaryTarget.customerAddress ? (
                <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">
                  {primaryTarget.customerAddress}
                </p>
              ) : null}
              {primaryTarget.deliveryArea ? (
                <span className="mt-2 inline-flex rounded-full border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-[11px] font-medium text-(--text-primary)">
                  {primaryTarget.deliveryArea}
                </span>
              ) : null}
            </section>
          ) : null}

          <div>
            <label htmlFor="dispatch-courier" className={labelClass}>
              Courier
            </label>
            <select
              id="dispatch-courier"
              value={slug ?? ""}
              onChange={(event) => handleSlugChange(event.target.value)}
              disabled={busy || dispatchable.length === 0}
              className={inputClass}
            >
              <option value="">Select courier</option>
              {dispatchable.map((account) => (
                <option key={account.slug} value={account.slug}>
                  {COURIER_LABELS[account.slug]}
                  {account.isSandbox ? " (Sandbox)" : ""}
                </option>
              ))}
            </select>
          </div>

          {selectedAccount?.isSandbox ? (
            <span className="inline-flex rounded bg-(--status-pending-bg) px-2 py-0.5 text-[11px] font-semibold text-(--status-pending-text)">
              Sandbox mode — parcels go to the test endpoint
            </span>
          ) : null}

          {bulkUnsupported ? (
            <InlineNotice
              variant="error"
              message="RedX supports single-order dispatch only (Area ID required)."
              ariaLive="polite"
              dismissLabel="Dismiss"
              onDismiss={() => setError(null)}
              className="flex items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary)"
              dismissClassName="rounded px-1.5 py-0.5 text-(--text-muted)"
            />
          ) : null}

          {tooManyBulk ? (
            <InlineNotice
              variant="error"
              message="Select up to 25 orders per bulk dispatch."
              ariaLive="polite"
              dismissLabel="Dismiss"
              onDismiss={() => setError(null)}
              className="flex items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary)"
              dismissClassName="rounded px-1.5 py-0.5 text-(--text-muted)"
            />
          ) : null}

          {isBulk &&
          !dispatchBlocked &&
          (slug === "pathao" || slug === "carrybee") ? (
            <p className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-muted)">
              Locations will be auto-resolved from each order's delivery
              address.
              {slug === "carrybee"
                ? " Unmatched addresses are reported individually — dispatch those singly with a manual location."
                : ""}
            </p>
          ) : null}

          {needsLocation && !isBulk ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="dispatch-city" className={labelClass}>
                  City
                </label>
                <AdminSearchSelect
                  id="dispatch-city"
                  value={cityId ? String(cityId) : ""}
                  options={(citiesQuery.data ?? []).map((option) => ({
                    value: String(option.id),
                    label: option.name,
                  }))}
                  onValueChange={(value) => {
                    setCityId(value ? Number(value) : undefined)
                    setZoneId(undefined)
                    setAreaId(undefined)
                    setAreaName("")
                    setLocationError(null)
                  }}
                  placeholder="Select city"
                  searchPlaceholder="Search city"
                  disabled={
                    busy ||
                    citiesQuery.isPending ||
                    (citiesQuery.data ?? []).length === 0
                  }
                />
              </div>
              <div>
                <label htmlFor="dispatch-zone" className={labelClass}>
                  Zone
                </label>
                <select
                  id="dispatch-zone"
                  value={zoneId ?? ""}
                  onChange={(event) => {
                    setZoneId(
                      event.target.value
                        ? Number(event.target.value)
                        : undefined
                    )
                    setAreaId(undefined)
                    setAreaName("")
                    setLocationError(null)
                  }}
                  disabled={busy || !cityId || zonesQuery.isPending}
                  className={inputClass}
                >
                  <option value="">No zone (auto-detect)</option>
                  {(zonesQuery.data ?? []).map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="dispatch-area" className={labelClass}>
                  Area {slug === "pathao" ? "(optional)" : ""}
                </label>
                <select
                  id="dispatch-area"
                  value={areaId ?? ""}
                  onChange={(event) => {
                    const selected = (areasQuery.data ?? []).find(
                      (option) => option.id === Number(event.target.value)
                    )
                    setAreaId(selected?.id)
                    setAreaName(selected?.name ?? "")
                  }}
                  disabled={busy || !zoneId || areasQuery.isPending}
                  className={inputClass}
                >
                  <option value="">
                    {slug === "pathao" ? "No area" : "Select area"}
                  </option>
                  {(areasQuery.data ?? []).map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          {needsLocation && !isBulk ? (
            <div className="space-y-1">
              <p className="text-[11px] text-(--text-muted)">
                {slug === "pathao"
                  ? "Optional — leave blank to auto-detect from customer address."
                  : "Optional — leave blank to auto-detect via Carrybee address lookup, or select manually to override."}
              </p>
              {slug === "carrybee" && (cityId || zoneId || areaId) ? (
                <button
                  type="button"
                  onClick={clearManualLocation}
                  disabled={busy}
                  className="text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Clear manual location
                </button>
              ) : null}
            </div>
          ) : null}

          {locationError ? (
            <InlineNotice
              variant="error"
              message={locationError}
              ariaLive="polite"
              dismissLabel="Dismiss"
              onDismiss={() => setLocationError(null)}
              className="flex items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary)"
              dismissClassName="rounded px-1.5 py-0.5 text-(--text-muted)"
            />
          ) : null}

          {(citiesQuery.isError ||
            zonesQuery.isError ||
            (needsLocation && areasQuery.isError)) &&
          !isBulk ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"
            >
              <span>
                {getErrorMessage(
                  citiesQuery.error ?? zonesQuery.error ?? areasQuery.error,
                  "Could not load courier locations."
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (citiesQuery.isError) void citiesQuery.refetch()
                  if (zonesQuery.isError) void zonesQuery.refetch()
                  if (areasQuery.isError) void areasQuery.refetch()
                }}
                className="shrink-0 font-medium underline"
              >
                Retry
              </button>
            </div>
          ) : null}

          {slug === "redx" && !isBulk ? (
            <div>
              <label htmlFor="dispatch-redx-area" className={labelClass}>
                Delivery area
              </label>
              <AdminSearchSelect
                id="dispatch-redx-area"
                value={areaId ? String(areaId) : ""}
                options={redxAreaOptions}
                onValueChange={(nextValue) => {
                  const selected = (areasQuery.data ?? []).find(
                    (option) => option.id === Number(nextValue)
                  )
                  setAreaId(selected?.id)
                  setAreaName(selected?.name ?? "")
                }}
                placeholder={
                  areasQuery.isPending
                    ? "Loading delivery areas…"
                    : "Select delivery area"
                }
                searchPlaceholder="Search area by name or district"
                emptyMessage="No matching delivery area."
                maxVisibleOptions={100}
                disabled={
                  busy ||
                  areasQuery.isPending ||
                  (areasQuery.data ?? []).length === 0
                }
              />
              {areasQuery.isPending ? (
                <LoadingState className="pt-2 text-xs text-(--text-muted)">
                  Loading areas…
                </LoadingState>
              ) : null}
              {areasQuery.isError ? (
                <div
                  role="alert"
                  className="mt-2 flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"
                >
                  <span>
                    {getErrorMessage(
                      areasQuery.error,
                      "Could not load RedX delivery areas."
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => void areasQuery.refetch()}
                    className="shrink-0 font-medium underline"
                  >
                    Retry
                  </button>
                </div>
              ) : !areasQuery.isPending &&
                (areasQuery.data ?? []).length === 0 ? (
                <p className="mt-1.5 text-xs text-(--text-muted)">
                  No delivery areas returned by RedX. Check your RedX token in
                  settings.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="dispatch-weight" className={labelClass}>
                Weight (kg)
              </label>
              <input
                id="dispatch-weight"
                type="number"
                min="0.1"
                max="50"
                step="0.1"
                value={itemWeight}
                onChange={(event) => setItemWeight(event.target.value)}
                disabled={busy}
                className={inputClass}
              />
            </div>
            <div>
              <p className={labelClass}>COD amount to collect</p>
              <p className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm font-semibold text-(--text-primary) tabular-nums">
                ৳{totalCod}
              </p>
              <p className="mt-1 text-[11px] text-(--text-muted)">
                {isBulk
                  ? "Calculated per order. Paid orders send 0."
                  : "Paid orders send 0; advances are deducted."}
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="dispatch-note" className={labelClass}>
              Note to courier
            </label>
            <textarea
              id="dispatch-note"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={busy}
              className="w-full rounded-md border border-(--border-light) bg-white px-2.5 py-2 text-xs text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-50"
            />
          </div>

          {error ? (
            <InlineNotice
              variant="error"
              message={error}
              ariaLive="assertive"
              dismissLabel="Dismiss"
              onDismiss={() => setError(null)}
              className="flex items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary)"
              dismissClassName="rounded px-1.5 py-0.5 text-(--text-muted)"
            />
          ) : null}

          {bulkFailures.length > 0 ? (
            <div className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-xs text-(--text-primary)">
              <p className="font-semibold">Failed orders</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {bulkFailures.slice(0, 10).map((failure) => (
                  <li key={failure.orderNumber}>
                    <span className="font-medium">{failure.orderNumber}</span>:{" "}
                    {failure.error}
                  </li>
                ))}
                {bulkFailures.length > 10 ? (
                  <li>…and {bulkFailures.length - 10} more.</li>
                ) : null}
              </ul>
            </div>
          ) : null}
        </form>

        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="admin-template-button admin-template-button--secondary disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSendClick}
            disabled={
              busy || !slug || dispatchBlocked || dispatchable.length === 0
            }
            className="admin-template-button admin-template-button--primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Sending…" : "Send to Courier"}
          </button>
        </div>
      </DialogShell>

      <ConfirmationDialog
        open={confirmOpen}
        title="Confirm pending order"
        description={PENDING_CONFIRM_PROMPT}
        variant="warning"
        confirmLabel="Confirm & send"
        cancelLabel="Go back"
        isPending={busy}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void runDispatch(true)}
      />
    </>
  )
}
