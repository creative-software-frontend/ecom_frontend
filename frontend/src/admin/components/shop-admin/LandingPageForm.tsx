import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Resolver,
} from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import {
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react"
import { ApiError } from "../../api/client"
import { productsApi, productQueryKeys } from "../../api/productsApi"
import { uploadImage } from "../../api/uploadApi"
import { getErrorMessage } from "../../lib/errors"
import { IMAGE_ACCEPT_ATTRIBUTE, validateImageFile } from "../../lib/imageUpload"
import { formatTaka } from "../../lib/orderStatus"
import {
  landingPageFormSchema,
  type LandingPageFormValues,
} from "../../schemas/landingPageSchema"
import type { Product } from "../../types/product"
import { AdminSearchSelect } from "../common/AdminSearchSelect"
import { ImageUploadField } from "../common/ImageUploadField"
import { InlineNotice } from "../common/InlineNotice"
import { LoadingState } from "../common/LoadingState"
import { ErrorState } from "../common/ErrorState"
import { FieldError, FieldLabel, FormToggle } from "../settings/SettingsField"
import { useAuth } from "../../auth/AuthProvider" 

type LandingPageFormProps = {
  mode: "create" | "edit"
  initialValues: LandingPageFormValues
  landingId?: number
  shopId?: number | null
  onSubmit: (values: LandingPageFormValues) => Promise<void>
  isSubmitting: boolean
  submitError: string | null
  onDismissSubmitError: () => void
}

const inputClass =
  "h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-sm text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60"
const textareaClass =
  "min-h-24 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-2 text-sm text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60"

function sectionCardClass() {
  return "rounded-md border border-(--border-light) bg-(--bg-surface)"
}

function LabeledBlock({
  label,
  htmlFor,
  required,
  error,
  children,
}: {
  label: string
  htmlFor?: string
  required?: boolean
  error?: string
  children: React.ReactNode
}) {
  return (
    <div>
      {htmlFor ? (
        <FieldLabel htmlFor={htmlFor} required={required}>
          {label}
        </FieldLabel>
      ) : (
        <p className="mb-1.5 text-xs font-semibold text-(--text-primary)">
          {label}
          {required ? <span className="ml-1 text-(--status-cancelled-text)">*</span> : null}
        </p>
      )}
      {children}
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  )
}

function bindServerFieldErrors(
  error: unknown,
  setError: (name: keyof LandingPageFormValues | `config.${string}`, error: { message: string }) => void
): string | null {
  if (!(error instanceof ApiError) || !error.fieldErrors) return null
  let first: string | null = null
  for (const [field, message] of Object.entries(error.fieldErrors)) {
    if (!first) first = message
    setError(field as keyof LandingPageFormValues | `config.${string}`, { message })
  }
  return first
}

function productLabel(product: Product): string {
  const blocked = !product.isActive || product.isBlocked
  return `${product.name} — ${formatTaka(product.currentPrice)}${blocked ? " (blocked/inactive)" : ""}`
}

function toSelectOptions(products: Product[], selectedId: number | null) {
  const active = products.filter((product) => product.isActive && !product.isBlocked)
  const options = active.map((product) => ({
    value: String(product.id),
    label: productLabel(product),
  }))
  if (selectedId !== null && !options.some((option) => option.value === String(selectedId))) {
    const selected = products.find((product) => product.id === selectedId)
    if (selected) {
      options.unshift({
        value: String(selected.id),
        label: productLabel(selected),
      })
    }
  }
  return options
}

export function LandingPageForm({
  mode,
  initialValues,
  landingId,
  shopId,
  onSubmit,
  isSubmitting,
  submitError,
  onDismissSubmitError,
}: LandingPageFormProps) {
  const { state } = useAuth()
  const shopSlug =
    state.status === "authenticated"
      ? (state.user.shop?.slug ?? "").trim()
      : ""
  const [galleryUploading, setGalleryUploading] = useState(false)
  const [galleryError, setGalleryError] = useState<string | null>(null)

  const form = useForm<LandingPageFormValues>({
    resolver: zodResolver(landingPageFormSchema) as Resolver<LandingPageFormValues>,
    defaultValues: initialValues,
    mode: "onBlur",
  })

  const {
    control,
    register,
    handleSubmit,
    setError,
    clearErrors,
    setValue,
    reset,
    formState: { errors },
  } = form

  useEffect(() => {
    reset(initialValues)
  }, [initialValues, reset])

  const benefitsArray = useFieldArray({ control, name: "config.benefits.items" })
  const reviewsArray = useFieldArray({ control, name: "config.reviews.items" })
  const faqArray = useFieldArray({ control, name: "config.faq.items" })
  const galleryArray = useFieldArray({ control, name: "config.gallery.images" as never })

  const values = useWatch({ control }) as LandingPageFormValues | undefined
  const status = values?.status ?? initialValues.status
  const template = values?.template ?? initialValues.template
  const productId = values?.productId ?? initialValues.productId
  const isPrimary = values?.isPrimary ?? initialValues.isPrimary
  const galleryImages = values?.config.gallery.images ?? []
  const accentColor = values?.config.accentColor ?? ""

  const productsQuery = useQuery({
    queryKey: productQueryKeys.list(),
    queryFn: ({ signal }) => productsApi.list(signal),
  })

  const productOptions = useMemo(
    () => toSelectOptions(productsQuery.data ?? [], productId ?? null),
    [productsQuery.data, productId]
  )

  const selectedProduct = useMemo(
    () => (productsQuery.data ?? []).find((product) => product.id === productId) ?? null,
    [productsQuery.data, productId]
  )

  const selectedProductBlocked =
    selectedProduct !== null && (!selectedProduct.isActive || selectedProduct.isBlocked)

  const submitHandler = handleSubmit(async (nextValues) => {
    onDismissSubmitError()
    try {
      await onSubmit(nextValues)
    } catch (submitFailure) {
      const fieldMessage = bindServerFieldErrors(submitFailure, (name, err) =>
        setError(name as keyof LandingPageFormValues, err)
      )
      if (!fieldMessage) {
        // parent shows the generic submit error
      }
    }
  })

  const onGalleryFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setGalleryError(null)
    const remaining = Math.max(0, 8 - galleryImages.length)
    const picked = Array.from(files).slice(0, remaining)
    if (picked.length === 0) {
      setGalleryError("You can upload up to 8 gallery images.")
      return
    }
    for (const file of picked) {
      const message = validateImageFile(file)
      if (message) {
        setGalleryError(message)
        return
      }
    }
    setGalleryUploading(true)
    try {
      for (const file of picked) {
        const result = await uploadImage(file, "landing")
        galleryArray.append(result.url as never)
      }
    } catch (uploadFailure) {
      setGalleryError(getErrorMessage(uploadFailure, "Failed to upload image."))
    } finally {
      setGalleryUploading(false)
    }
  }

  const publicPath =
    shopId && shopSlug && landingId
      ? `/s/${encodeURIComponent(shopSlug)}/landing/${landingId}`
      : null

  return (
    <form onSubmit={(e) => void submitHandler(e)} className="space-y-4">
      {submitError ? (
        <InlineNotice
          variant="error"
          message={submitError}
          onDismiss={onDismissSubmitError}
          dismissLabel="Dismiss error"
          className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 px-3 py-2 text-sm text-(--status-cancelled-text)"
        />
      ) : null}

      <div className={`${sectionCardClass()} p-4`}>
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-(--text-primary)">Basic & Binding</h2>
          <p className="mt-1 text-xs text-(--text-muted)">
            Choose the product, template, publish status, and primary behavior.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <LabeledBlock label="Title" htmlFor="landing-title" required error={errors.title?.message}>
            <input id="landing-title" className={inputClass} {...register("title")} placeholder="Summer sale landing page" />
          </LabeledBlock>

          <LabeledBlock label="Bound Product" htmlFor="landing-product" error={errors.productId?.message}>
            {productsQuery.isLoading ? (
              <LoadingState className="text-xs text-(--text-muted)">Loading products...</LoadingState>
            ) : productsQuery.isError ? (
              <ErrorState
                className="space-y-2"
                message={getErrorMessage(productsQuery.error, "Failed to load products.")}
                messageClassName="text-xs text-(--status-cancelled-text)"
                buttonClassName="inline-flex h-7 items-center rounded-md border border-(--border-light) px-2 text-xs"
                onRetry={() => void productsQuery.refetch()}
              />
            ) : (
              <Controller
                control={control}
                name="productId"
                render={({ field }) => (
                  <AdminSearchSelect
                    id="landing-product"
                    value={field.value == null ? "" : String(field.value)}
                    options={productOptions}
                    onValueChange={(next) => {
                      const parsed = Number(next)
                      field.onChange(next && Number.isFinite(parsed) ? parsed : null)
                      clearErrors("productId")
                    }}
                    placeholder="Select an active product"
                    searchPlaceholder="Search products"
                    emptyMessage="No active products found."
                  />
                )}
              />
            )}
            {selectedProductBlocked ? (
              <p className="mt-1 text-xs text-(--status-pending-text)">
                The selected product is blocked or inactive. Choose an active product before publishing.
              </p>
            ) : (
              <p className="mt-1 text-xs text-(--text-muted)">
                Only active, non-blocked products can be published.
              </p>
            )}
          </LabeledBlock>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
          <LabeledBlock label="Template" error={errors.template?.message}>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                {
                  value: "classic-cod" as const,
                  title: "Classic COD",
                  desc: "Bold hero, strong offer framing, conversion-first layout.",
                },
                {
                  value: "minimal-offer" as const,
                  title: "Minimal Offer",
                  desc: "Clean split layout with compact sections and lighter emphasis.",
                },
              ]).map((option) => {
                const active = template === option.value
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-3 ${
                      active
                        ? "border-(--primary) bg-(--primary-soft)/20"
                        : "border-(--border-light) bg-(--bg-surface)"
                    }`}
                  >
                    <input
                      type="radio"
                      value={option.value}
                      checked={active}
                      onChange={() => setValue("template", option.value, { shouldDirty: true })}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="block text-sm font-medium text-(--text-primary)">{option.title}</span>
                      <span className="mt-0.5 block text-xs text-(--text-muted)">{option.desc}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </LabeledBlock>

          <LabeledBlock label="Status" error={errors.status?.message}>
            <div className="inline-flex rounded-md border border-(--border-light) bg-(--bg-app) p-0.5">
              {(["draft", "published"] as const).map((value) => {
                const active = status === value
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setValue("status", value, { shouldDirty: true, shouldValidate: true })
                      if (value === "draft") setValue("isPrimary", false, { shouldDirty: true })
                    }}
                    className={`h-8 rounded px-3 text-xs font-medium ${
                      active
                        ? "bg-(--bg-surface) text-(--text-primary) shadow-sm"
                        : "text-(--text-muted)"
                    }`}
                  >
                    {value === "published" ? "Published" : "Draft"}
                  </button>
                )
              })}
            </div>
            {status === "published" && !productId ? (
              <p className="mt-2 text-xs text-(--status-pending-text)">
                Select a product before publishing.
              </p>
            ) : null}
          </LabeledBlock>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-(--text-primary)">Set as primary landing page</p>
                <p className="mt-1 text-xs text-(--text-muted)">Primary published landing pages resolve at /s/&lt;shopSlug&gt;/landing.</p>
              </div>
              <FormToggle
                aria-label="Set as primary landing page"
                checked={Boolean(isPrimary)}
                disabled={status !== "published"}
                onChange={(next) => setValue("isPrimary", next, { shouldDirty: true })}
              />
            </div>
            {status !== "published" ? (
              <p className="mt-2 text-xs text-(--text-muted)">Publish the page to make it eligible as primary.</p>
            ) : null}
          </div>

          <LabeledBlock label="Accent Color (optional)" error={errors.config?.accentColor?.message}>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Accent color"
                value={/^#[0-9A-Fa-f]{6}$/.test(accentColor || "") ? (accentColor as string) : "#0D9488"}
                onChange={(event) =>
                  setValue("config.accentColor", event.target.value, { shouldDirty: true, shouldValidate: true })
                }
                className="h-9 w-14 cursor-pointer rounded-md border border-(--border-light) bg-(--bg-surface) p-1"
              />
              <input
                value={accentColor ?? ""}
                onChange={(event) =>
                  setValue("config.accentColor", event.target.value, { shouldDirty: true, shouldValidate: true })
                }
                placeholder="#0D9488"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => setValue("config.accentColor", null, { shouldDirty: true, shouldValidate: true })}
                className="inline-flex h-9 items-center rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
              >
                Reset
              </button>
            </div>
            <p className="mt-1 text-xs text-(--text-muted)">Leave empty to use the shop brand color.</p>
          </LabeledBlock>
        </div>
      </div>

      <div className={`${sectionCardClass()} p-4`}>
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-(--text-primary)">Hero</h2>
          <p className="mt-1 text-xs text-(--text-muted)">The main conversion block at the top of the landing page.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <LabeledBlock label="Badge" error={errors.config?.hero?.badge?.message}>
            <input className={inputClass} {...register("config.hero.badge")} placeholder="১০০% অরিজিনাল" />
          </LabeledBlock>
          <LabeledBlock label="CTA Button Text" error={errors.config?.hero?.ctaText?.message}>
            <input className={inputClass} {...register("config.hero.ctaText")} placeholder="অর্ডার করুন" />
          </LabeledBlock>
          <div className="md:col-span-2">
            <LabeledBlock label="Headline" error={errors.config?.hero?.headline?.message}>
              <input className={inputClass} {...register("config.hero.headline")} placeholder="Leave empty to use the product name" />
            </LabeledBlock>
          </div>
          <div className="md:col-span-2">
            <LabeledBlock label="Subheadline" error={errors.config?.hero?.subheadline?.message}>
              <textarea className={textareaClass} {...register("config.hero.subheadline")} placeholder="Leave empty to use the product short description" />
            </LabeledBlock>
          </div>
          <div className="md:col-span-2">
            <Controller
              control={control}
              name="config.hero.heroImageUrl"
              render={({ field }) => (
                <ImageUploadField
                  label="Hero Image"
                  value={typeof field.value === "string" ? field.value : null}
                  onChange={(url) => field.onChange(url)}
                  folder="landing"
                  aspect="banner"
                  hint="Optional. Falls back to the product's main image."
                  error={errors.config?.hero?.heroImageUrl?.message}
                />
              )}
            />
          </div>
        </div>
      </div>

      <div className={`${sectionCardClass()} p-4`}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">Benefits</h2>
            <p className="mt-1 text-xs text-(--text-muted)">Short reasons to buy. Shown as a clean list on the landing page.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-(--text-primary)">Enable section</span>
            <FormToggle
              aria-label="Enable benefits section"
              checked={Boolean(values?.config.benefits.enabled)}
              onChange={(next) => setValue("config.benefits.enabled", next, { shouldDirty: true })}
            />
          </div>
        </div>
        <LabeledBlock label="Section title" error={errors.config?.benefits?.title?.message}>
          <input className={inputClass} {...register("config.benefits.title")} />
        </LabeledBlock>
        <div className="mt-4 space-y-3">
          {benefitsArray.fields.map((field, index) => (
            <div key={field.id} className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-(--text-primary)">Benefit {index + 1}</p>
                <button
                  type="button"
                  onClick={() => benefitsArray.remove(index)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                >
                  <Trash2 className="size-3.5" />
                  Remove
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <LabeledBlock label="Title" error={errors.config?.benefits?.items?.[index]?.title?.message}>
                  <input className={inputClass} {...register(`config.benefits.items.${index}.title`)} />
                </LabeledBlock>
                <LabeledBlock label="Description" error={errors.config?.benefits?.items?.[index]?.description?.message}>
                  <input className={inputClass} {...register(`config.benefits.items.${index}.description`)} />
                </LabeledBlock>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => benefitsArray.append({ title: "", description: "" })}
            disabled={benefitsArray.fields.length >= 8}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            Add benefit
          </button>
        </div>
      </div>

      <div className={`${sectionCardClass()} p-4`}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">Gallery</h2>
            <p className="mt-1 text-xs text-(--text-muted)">Optional extra images. Falls back to product images when empty.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-(--text-primary)">Enable section</span>
            <FormToggle
              aria-label="Enable gallery section"
              checked={Boolean(values?.config.gallery.enabled)}
              onChange={(next) => setValue("config.gallery.enabled", next, { shouldDirty: true })}
            />
          </div>
        </div>
        <LabeledBlock label="Section title" error={errors.config?.gallery?.title?.message}>
          <input className={inputClass} {...register("config.gallery.title")} />
        </LabeledBlock>
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)">
              <ImagePlus className="size-3.5" />
              {galleryUploading ? "Uploading..." : "Upload images"}
              <input
                type="file"
                accept={IMAGE_ACCEPT_ATTRIBUTE}
                multiple
                className="sr-only"
                disabled={galleryUploading || galleryImages.length >= 8}
                onChange={(event) => {
                  void onGalleryFiles(event.target.files)
                  event.target.value = ""
                }}
              />
            </label>
            <span className="text-xs text-(--text-muted)">{galleryImages.length}/8 images</span>
          </div>
          {galleryError ? <p className="mt-2 text-xs text-(--status-cancelled-text)">{galleryError}</p> : null}
          {errors.config?.gallery?.images?.message ? (
            <FieldError>{errors.config.gallery.images.message}</FieldError>
          ) : null}
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {galleryArray.fields.map((field, index) => {
              const src = galleryImages[index]
              return (
                <div key={field.id} className="rounded-md border border-(--border-light) bg-(--bg-app) p-2">
                  <div className="aspect-square overflow-hidden rounded border border-(--border-light) bg-(--bg-surface)">
                    {typeof src === "string" && src ? (
                      <img src={src} alt={`Gallery ${index + 1}`} className="size-full object-cover" />
                    ) : (
                      <div className="flex size-full items-center justify-center text-xs text-(--text-muted)">No image</div>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] tabular-nums text-(--text-muted)">#{index + 1}</span>
                    <button
                      type="button"
                      onClick={() => galleryArray.remove(index)}
                      className="text-xs text-(--status-cancelled-text) hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className={`${sectionCardClass()} p-4`}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">Customer Reviews</h2>
            <p className="mt-1 text-xs text-(--text-muted)">Landing-specific social proof. Falls back to approved product reviews if empty.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-(--text-primary)">Enable section</span>
            <FormToggle
              aria-label="Enable reviews section"
              checked={Boolean(values?.config.reviews.enabled)}
              onChange={(next) => setValue("config.reviews.enabled", next, { shouldDirty: true })}
            />
          </div>
        </div>
        <LabeledBlock label="Section title" error={errors.config?.reviews?.title?.message}>
          <input className={inputClass} {...register("config.reviews.title")} />
        </LabeledBlock>
        <div className="mt-4 space-y-3">
          {reviewsArray.fields.map((field, index) => (
            <div key={field.id} className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-(--text-primary)">Review {index + 1}</p>
                <button
                  type="button"
                  onClick={() => reviewsArray.remove(index)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                >
                  <Trash2 className="size-3.5" />
                  Remove
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <LabeledBlock label="Name" error={errors.config?.reviews?.items?.[index]?.name?.message}>
                  <input className={inputClass} {...register(`config.reviews.items.${index}.name`)} />
                </LabeledBlock>
                <LabeledBlock label="Location" error={errors.config?.reviews?.items?.[index]?.location?.message}>
                  <input className={inputClass} {...register(`config.reviews.items.${index}.location`)} />
                </LabeledBlock>
                <LabeledBlock label="Rating" error={errors.config?.reviews?.items?.[index]?.rating?.message}>
                  <select className={inputClass} {...register(`config.reviews.items.${index}.rating`, { valueAsNumber: true })}>
                    {[5, 4, 3, 2, 1].map((rating) => (
                      <option key={rating} value={rating}>{rating}</option>
                    ))}
                  </select>
                </LabeledBlock>
                <div className="md:col-span-2">
                  <LabeledBlock label="Comment" error={errors.config?.reviews?.items?.[index]?.comment?.message}>
                    <textarea className={textareaClass} {...register(`config.reviews.items.${index}.comment`)} />
                  </LabeledBlock>
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => reviewsArray.append({ name: "", location: "", rating: 5, comment: "" })}
            disabled={reviewsArray.fields.length >= 10}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            Add review
          </button>
        </div>
      </div>

      <div className={`${sectionCardClass()} p-4`}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">FAQ</h2>
            <p className="mt-1 text-xs text-(--text-muted)">Answer common objections right before checkout.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-(--text-primary)">Enable section</span>
            <FormToggle
              aria-label="Enable FAQ section"
              checked={Boolean(values?.config.faq.enabled)}
              onChange={(next) => setValue("config.faq.enabled", next, { shouldDirty: true })}
            />
          </div>
        </div>
        <LabeledBlock label="Section title" error={errors.config?.faq?.title?.message}>
          <input className={inputClass} {...register("config.faq.title")} />
        </LabeledBlock>
        <div className="mt-4 space-y-3">
          {faqArray.fields.map((field, index) => (
            <div key={field.id} className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-(--text-primary)">FAQ {index + 1}</p>
                <button
                  type="button"
                  onClick={() => faqArray.remove(index)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                >
                  <Trash2 className="size-3.5" />
                  Remove
                </button>
              </div>
              <div className="grid gap-3">
                <LabeledBlock label="Question" error={errors.config?.faq?.items?.[index]?.question?.message}>
                  <input className={inputClass} {...register(`config.faq.items.${index}.question`)} />
                </LabeledBlock>
                <LabeledBlock label="Answer" error={errors.config?.faq?.items?.[index]?.answer?.message}>
                  <textarea className={textareaClass} {...register(`config.faq.items.${index}.answer`)} />
                </LabeledBlock>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => faqArray.append({ question: "", answer: "" })}
            disabled={faqArray.fields.length >= 10}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            Add FAQ
          </button>
        </div>
      </div>

      <div className={`${sectionCardClass()} p-4`}>
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-(--text-primary)">Order Form & Sticky Contact</h2>
          <p className="mt-1 text-xs text-(--text-muted)">Customize the checkout copy and contact shortcuts on the public landing page.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <LabeledBlock label="Order Section Title" error={errors.config?.orderSection?.title?.message}>
            <input className={inputClass} {...register("config.orderSection.title")} placeholder="Leave empty to use the default title" />
          </LabeledBlock>
          <LabeledBlock label="Order CTA Label" error={errors.config?.orderSection?.ctaLabel?.message}>
            <input className={inputClass} {...register("config.orderSection.ctaLabel")} placeholder="অর্ডার নিশ্চিত করুন" />
          </LabeledBlock>
          <div className="md:col-span-2">
            <LabeledBlock label="Order Section Subtitle" error={errors.config?.orderSection?.subtitle?.message}>
              <textarea className={textareaClass} {...register("config.orderSection.subtitle")} placeholder="Leave empty to use the default subtitle" />
            </LabeledBlock>
          </div>
          <div className="md:col-span-2">
            <LabeledBlock label="Order Note" error={errors.config?.orderSection?.orderNote?.message}>
              <textarea className={textareaClass} {...register("config.orderSection.orderNote")} placeholder="Optional note shown above the form" />
            </LabeledBlock>
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-3">
            <div>
              <p className="text-xs font-semibold text-(--text-primary)">Show Call button</p>
              <p className="mt-1 text-xs text-(--text-muted)">Display a phone CTA in the top bar and mobile sticky bar.</p>
            </div>
            <FormToggle
              aria-label="Show Call button"
              checked={Boolean(values?.config.contactBar.showCallButton)}
              onChange={(next) => setValue("config.contactBar.showCallButton", next, { shouldDirty: true })}
            />
          </div>
          <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-3">
            <div>
              <p className="text-xs font-semibold text-(--text-primary)">Show WhatsApp button</p>
              <p className="mt-1 text-xs text-(--text-muted)">Display a WhatsApp CTA in the top bar.</p>
            </div>
            <FormToggle
              aria-label="Show WhatsApp button"
              checked={Boolean(values?.config.contactBar.showWhatsappButton)}
              onChange={(next) => setValue("config.contactBar.showWhatsappButton", next, { shouldDirty: true })}
            />
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-3">
        <p className="text-xs text-(--text-muted)">
          {mode === "create"
            ? "Drafts are safe to save without a product. Publishing requires an active product."
            : "Changes go live only for published pages."}
        </p>
        <div className="flex items-center gap-2">
          {publicPath && status === "published" ? (
            <a
              href={publicPath}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
            >
              View Live
              <ExternalLink className="size-4" />
            </a>
          ) : null}
          <Link
            to="/shop/landing-pages"
            className="inline-flex h-9 items-center rounded-md border border-(--border-light) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-white hover:bg-(--primary-hover) disabled:opacity-60"
          >
            {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {mode === "create" ? "Create Landing Page" : "Save Landing Page"}
          </button>
        </div>
      </div>
    </form>
  )
}
