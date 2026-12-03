import { useEffect, useRef, useState } from "react"
import {
  useForm,
  useFieldArray,
  Controller,
  type FieldPath,
} from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import {
  GripVertical,
  Trash2,
  Link as LinkIcon,
  ImagePlus,
  Loader2,
  Megaphone,
  AlertTriangle,
  Truck,
  ShoppingCart,
} from "lucide-react"
import { SettingsLayout, SettingsCard } from "../SettingsLayout"
import { SortableList } from "../SortableList"
import { InlineNotice } from "../../common/InlineNotice"
import { ErrorState } from "../../common/ErrorState"
import { LoadingState } from "../../common/LoadingState"
import { FormToggle, FormColorPicker, FieldError } from "../SettingsField"
import { uploadImage } from "../../../api/uploadApi"
import {
  useStorefrontSettingsQuery,
  useUpdateStorefrontSettingsMutation,
} from "../../../hooks/useSettingsQuery"
import { ApiError } from "../../../api/client"
import { getErrorMessage } from "../../../lib/errors"
import {
  IMAGE_ACCEPT_ATTRIBUTE,
  validateImageFile,
} from "../../../lib/imageUpload"
import { storefrontSchema } from "../../../schemas/storefrontSchema"
import type { StorefrontSettings } from "../../../types/settings"
import { useAuth } from "../../../auth/AuthProvider"
import { can } from "../../../lib/permissions"

type FormValues = z.input<typeof storefrontSchema>

const FORM_FIELD_PATHS: readonly FieldPath<FormValues>[] = [
  "announcement.enabled",
  "announcement.marquee_text",
  "announcement.order_note",
  "brand_colors.primary",
  "brand_colors.background",
]

const EMPTY_STOREFRONT: FormValues = {
  announcement: { enabled: false, marquee_text: "", order_note: "" },
  banners: [],
  brand_colors: { primary: "", background: "" },
}

/* ================================================================
   BannerThumb — image preview with dimension badge
   ================================================================ */

function BannerThumb({ src, alt }: { src: string | null; alt: string }) {
  return (
    <div className="relative aspect-8/3 w-full overflow-hidden rounded-md border border-(--border-light) bg-(--bg-table-header) md:w-32">
      {src ? (
        <img
          src={src}
          alt={alt}
          className="size-full object-cover"
          loading="lazy"
        />
      ) : (
        <div className="flex size-full items-center justify-center text-xs font-medium text-(--text-muted)">
          No image
        </div>
      )}
      <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums">
        1600 × 600
      </span>
    </div>
  )
}

/* ================================================================
   Storefront Tab
   ================================================================ */

