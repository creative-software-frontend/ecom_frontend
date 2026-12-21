import { useForm, Controller, type FieldPath } from "react-hook-form"
import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  MapPin,
  Smartphone,
  MessageSquare,
  Globe,
  ShieldCheck,
  Clock,
  Info,
  PackageCheck,
  Truck,
  CircleCheck,
  Ban,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from "lucide-react"
import type { ReactNode } from "react"
import { SettingsLayout, SettingsCard } from "../SettingsLayout"
import { FormToggle, FormUnitField } from "../SettingsField"
import { ErrorState } from "../../common/ErrorState"
import { InlineNotice } from "../../common/InlineNotice"
import { LoadingState } from "../../common/LoadingState"
import {
  useOrderSettingsQuery,
  useUpdateOrderSettingsMutation,
} from "../../../hooks/useSettingsQuery"
import { apiRequest, ApiError } from "../../../api/client"
import { getErrorMessage } from "../../../lib/errors"
import {
  orderSettingsSchema,
  type OrderSettingsFormValues,
} from "../../../schemas/orderSettingsSchema"
import type {
  OrderSettings,
  OrderStatusSmsSettings,
} from "../../../types/settings"
import { useAuth } from "../../../auth/AuthProvider"
import { can } from "../../../lib/permissions"

const FORM_FIELD_PATHS: readonly FieldPath<OrderSettingsFormValues>[] = [
  "duplicate_block.enabled",
  "duplicate_block.minutes",
  "location_fields.enabled",
  "delivery_charges.inside_dhaka",
  "delivery_charges.outside_dhaka",
  "delivery_charges.free_delivery_above",
  "status_sms.pending.enabled",
  "status_sms.pending.template",
  "status_sms.confirmed.enabled",
  "status_sms.confirmed.template",
  "status_sms.shipped.enabled",
  "status_sms.shipped.template",
  "status_sms.delivered.enabled",
  "status_sms.delivered.template",
  "status_sms.cancelled.enabled",
  "status_sms.cancelled.template",
  "status_sms.returned.enabled",
  "status_sms.returned.template",
  "mobile_verification.enabled",
  "sms_confirmation.enabled",
  "vpn_protection.enabled",
  "courier_protection.enabled",
  "courier_protection.min_success_ratio",
]

const DEFAULT_STATUS_SMS: OrderStatusSmsSettings = {
  pending: { enabled: false, template: "Pending Orders" },
  confirmed: { enabled: false, template: "Confirmed Orders" },
  shipped: { enabled: false, template: "Delivery Update" },
  delivered: { enabled: false, template: "Delivered Orders" },
  cancelled: { enabled: false, template: "Cancelled Orders" },
  returned: { enabled: false, template: "Returned Orders" },
}

function mergeStatusSms(
  input: Partial<OrderStatusSmsSettings> | undefined = undefined
): OrderStatusSmsSettings {
  return {
    pending: { ...DEFAULT_STATUS_SMS.pending, ...input?.pending },
    confirmed: { ...DEFAULT_STATUS_SMS.confirmed, ...input?.confirmed },
    shipped: { ...DEFAULT_STATUS_SMS.shipped, ...input?.shipped },
    delivered: { ...DEFAULT_STATUS_SMS.delivered, ...input?.delivered },
    cancelled: { ...DEFAULT_STATUS_SMS.cancelled, ...input?.cancelled },
    returned: { ...DEFAULT_STATUS_SMS.returned, ...input?.returned },
  }
}

function toFormValues(data: OrderSettings): OrderSettingsFormValues {
  return {
    ...data,
    status_sms: mergeStatusSms(data.status_sms),
  }
}

const EMPTY_ORDER_SETTINGS: OrderSettingsFormValues = {
  duplicate_block: { enabled: false, minutes: 15 },
  location_fields: { enabled: false },
  delivery_charges: {
    inside_dhaka: 0,
    outside_dhaka: 0,
    free_delivery_above: 0,
  },
  status_sms: mergeStatusSms(),
  mobile_verification: { enabled: false },
  sms_confirmation: { enabled: false },
  vpn_protection: { enabled: false },
  courier_protection: { enabled: false, min_success_ratio: 0 },
}

/* ================================================================
   ComingSoonCard — read-only card for beta features
   Disabled controls won't fire onChange, so dirty state stays clean.
   ================================================================ */

