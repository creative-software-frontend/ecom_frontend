import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Layers } from "lucide-react"
import { DialogShell } from "../common/DialogShell"
import { InlineNotice } from "../common/InlineNotice"
import { FieldError, FormToggle } from "../settings/SettingsField"
import { useEscapeKey } from "../../hooks/useEscapeKey"
import type { VariantOptionWriteInput } from "../../types/catalog"

const createVariantOptionSchema = z.object({
  attribute: z.enum(["size", "color"]),
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(50, "Name must be 50 characters or fewer."),
  isActive: z.boolean(),
})

type CreateVariantOptionFormValues = z.infer<typeof createVariantOptionSchema>

const EMPTY: CreateVariantOptionFormValues = {
  attribute: "size",
  name: "",
  isActive: true,
}

type CreateVariantOptionModalProps = {
  open: boolean
  isPending?: boolean
  error?: string | null
  fieldErrors?: Record<string, string> | null
  onClearError?: () => void
  onClose: () => void
  onSubmit: (input: VariantOptionWriteInput) => Promise<void> | void
}

export function CreateVariantOptionModal({
  open,
  isPending = false,
  error,
  fieldErrors,
  onClearError,
  onClose,
  onSubmit,
}: CreateVariantOptionModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateVariantOptionFormValues>({
    resolver: zodResolver(createVariantOptionSchema),
    defaultValues: EMPTY,
  })

  useEffect(() => {
    if (open) reset(EMPTY)
  }, [open, reset])

  useEffect(() => {
    if (!open || !fieldErrors) return
    for (const field of ["attribute", "name"] as const) {
      const message = fieldErrors[field]
      if (message) setError(field, { type: "server", message })
    }
  }, [fieldErrors, open, setError])

  const busy = isSubmitting || isPending
  useEscapeKey(onClose, open && !busy)

  if (!open) return null

  const submitForm = async (values: CreateVariantOptionFormValues) => {
    await onSubmit({
      attribute: values.attribute,
      name: values.name,
      isActive: values.isActive,
    })
  }

  const isActiveValue = watch("isActive")
  const attributeValue = watch("attribute")

  return (
    <DialogShell
      title="Add Variant Option"
      icon={<Layers className="size-4" />}
      closeButtonClassName="rounded p-1 text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary) disabled:opacity-50"
      closeDisabled={busy}
      onClose={onClose}
    >
      <form
        onSubmit={handleSubmit(submitForm)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {error && (
            <InlineNotice
              message={error}
              variant="error"
              ariaLive="assertive"
              dismissLabel="Dismiss error"
              onDismiss={onClearError ?? (() => undefined)}
              className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
            />
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
              Attribute <span className="text-red-500">*</span>
            </label>
            <select
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
              {...register("attribute")}
            >
              <option value="size">Size</option>
              <option value="color">Color</option>
            </select>
            {errors.attribute && (
              <FieldError>{errors.attribute.message}</FieldError>
            )}
            <p className="mt-1 text-xs text-(--text-muted)">
              Attribute is locked after creation.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
              Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder={attributeValue === "size" ? "e.g. XL" : "e.g. Navy"}
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
              {...register("name")}
            />
            {errors.name && <FieldError>{errors.name.message}</FieldError>}
            <p className="mt-1 text-xs text-(--text-muted)">
              URL slug will be auto-generated from this name.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2">
            <div>
              <p className="text-xs font-semibold text-(--text-primary)">
                Active
              </p>
              <p className="text-xs text-(--text-muted)">
                Show this option in product forms immediately
              </p>
            </div>
            <FormToggle
              checked={isActiveValue}
              onChange={(value) => setValue("isActive", value)}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-8 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white hover:bg-(--primary-hover) disabled:opacity-50"
          >
            <Layers className="size-3.5" />
            {busy ? "Creating..." : "Create Option"}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}