export default function StorefrontTab() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canUpdate = can(user, "settings", "update")
  const { data, isLoading, error, refetch } = useStorefrontSettingsQuery()
  const updateMutation = useUpdateStorefrontSettingsMutation()
  const [saveNotice, setSaveNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(storefrontSchema),
    defaultValues: EMPTY_STOREFRONT,
  })

  // Sync API data into form once loaded (and after save via queryClient.setQueryData).
  // useFieldArray picks up server-assigned banner IDs (numeric -> string) on reset.
  useEffect(() => {
    if (data) reset(data)
  }, [data, reset])

  const { fields, append, remove, move } = useFieldArray({
    control,
    name: "banners",
  })

  const bannerInputRef = useRef<HTMLInputElement>(null)
  const changeTargetIndexRef = useRef<number | null>(null)
  const [bannerUploading, setBannerUploading] = useState(false)
  const [bannerUploadError, setBannerUploadError] = useState<string | null>(
    null
  )

  function openBannerPicker(index?: number) {
    changeTargetIndexRef.current = index ?? null
    bannerInputRef.current?.click()
  }

  async function handleBannerUpload(files: FileList | null) {
    if (!canUpdate) return
    const file = files?.[0]
    if (bannerInputRef.current) bannerInputRef.current.value = ""
    const targetIndex = changeTargetIndexRef.current
    changeTargetIndexRef.current = null
    if (!file) return

    const validationMessage = validateImageFile(file)
    if (validationMessage) {
      setBannerUploadError(validationMessage)
      return
    }
    if (targetIndex === null && fields.length >= 10) {
      setBannerUploadError("You can add up to 10 banners.")
      return
    }

    setBannerUploadError(null)
    setBannerUploading(true)
    try {
      const result = await uploadImage(file, "banners")
      if (targetIndex === null) {
        append({
          id: `b${Date.now()}`,
          image: result.url,
          alt: "",
          link: "",
          active: true,
        })
      } else {
        setValue(`banners.${targetIndex}.image`, result.url, {
          shouldDirty: true,
          shouldValidate: true,
        })
      }
    } catch (error: unknown) {
      setBannerUploadError(
        error instanceof Error
          ? error.message
          : "Upload failed. Please try again."
      )
    } finally {
      setBannerUploading(false)
    }
  }

  const marqueeText = watch("announcement.marquee_text") ?? ""
  const orderNote = watch("announcement.order_note") ?? ""
  const announcementEnabled = watch("announcement.enabled")
  const brandPrimary = watch("brand_colors.primary")
  const brandBackground = watch("brand_colors.background")

  const marqueeDisplay =
    marqueeText || "Your announcement text will appear here…"

  async function onSubmit(values: FormValues) {
    if (!canUpdate) return
    setSaveNotice(null)
    const payload: StorefrontSettings = {
      ...values,
      banners: values.banners.map((banner) => ({
        id: banner.id,
        image: banner.image,
        alt: banner.alt ?? "",
        link: banner.link,
        active: banner.active ?? true,
      })),
    }
    try {
      await updateMutation.mutateAsync(payload)
      // Server response updates cache -> useEffect resets form -> dirty cleared
      setSaveNotice({
        variant: "success",
        message: "Storefront settings saved.",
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
        for (const [path, message] of Object.entries(fieldErrors)) {
          const bannerMatch = /^banners\.(\d+)\.(image|alt|link|active)$/.exec(
            path
          )
          if (!bannerMatch) continue
          const field =
            `banners.${bannerMatch[1]}.${bannerMatch[2]}` as FieldPath<FormValues>
          setError(field, { type: "server", message })
          mapped = true
        }
      }
      setSaveNotice({
        variant: "error",
        message: mapped
          ? "Please fix the highlighted fields and try again."
          : getErrorMessage(error, "Could not save storefront settings."),
      })
    }
  }

  return (
    <SettingsLayout
      activeTab="storefront"
      isDirty={canUpdate && isDirty}
      isSaving={updateMutation.isPending}
      onDiscard={canUpdate ? () => data && reset(data) : undefined}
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
          Loading storefront settings…
        </LoadingState>
      )}

      {error && !isLoading && (
        <ErrorState
          message={`Failed to load storefront settings: ${getErrorMessage(error, "Unknown error")}`}
          onRetry={() => void refetch()}
          className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4 text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
        />
      )}

      {!isLoading && !error && (
        <>
          {/* ---------------- Announcement bar ---------------- */}
          <SettingsCard
            title="Announcement bar"
            description="Top notification banner displayed above the header on all storefront pages."
            badge={
              canUpdate ? (
                <Controller
                  control={control}
                  name="announcement.enabled"
                  render={({ field }) => (
                    <FormToggle
                      checked={field.value}
                      onChange={field.onChange}
                      aria-label="Show announcement bar"
                    />
                  )}
                />
              ) : undefined
            }
          >
            {/* Marquee text */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="marquee"
                  className="text-xs font-semibold text-(--text-primary)"
                >
                  Marquee text
                </label>
                <span className="text-xs text-(--text-muted)">
                  Supports emojis and Bengali
                </span>
              </div>
              <textarea
                id="marquee"
                rows={2}
                maxLength={200}
                placeholder="Write a short announcement…"
                className="block w-full resize-y rounded-md border border-transparent bg-(--bg-app) px-3 py-2 text-sm text-(--text-primary) transition-all outline-none hover:border-(--border-hover) focus:border-primary focus:bg-(--bg-surface) focus:ring-2 focus:ring-(--primary)/20"
                aria-invalid={Boolean(errors.announcement?.marquee_text)}
                readOnly={!canUpdate}
                {...register("announcement.marquee_text")}
              />
              <div className="mt-1 flex items-center justify-between text-xs text-(--text-muted)">
                <span>
                  {errors.announcement?.marquee_text?.message ? (
                    <FieldError>
                      {errors.announcement.marquee_text.message}
                    </FieldError>
                  ) : (
                    "Tip: keep under 120 characters for mobile"
                  )}
                </span>
                <span className="tabular-nums">{marqueeText.length}/200</span>
              </div>
            </div>

            {/* Live preview — seamless marquee loop */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  Live store preview
                </span>
                <span className="flex items-center gap-1 text-xs text-(--text-muted)">
                  <Megaphone className="size-3" />
                  Real-time rendered
                </span>
              </div>
              <div
                className={`flex items-center gap-2 overflow-hidden rounded-md px-3 py-2 text-xs font-medium text-white transition-opacity ${
                  announcementEnabled
                    ? "bg-primary"
                    : "bg-(--text-muted) opacity-40"
                }`}
              >
                <div className="min-w-0 flex-1 overflow-hidden">
                  <span className="admin-marquee">
                    <span className="pr-16">{marqueeDisplay}</span>
                    <span className="pr-16" aria-hidden="true">
                      {marqueeDisplay}
                    </span>
                  </span>
                </div>
                <span className="ml-auto shrink-0 rounded bg-white/20 px-2 py-0.5 text-xs font-bold">
                  BD COD
                </span>
              </div>
            </div>

            {/* Order note */}
            <div>
              <label
                htmlFor="order-note"
                className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
              >
                Order note
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-amber-500">
                  <AlertTriangle className="size-4" />
                </span>
                <input
                  id="order-note"
                  type="text"
                  maxLength={160}
                  placeholder="Shown above the checkout order form"
                  className="block h-9 w-full rounded-md border border-transparent bg-(--bg-app) pr-3 pl-9 text-sm text-(--text-primary) transition-all outline-none hover:border-(--border-hover) focus:border-primary focus:bg-(--bg-surface) focus:ring-2 focus:ring-(--primary)/20"
                  readOnly={!canUpdate}
                  {...register("announcement.order_note")}
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-(--text-muted)">
                <span>
                  Shown to customers directly above the checkout order
                  confirmation form.
                </span>
                <span className="shrink-0 tabular-nums">
                  {orderNote.length}/160
                </span>
              </div>
            </div>
          </SettingsCard>

          {/* ---------------- Banners ---------------- */}
          <SettingsCard
            title="Banners"
            description="Hero carousel banners on the homepage. Drag to reorder. Recommended size 1600 × 600."
            badge={
              <span className="rounded-full bg-(--bg-table-header) px-2.5 py-1 text-xs font-medium text-(--text-muted)">
                {fields.length} {fields.length === 1 ? "banner" : "banners"}
              </span>
            }
          >
            <input
              ref={bannerInputRef}
              type="file"
              accept={IMAGE_ACCEPT_ATTRIBUTE}
              className="sr-only"
              disabled={bannerUploading}
              onChange={(event) => void handleBannerUpload(event.target.files)}
              aria-label="Upload banner image"
            />
            {fields.length > 0 && (
              <SortableList
                items={fields}
                onReorder={(oldIndex, newIndex) => move(oldIndex, newIndex)}
              >
                {(
                  _field,
                  index,
                  { attributes, listeners, setActivatorNodeRef }
                ) => {
                  const bannerValue = watch(`banners.${index}`)
                  const linkError = errors.banners?.[index]?.link?.message

                  return (
                    <div className="mb-3 flex flex-col gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3 md:flex-row md:items-start">
                      {/* Single drag handle — position via CSS only */}
                      {canUpdate && (
                        <button
                          type="button"
                          ref={setActivatorNodeRef}
                          {...attributes}
                          {...listeners}
                          className="cursor-grab touch-none self-start text-(--text-muted) transition-colors hover:text-(--text-primary) active:cursor-grabbing md:mt-1"
                          aria-label={`Drag to reorder banner ${index + 1}`}
                        >
                          <GripVertical className="size-4" />
                        </button>
                      )}

                      {/* Image */}
                      <div className="w-full md:w-32 md:shrink-0">
                        <BannerThumb
                          src={bannerValue?.image ?? null}
                          alt={bannerValue?.alt || `Banner ${index + 1}`}
                        />
                      </div>

                      {/* Info column */}
                      <div className="min-w-0 flex-1 space-y-2">
                        {/* Title + remove */}
                        <div className="flex items-start gap-2">
                          <span className="flex-1 truncate text-sm font-semibold text-(--text-primary)">
                            Banner #{index + 1}
                            {bannerValue?.alt ? ` • ${bannerValue.alt}` : ""}
                          </span>
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => remove(index)}
                              className="shrink-0 rounded p-1 text-(--text-muted) transition-colors hover:bg-(--status-cancelled-bg) hover:text-(--status-cancelled-text)"
                              aria-label={`Remove banner ${index + 1}`}
                            >
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </div>

                        {/* Replace this banner's image — no URL input */}
                        {canUpdate && (
                          <button
                            type="button"
                            disabled={bannerUploading}
                            onClick={() => openBannerPicker(index)}
                            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
                          >
                            <ImagePlus className="size-3.5" />
                            Change image
                          </button>
                        )}

                        {/* Link + active toggle */}
                        <div className="flex items-center gap-2">
                          {/* Inline link input — no empty label spacing */}
                          <div className="min-w-0 flex-1">
                            <div className="relative">
                              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-(--text-muted)">
                                <LinkIcon className="size-4" />
                              </span>
                              <input
                                type="url"
                                placeholder="https://example.com"
                                className="block h-9 w-full rounded-md border border-transparent bg-(--bg-app) pr-3 pl-9 text-sm text-(--text-primary) transition-all outline-none hover:border-(--border-hover) focus:border-primary focus:bg-(--bg-surface) focus:ring-2 focus:ring-(--primary)/20"
                                aria-invalid={Boolean(linkError)}
                                aria-label={`Banner ${index + 1} link`}
                                readOnly={!canUpdate}
                                {...register(`banners.${index}.link`)}
                              />
                            </div>
                            {linkError && <FieldError>{linkError}</FieldError>}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-xs font-medium text-(--text-muted)">
                              Active
                            </span>
                            {canUpdate && (
                              <Controller
                                control={control}
                                name={`banners.${index}.active`}
                                render={({ field: f }) => (
                                  <FormToggle
                                    checked={f.value ?? true}
                                    onChange={f.onChange}
                                    aria-label={`Banner ${index + 1} active`}
                                  />
                                )}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                }}
              </SortableList>
            )}

            {/* Add banner */}
            {canUpdate && (
              <button
                type="button"
                disabled={bannerUploading || fields.length >= 10}
                onClick={() => openBannerPicker()}
                className="flex w-full flex-col items-center gap-1 rounded-md border-2 border-dashed border-(--border-light) bg-(--bg-surface) px-4 py-6 text-center transition-colors hover:border-(--primary)/40 hover:bg-(--bg-surface-hover) disabled:opacity-50"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-(--bg-table-header) text-primary">
                  {bannerUploading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ImagePlus className="size-4" />
                  )}
                </span>
                <span className="text-sm font-medium text-(--text-primary)">
                  {bannerUploading
                    ? "Uploading banner..."
                    : fields.length >= 10
                      ? "Maximum 10 banners reached"
                      : "Upload new banner"}
                </span>
                <span className="text-xs text-(--text-muted)">
                  PNG, JPG or WebP (max 5 MB) • Recommended 1600 × 600 px
                </span>
              </button>
            )}
            {bannerUploadError && (
              <InlineNotice
                message={bannerUploadError}
                variant="error"
                ariaLive="assertive"
                dismissLabel="Dismiss banner upload error"
                onDismiss={() => setBannerUploadError(null)}
                className="mt-3 flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
              />
            )}
          </SettingsCard>

          {/* ---------------- Brand colors ---------------- */}
          <SettingsCard
            title="Brand colors"
            description="Customize primary accent colors and page surfaces across customer checkout."
          >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {canUpdate ? (
                <div className="space-y-4">
                  <FormColorPicker
                    label="Primary color"
                    hint="Accent & CTAs"
                    value={brandPrimary}
                    onChange={(v) =>
                      setValue("brand_colors.primary", v, { shouldDirty: true })
                    }
                    onReset={() =>
                      setValue("brand_colors.primary", "#0D9488", {
                        shouldDirty: true,
                      })
                    }
                    error={errors.brand_colors?.primary?.message}
                  />
                  <FormColorPicker
                    label="Background color"
                    hint="Canvas surface"
                    value={brandBackground}
                    onChange={(v) =>
                      setValue("brand_colors.background", v, {
                        shouldDirty: true,
                      })
                    }
                    onReset={() =>
                      setValue("brand_colors.background", "#FAF8FF", {
                        shouldDirty: true,
                      })
                    }
                    error={errors.brand_colors?.background?.message}
                  />
                </div>
              ) : (
                <div className="space-y-2 text-xs text-(--text-muted)">
                  <p>Primary color: {brandPrimary}</p>
                  <p>Background color: {brandBackground}</p>
                </div>
              )}

              {/* Live preview */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                    Button & checkout preview
                  </span>
                  <span className="rounded bg-primary px-2 py-0.5 text-xs font-bold text-white">
                    Active palette
                  </span>
                </div>
                <div
                  className="rounded-md border border-(--border-light) p-4"
                  style={{ backgroundColor: brandBackground }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex size-6 items-center justify-center rounded-full"
                        style={{ backgroundColor: brandPrimary }}
                      >
                        <Truck className="size-3 text-white" />
                      </span>
                      <span className="text-xs font-semibold text-(--text-primary)">
                        DZKOM
                      </span>
                    </div>
                    <span className="text-sm font-bold text-(--text-primary) tabular-nums">
                      ৳1,450
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-(--text-muted)">
                    <span>Delivery: Inside Dhaka (+৳60)</span>
                    <span>COD Verified</span>
                  </div>
                  <button
                    type="button"
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: brandPrimary }}
                  >
                    <ShoppingCart className="icon-size" /> Order Now (COD)
                  </button>
                </div>
              </div>
            </div>
          </SettingsCard>
        </>
      )}
    </SettingsLayout>
  )
}
