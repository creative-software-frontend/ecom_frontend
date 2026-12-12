import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { DialogShell } from "../common/DialogShell"
import { Save, AlertCircle, Store, Info, Lock } from "lucide-react"
import { FieldError } from "../settings/SettingsField"
import { useUpdateShopMutation } from "../../hooks/useAdminUsers"
import { useEscapeKey } from "../../hooks/useEscapeKey"
import { getErrorMessage } from "../../lib/errors"
import { ApiError } from "../../api/client"
import type { SuperAdminShopListItem } from "../../types/superAdmin"
import { BD_DIVISIONS, isBdDivision } from "../../lib/divisions"

// Slug is locked (URL preservation), status via quick action
const editShopSchema = z.object({
  name: z.string().trim().min(1, "Shop name is required").max(150),
  mobile: z
    .string()
    .trim()
    .refine(
      (v) => !v || /^01[3-9]\d{8}$/.test(v),
      "Enter a valid BD mobile number"
    )
    .optional(),
  division: z.enum(BD_DIVISIONS),
  ownerName: z.string().trim().max(120).optional(),
  orderFee: z.coerce
    .number({ error: "Order fee must be a number" })
    .min(0, "Order fee cannot be negative"),
  smsBalance: z.coerce
    .number({ error: "SMS balance must be a number" })
    .min(0, "SMS balance cannot be negative"),
})

type EditShopFormValues = z.input<typeof editShopSchema>
type EditShopSubmitValues = z.output<typeof editShopSchema>

type EditShopDrawerProps = {
  open: boolean
  shop: SuperAdminShopListItem | null
  onClose: () => void
  onSuccess: (message: string) => void
}

export function EditShopDrawer({
  open,
  shop,
  onClose,
  onSuccess,
}: EditShopDrawerProps) {
  const mutation = useUpdateShopMutation()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<EditShopFormValues, unknown, EditShopSubmitValues>({
    resolver: zodResolver(editShopSchema),
  })

  useEffect(() => {
    if (open && shop) {
      reset({
        name: shop.name,
        mobile: shop.ownerMobile === "N/A" ? "" : shop.ownerMobile,
        division: isBdDivision(shop.division) ? shop.division : "Dhaka",
        ownerName: shop.ownerName === "N/A" ? "" : shop.ownerName,
        orderFee: shop.orderFee,
        smsBalance: shop.smsBalance,
      })
    }
  }, [open, shop, reset])

  useEscapeKey(onClose, open && !isSubmitting)

  if (!open || !shop) return null

  async function onSubmit(values: EditShopSubmitValues) {
    if (!shop) return
    try {
      await mutation.mutateAsync({
        id: shop.id,
        data: {
          name: values.name,
          mobile: values.mobile || undefined,
          division: values.division,
          ownerName: values.ownerName,
          orderFee: values.orderFee,
          smsBalance: values.smsBalance,
        },
      })
      onSuccess(`Shop "${values.name}" updated.`)
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        let mapped = false
        for (const [field, msg] of Object.entries(err.fieldErrors)) {
          if (
            ["name", "mobile", "division", "ownerName", "orderFee", "smsBalance"].includes(
              field
            )
          ) {
            setError(
              field as
                | "name"
                | "mobile"
                | "division"
                | "ownerName"
                | "orderFee"
                | "smsBalance",
              {
                type: "server",
                message: msg,
              }
            )
            mapped = true
          }
        }
        if (!mapped) setError("root", { type: "server", message: err.message })
      } else {
        setError("root", {
          type: "server",
          message: getErrorMessage(err, "Failed to update shop"),
        })
      }
    }
  }

  return (
    <DialogShell
      title="Edit Shop"
      titleId="edit-shop-title"
      placement="drawer"
      subtitle={
        <p className="font-mono text-xs text-(--text-muted)">{shop.slug}</p>
      }
      icon={<Store className="size-4" />}
      closeDisabled={isSubmitting}
      onClose={onClose}
    >
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {errors.root && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span>{errors.root.message}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
              Shop Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Dhaka Lifestyle Store"
              className="block h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm transition-all outline-none focus:border-(--primary) focus:bg-(--bg-surface)"
              {...register("name")}
            />
            {errors.name && <FieldError>{errors.name.message}</FieldError>}
            <p className="mt-1 flex items-start gap-1 text-xs text-(--text-muted)">
              <Info className="mt-0.5 size-3 shrink-0" />
              Changing the name does not change the URL slug — existing links
              stay valid.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
              Owner Name{" "}
              <span className="text-xs font-normal text-(--text-muted)">
                (optional)
              </span>
            </label>
            <input
              type="text"
              placeholder="e.g. Abdur Razzaq"
              className="block h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm transition-all outline-none focus:border-(--primary) focus:bg-(--bg-surface)"
              {...register("ownerName")}
            />
            {errors.ownerName && (
              <FieldError>{errors.ownerName.message}</FieldError>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
              Division
            </label>
            <select
              className="block h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
              {...register("division")}
            >
              {BD_DIVISIONS.map((division) => (
                <option key={division} value={division}>
                  {division}
                </option>
              ))}
            </select>
            {errors.division && (
              <FieldError>{errors.division.message}</FieldError>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
              Mobile Number{" "}
              <span className="text-xs font-normal text-(--text-muted)">
                (optional)
              </span>
            </label>
            <input
              type="tel"
              placeholder="017XXXXXXXX"
              className="block h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm transition-all outline-none focus:border-(--primary) focus:bg-(--bg-surface)"
              {...register("mobile")}
            />
            {errors.mobile && <FieldError>{errors.mobile.message}</FieldError>}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
              Order Fee (BDT) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              className="block h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm tabular-nums transition-all outline-none focus:border-(--primary) focus:bg-(--bg-surface)"
              {...register("orderFee", { valueAsNumber: true })}
            />
            {errors.orderFee && <FieldError>{errors.orderFee.message}</FieldError>}
            <p className="mt-1 text-xs text-(--text-muted)">
              Deducted from the shop balance for each order placed.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
              SMS Balance (BDT) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              className="block h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm tabular-nums transition-all outline-none focus:border-(--primary) focus:bg-(--bg-surface)"
              {...register("smsBalance", { valueAsNumber: true })}
            />
            {errors.smsBalance && (
              <FieldError>{errors.smsBalance.message}</FieldError>
            )}
            <p className="mt-1 text-xs text-(--text-muted)">
              Current SMS balance available for this shop.
            </p>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-2.5 text-xs text-(--text-muted)">
            <span className="flex items-center gap-1.5">
              <Lock className="size-3 shrink-0" />
              URL slug and status are managed separately.
            </span>
          </div>
        </div>

        <div className="flex justify-between gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !isDirty}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:opacity-50"
          >
            <Save className="size-3.5" />
            {isSubmitting ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}