function ComingSoonCard({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-surface) opacity-80">
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <div className="flex min-w-0 items-center gap-2 sm:col-span-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-(--bg-table-header) text-(--text-muted)">
            {icon}
          </span>
          <h3 className="truncate text-sm font-semibold text-(--text-primary)">
            {title}
          </h3>
        </div>
        <span className="shrink-0 rounded-full bg-(--bg-table-header) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
          Coming soon
        </span>
      </div>
      <div className="space-y-3 px-4 pb-4">
        <p className="text-xs leading-relaxed text-(--text-muted)">
          {description}
        </p>
        {children}
      </div>
    </div>
  )
}

type OrderSmsStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned"

const ORDER_SMS_STATUS_OPTIONS: {
  id: OrderSmsStatus
  label: string
  description: string
  icon: ReactNode
  defaultTemplate: string
}[] = [
  {
    id: "pending",
    label: "Pending",
    description: "অর্ডার গ্রহণ হলে পাঠানো হবে",
    icon: <Clock className="size-3.5" />,
    defaultTemplate: "Pending Orders",
  },
  {
    id: "confirmed",
    label: "Confirmed",
    description: "অর্ডার কনফার্ম হলে পাঠানো হবে",
    icon: <PackageCheck className="size-3.5" />,
    defaultTemplate: "Confirmed Orders",
  },
  {
    id: "shipped",
    label: "Shipped",
    description: "অর্ডার কুরিয়ারে গেলে পাঠানো হবে",
    icon: <Truck className="size-3.5" />,
    defaultTemplate: "Delivery Update",
  },
  {
    id: "delivered",
    label: "Delivered",
    description: "ডেলিভারি সফল হলে পাঠানো হবে",
    icon: <CircleCheck className="size-3.5" />,
    defaultTemplate: "Delivered Orders",
  },
  {
    id: "cancelled",
    label: "Cancelled",
    description: "অর্ডার বাতিল হলে পাঠানো হবে",
    icon: <Ban className="size-3.5" />,
    defaultTemplate: "Cancelled Orders",
  },
  {
    id: "returned",
    label: "Returned",
    description: "অর্ডার রিটার্ন হলে পাঠানো হবে",
    icon: <RotateCcw className="size-3.5" />,
    defaultTemplate: "Returned Orders",
  },
]

const STATUS_SMS_FIELDS = {
  pending: {
    enabled: "status_sms.pending.enabled",
    template: "status_sms.pending.template",
  },
  confirmed: {
    enabled: "status_sms.confirmed.enabled",
    template: "status_sms.confirmed.template",
  },
  shipped: {
    enabled: "status_sms.shipped.enabled",
    template: "status_sms.shipped.template",
  },
  delivered: {
    enabled: "status_sms.delivered.enabled",
    template: "status_sms.delivered.template",
  },
  cancelled: {
    enabled: "status_sms.cancelled.enabled",
    template: "status_sms.cancelled.template",
  },
  returned: {
    enabled: "status_sms.returned.enabled",
    template: "status_sms.returned.template",
  },
} as const satisfies Record<
  OrderSmsStatus,
  {
    enabled: FieldPath<OrderSettingsFormValues>
    template: FieldPath<OrderSettingsFormValues>
  }
>

type SmsTemplateOption = {
  id: number | string
  name: string
}

/* ================================================================
   OrdersTab
   ================================================================ */

export default function OrdersTab() {
  const navigate = useNavigate()
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canUpdate = can(user, "settings", "update")
  const { data, isLoading, error, refetch } = useOrderSettingsQuery()
  const updateMutation = useUpdateOrderSettingsMutation()
  const [saveNotice, setSaveNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
  const [customTemplates, setCustomTemplates] = useState<SmsTemplateOption[]>(
    []
  )
  const [orderStatusSmsExpanded, setOrderStatusSmsExpanded] = useState(true)

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isDirty },
  } = useForm<OrderSettingsFormValues>({
    resolver: zodResolver(orderSettingsSchema),
    defaultValues: EMPTY_ORDER_SETTINGS,
  })

  // Sync API data into form once loaded (and after save via queryClient.setQueryData)
  useEffect(() => {
    if (data) reset(toFormValues(data))
  }, [data, reset])

  // Custom templates extend the three built-in options in every status select.
  useEffect(() => {
    const controller = new AbortController()

    void apiRequest<SmsTemplateOption[]>("/shop/settings/sms/templates", {
      signal: controller.signal,
    })
      .then((templates) => {
        setCustomTemplates(
          templates.filter(
            (template) =>
              typeof template.name === "string" && template.name.trim() !== ""
          )
        )
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return
        // Built-in templates remain available if custom templates fail to load.
        setCustomTemplates([])
      })

    return () => controller.abort()
  }, [])

  // Live toggle state drives conditional content visibility
  const duplicateBlockEnabled = watch("duplicate_block.enabled")
  const locationFieldsEnabled = watch("location_fields.enabled")
  const statusSmsValues = watch("status_sms")
  const enabledStatusSmsCount = Object.values(statusSmsValues ?? {}).filter(
    (item) => item?.enabled === true
  ).length
  const templateOptionNames = Array.from(
    new Set([
      "Pending Orders",
      "Confirmed Orders",
      "Delivery Update",
      "Delivered Orders",
      "Cancelled Orders",
      "Returned Orders",
      ...customTemplates.map((template) => template.name.trim()),
    ])
  )

  async function onSubmit(values: OrderSettingsFormValues) {
    if (!canUpdate) return
    setSaveNotice(null)
    try {
      await updateMutation.mutateAsync(values)
      // Server response updates cache -> useEffect resets form -> dirty cleared
      setSaveNotice({
        variant: "success",
        message: "Order settings saved.",
      })
    } catch (error) {
      const fieldErrors = error instanceof ApiError ? error.fieldErrors : null
      let mapped = false
      if (fieldErrors) {
        for (const field of FORM_FIELD_PATHS) {
          const message = fieldErrors[field]
          if (message) {
            setError(field, { type: "server", message })
            mapped = true
          }
        }
      }
      setSaveNotice({
        variant: "error",
        message: mapped
          ? "Please fix the highlighted fields and try again."
          : getErrorMessage(error, "Could not save order settings."),
      })
    }
  }

  return (
    <SettingsLayout
      activeTab="orders"
      isDirty={canUpdate && isDirty}
      isSaving={updateMutation.isPending}
      onDiscard={
        canUpdate ? () => data && reset(toFormValues(data)) : undefined
      }
      onSave={canUpdate ? handleSubmit(onSubmit) : undefined}
    >
      {saveNotice && (
        <InlineNotice
          message={saveNotice.message}
          variant={saveNotice.variant}
          className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
            saveNotice.variant === "success"
              ? "border-(--status-delivered-text) bg-(--status-delivered-bg) text-(--status-delivered-text)"
              : "border-(--status-cancelled-text) bg-(--status-cancelled-bg) text-(--status-cancelled-text)"
          }`}
          dismissLabel="Dismiss notice"
          onDismiss={() => setSaveNotice(null)}
        />
      )}

      {isLoading && (
        <LoadingState className="flex min-h-80 items-center justify-center text-sm text-(--text-muted)">
          Loading order settings…
        </LoadingState>
      )}

      {error && !isLoading && (
        <ErrorState
          message={`Failed to load order settings: ${getErrorMessage(error, "Unknown error")}`}
          onRetry={() => void refetch()}
          className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4 text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
        />
      )}

      {!isLoading && !error && (
        <>
          {/* ---------- Row 1: Duplicate block + Location fields ---------- */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Duplicate order block */}
            <SettingsCard
              title="Duplicate order block"
              description="Stop the same phone number from placing the same order again within a set time."
              badge={
                <Controller
                  control={control}
                  name="duplicate_block.enabled"
                  render={({ field }) => (
                    <FormToggle
                      checked={field.value}
                      disabled={!canUpdate}
                      onChange={field.onChange}
                      aria-label="Enable duplicate order block"
                    />
                  )}
                />
              }
            >
              {/* Minutes input hidden when disabled but value preserved on toggle back */}
              {duplicateBlockEnabled && (
                <div>
                  <FormUnitField
                    label="Block time (minutes)"
                    type="number"
                    leadingSlot={<Clock className="size-4" />}
                    trailingSlot="min"
                    hint="Default: 15m"
                    error={errors.duplicate_block?.minutes?.message}
                    disabled={!canUpdate}
                    {...register("duplicate_block.minutes", {
                      valueAsNumber: true,
                    })}
                  />
                  <p className="mt-2 flex items-start gap-1.5 text-xs text-(--text-muted)">
                    <Info className="mt-0.5 size-3 shrink-0" />
                    Repeated checkout with identical phone within this window
                    will be flagged as spam.
                  </p>
                </div>
              )}
            </SettingsCard>

            {/* Location fields */}
            <SettingsCard
              title="Location fields"
              description="Ask customers for their district and area at checkout."
              badge={
                <Controller
                  control={control}
                  name="location_fields.enabled"
                  render={({ field }) => (
                    <FormToggle
                      checked={field.value}
                      disabled={!canUpdate}
                      onChange={field.onChange}
                      aria-label="Enable location fields"
                    />
                  )}
                />
              }
            >
              {/* Preview box only shown when toggle is on */}
              {locationFieldsEnabled && (
                <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-(--text-primary)">
                    <MapPin className="size-3.5 text-primary" />
                    Active Administrative Hierarchy
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="rounded bg-(--bg-table-header) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
                      Division (বিভাগ)
                    </span>
                    <span className="rounded bg-(--bg-table-header) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
                      Zila (জেলা)
                    </span>
                    <span className="rounded bg-(--bg-table-header) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
                      Thana (থানা)
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-(--text-muted)">
                    Division, Zila, and Thana dropdowns enabled in checkout
                    form.
                  </p>
                </div>
              )}
            </SettingsCard>
          </div>

          {/* ---------- Delivery charges (wide card) ---------- */}
          <SettingsCard
            title="Delivery charges"
            description="Default shipping rates applied to customer cart based on courier delivery zones."
            badge={
              <span className="rounded-full bg-(--status-delivered-bg) px-2.5 py-1 text-xs font-medium whitespace-nowrap text-(--status-delivered-text)">
                Automated COD Rate
              </span>
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormUnitField
                label="Inside Dhaka"
                type="number"
                leadingSlot="৳"
                help="e.g. Dhanmondi, Gulshan, Mirpur, Uttara"
                error={errors.delivery_charges?.inside_dhaka?.message}
                disabled={!canUpdate}
                {...register("delivery_charges.inside_dhaka", {
                  valueAsNumber: true,
                })}
              />
              <FormUnitField
                label="Outside Dhaka"
                type="number"
                leadingSlot="৳"
                help="Chittagong, Sylhet, Steadfast / SA Paribahan"
                error={errors.delivery_charges?.outside_dhaka?.message}
                disabled={!canUpdate}
                {...register("delivery_charges.outside_dhaka", {
                  valueAsNumber: true,
                })}
              />
              <FormUnitField
                label="Free delivery above"
                type="number"
                leadingSlot="৳"
                badge={
                  <span className="rounded bg-(--bg-table-header) px-1.5 py-0.5 text-xs font-medium text-(--text-muted)">
                    Promo rule
                  </span>
                }
                help="Orders above ৳2,000 get ৳0 shipping"
                error={errors.delivery_charges?.free_delivery_above?.message}
                disabled={!canUpdate}
                {...register("delivery_charges.free_delivery_above", {
                  valueAsNumber: true,
                })}
              />
            </div>
          </SettingsCard>

          {/* ---------- Fraud & Verification Shields (beta section) ---------- */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-(--text-primary)">
                  Fraud & Verification Shields
                </h2>
                <span className="rounded bg-(--bg-table-header) px-2 py-0.5 text-xs font-semibold tracking-wider text-(--text-muted)">
                  BETA ROADMAP
                </span>
              </div>
              <span className="text-xs text-(--text-muted)">
                Upcoming automated courier safeguards
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {/* Order status SMS automation */}
              <div className="rounded-md border border-(--border-light) bg-(--bg-surface) md:col-span-2">
                <div
                  className={`flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center ${orderStatusSmsExpanded ? "border-b border-(--border-light)" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOrderStatusSmsExpanded((expanded) => !expanded)
                    }
                    aria-expanded={orderStatusSmsExpanded}
                    aria-controls="order-status-sms-content"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-(--primary-soft) text-(--primary)">
                      <MessageSquare className="size-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-(--text-primary)">
                        Order status SMS
                      </h3>
                      <p className="mt-0.5 text-xs text-(--text-muted)">
                        অর্ডারের প্রতিটি ধাপে customer-কে কী SMS পাঠানো হবে সেটি
                        ম্যানেজ করুন।
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate("/shop/settings/sms")}
                      className="inline-flex h-8 items-center rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:border-(--primary) hover:text-(--primary)"
                    >
                      Manage SMS templates
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOrderStatusSmsExpanded((expanded) => !expanded)
                      }
                      aria-expanded={orderStatusSmsExpanded}
                      aria-controls="order-status-sms-content"
                      aria-label={`${orderStatusSmsExpanded ? "Collapse" : "Expand"} Order status SMS`}
                      className="rounded p-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                    >
                      {orderStatusSmsExpanded ? (
                        <ChevronUp className="size-4" />
                      ) : (
                        <ChevronDown className="size-4" />
                      )}
                    </button>
                  </div>
                </div>

                {orderStatusSmsExpanded && (
                  <>
                    <div
                      id="order-status-sms-content"
                      className="grid gap-3 p-4 md:grid-cols-2"
                    >
                      {ORDER_SMS_STATUS_OPTIONS.map((status) => {
                        const fields = STATUS_SMS_FIELDS[status.id]
                        const templateValue =
                          statusSmsValues?.[status.id]?.template ??
                          status.defaultTemplate
                        const templateOptions = templateOptionNames.includes(
                          templateValue
                        )
                          ? templateOptionNames
                          : [templateValue, ...templateOptionNames]

                        return (
                          <div
                            key={status.id}
                            className="grid gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="flex size-7 items-center justify-center rounded-md bg-(--bg-table-header) text-(--text-muted)">
                                {status.icon}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-(--text-primary)">
                                  {status.label}
                                </p>
                                <p className="text-xs text-(--text-muted)">
                                  {status.description}
                                </p>
                              </div>
                            </div>

                            <Controller
                              control={control}
                              name={fields.template}
                              render={({ field }) => (
                                <div className="min-w-0">
                                  <select
                                    value={field.value ?? ""}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                    ref={field.ref}
                                    disabled={
                                      !canUpdate ||
                                      statusSmsValues?.[status.id]?.enabled !==
                                        true
                                    }
                                    className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-xs text-(--text-primary) outline-none disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={`${status.label} SMS template`}
                                  >
                                    {templateOptions.map((name) => (
                                      <option key={name} value={name}>
                                        {name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            />

                            <Controller
                              control={control}
                              name={fields.enabled}
                              render={({ field }) => (
                                <div className="flex items-center justify-end">
                                  <FormToggle
                                    checked={field.value ?? false}
                                    disabled={!canUpdate}
                                    onChange={field.onChange}
                                    aria-label={`Enable ${status.label} SMS`}
                                  />
                                </div>
                              )}
                            />
                          </div>
                        )
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border-light) px-4 py-3">
                      <p className="text-xs text-(--text-muted)">
                        SMS পাঠানো হয় অর্ডার status বদলালে। প্রতিটি attempt SMS
                        logs-এ সংরক্ষণ করা হয়।
                      </p>
                      <span className="rounded-full bg-(--status-delivered-bg) px-2.5 py-1 text-xs font-medium text-(--status-delivered-text)">
                        {enabledStatusSmsCount} statuses enabled
                      </span>
                    </div>
                  </>
                )}
              </div>
              {/* Mobile number verification */}
              <ComingSoonCard
                icon={<Smartphone className="size-4" />}
                title="Mobile number verification"
                description="Send 4-digit OTP via SMS before order confirmation to verify phone authenticity."
              >
                <div className="flex items-end justify-between gap-2">
                  <span className="text-xs text-(--text-muted)">
                    OTP Provider: Greenweb / Banglalink
                  </span>
                  <FormToggle
                    checked={false}
                    onChange={() => undefined}
                    disabled
                    aria-label="Mobile verification (coming soon)"
                  />
                </div>
              </ComingSoonCard>
              {/* VPN protection */}
              <ComingSoonCard
                icon={<Globe className="size-4" />}
                title="VPN protection"
                description="Block checkout requests originating from non-Bangladesh IP addresses and data center VPNs."
              >
                <div className="flex items-end justify-between gap-2">
                  <span className="text-xs text-(--text-muted)">
                    Geo-fence: Bangladesh (.bd) ASN
                  </span>
                  <FormToggle
                    checked={false}
                    onChange={() => undefined}
                    disabled
                    aria-label="VPN protection (coming soon)"
                  />
                </div>
              </ComingSoonCard>

              {/* Courier protection — has a disabled read-only input */}
              <ComingSoonCard
                icon={<ShieldCheck className="size-4" />}
                title="Courier protection"
                description="Cross-check customer phone against courier fraud database (Steadfast/Pathao return ratio)."
              >
                {/* Preset to 65 but read-only until feature ships */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-(--text-primary)">
                    Minimum success ratio (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      value={65}
                      readOnly
                      disabled
                      className="block h-9 w-full cursor-not-allowed rounded-md border border-transparent bg-(--bg-app) pr-8 pl-3 text-right text-sm text-(--text-muted) tabular-nums"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-(--text-muted)">
                      %
                    </span>
                  </div>
                </div>
              </ComingSoonCard>
            </div>
          </section>
        </>
      )}
    </SettingsLayout>
  )
}
