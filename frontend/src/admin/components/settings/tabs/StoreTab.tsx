import { useEffect, useState } from "react"
import { useForm, useWatch, type FieldPath } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import {
  Phone,
  MessageCircle,
  Mail,
  Link as LinkIcon,
  Music2,
  ExternalLink,
  Lock,
} from "lucide-react"
import {
  SiFacebook,
  SiInstagram,
  SiYoutube,
} from "@icons-pack/react-simple-icons"
import { SettingsLayout, SettingsCard } from "../SettingsLayout"
import { FormField, FormTextarea, FormRow } from "../SettingsField"
import { ImageUploadField } from "../../common/ImageUploadField"
import { ErrorState } from "../../common/ErrorState"
import { InlineNotice } from "../../common/InlineNotice"
import { LoadingState } from "../../common/LoadingState"
import {
  useStoreSettingsQuery,
  useUpdateStoreSettingsMutation,
} from "../../../hooks/useSettingsQuery"
import { storeSettingsSchema } from "../../../schemas/storeSettingsSchema"
import type { StoreSettings } from "../../../types/settings"
import { ApiError } from "../../../api/client"
import { getErrorMessage } from "../../../lib/errors"
import { useAuth } from "../../../auth/AuthProvider"
import { can } from "../../../lib/permissions"
import { Link } from "react-router"
import { CopyableField } from "../CopyableField"

type FormValues = z.input<typeof storeSettingsSchema>

const FORM_FIELD_PATHS: readonly FieldPath<FormValues>[] = [
  "name",
  "tagline",
  "description",
  "logo",
  "contact.phone",
  "contact.phone_2",
  "contact.whatsapp",
  "contact.whatsapp_2",
  "contact.email",
  "contact.address",
  "contact.google_maps_url",
  "social.facebook",
  "social.instagram",
  "social.youtube",
  "social.tiktok",
]

/* ================================================================
   Store Tab
   ================================================================ */

export default function StoreTab() {
  const { state, updateUser } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const shopSlug = user?.shop?.slug?.trim() ?? ""
  const canUpdate = can(user, "settings", "update")
  const { data, isLoading, error, refetch } = useStoreSettingsQuery()
  const updateMutation = useUpdateStoreSettingsMutation()
  const [saveNotice, setSaveNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    setValue,
    watch,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(storeSettingsSchema),
    defaultValues: {
      name: "",
      tagline: "",
      description: "",
      logo: null,
      contact: {
        phone: "",
        phone_2: "",
        whatsapp: "",
        whatsapp_2: "",
        email: "",
        address: "",
        google_maps_url: "",
      },
      social: {
        facebook: "",
        instagram: "",
        youtube: "",
        tiktok: "",
      },
    },
  })

  // Sync API data into form once loaded (and after save via queryClient.setQueryData)
  useEffect(() => {
    if (data) reset(data)
  }, [data, reset])

  const descriptionValue =
    useWatch({
      control,
      name: "description",
    }) ?? ""

  async function onSubmit(values: FormValues) {
    if (!canUpdate) return
    setSaveNotice(null)
    const payload: StoreSettings = {
      ...values,
      description: values.description ?? "",
      logo: values.logo ?? null,
    }
    try {
      const updated = await updateMutation.mutateAsync(payload)
      if (user && user.shop && updated.name !== user.shop.name) {
        updateUser({
          ...user,
          shop: {
            ...user.shop,
            name: updated.name,
          },
        })
      }
      setSaveNotice({
        variant: "success",
        message: "Store settings saved.",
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
          : getErrorMessage(error, "Could not save store settings."),
      })
    }
  }

  return (
    <SettingsLayout
      activeTab="store"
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
          Loading store settings…
        </LoadingState>
      )}

      {error && !isLoading && (
        <ErrorState
          message={`Failed to load store settings: ${getErrorMessage(error, "Unknown error")}`}
          onRetry={() => void refetch()}
          className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4 text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
        />
      )}

      {!isLoading && !error && (
        <>
          {/* ---------------- General information ---------------- */}
          <SettingsCard
            title="General information"
            description="Basic details about your business displayed across the customer storefront and invoices."
          >
            {/* Logo */}
            <ImageUploadField
              value={watch("logo")}
              onChange={(url) =>
                setValue("logo", url, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              folder="logos"
              label="Store logo"
              hint="PNG, JPG or WebP, square aspect ratio, maximum file size 5 MB."
              aspect="square"
              error={
                typeof errors.logo?.message === "string"
                  ? errors.logo.message
                  : undefined
              }
              disabled={!canUpdate || updateMutation.isPending}
            />

            {shopSlug !== "" && (
              <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <CopyableField
                      label="Public Storefront URL"
                      value={`${window.location.origin}/s/${encodeURIComponent(shopSlug)}`}
                      icon={<Lock className="size-3.5" />}
                      hint={`Shop slug: ${shopSlug}`}
                    />
                  </div>
                  <Link
                    to={`/s/${encodeURIComponent(shopSlug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) hover:text-primary"
                  >
                    <ExternalLink className="size-3.5 text-primary" />
                    Open Store
                  </Link>
                </div>
                <p className="mt-1.5 text-xs text-(--text-muted)">
                  Your storefront URL uses a permanent shop slug, so customer
                  links never break when you rename your store.
                </p>
              </div>
            )}

            <FormRow>
              <FormField
                label="Store name"
                required
                placeholder="DZKOM"
                error={errors.name?.message}
                {...register("name")}
              />
              <FormField
                label="Slogan"
                required
                placeholder="Your tagline"
                error={errors.tagline?.message}
                help="A short punchy line for checkout and header tags."
                {...register("tagline")}
              />
            </FormRow>

            <FormTextarea
              label="Description"
              rows={3}
              maxLength={300}
              showCounter
              placeholder="Describe your business briefly"
              error={errors.description?.message}
              value={descriptionValue}
              {...register("description")}
            />
          </SettingsCard>

          {/* ---------------- Contact information ---------------- */}
          <SettingsCard
            title="Contact information"
            description="Customer support lines, physical warehouse address, and Google Maps embed location."
            badge={
              Object.keys(errors.contact ?? {}).length > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700">
                  <span className="size-1.5 rounded-full bg-red-500" />
                  {Object.keys(errors.contact ?? {}).length} Validation{" "}
                  {Object.keys(errors.contact ?? {}).length === 1
                    ? "issue"
                    : "issues"}
                </span>
              ) : undefined
            }
          >
            <FormRow>
              <FormField
                label="Primary phone"
                required
                placeholder="01712345678"
                icon={<Phone className="size-4" />}
                error={errors.contact?.phone?.message}
                {...register("contact.phone")}
              />
              <FormField
                label="Phone 2 (optional)"
                placeholder="01812345678"
                icon={<Phone className="size-4" />}
                error={errors.contact?.phone_2?.message}
                help="Secondary dispatch line"
                {...register("contact.phone_2")}
              />
            </FormRow>

            <FormRow>
              <FormField
                label="WhatsApp 1"
                required
                placeholder="01712345678"
                icon={<MessageCircle className="size-4" />}
                error={errors.contact?.whatsapp?.message}
                {...register("contact.whatsapp")}
              />
              <FormField
                label="WhatsApp 2 (optional)"
                placeholder="01712345678"
                icon={<MessageCircle className="size-4" />}
                error={errors.contact?.whatsapp_2?.message}
                help="Customers can tap these to call or chat"
                {...register("contact.whatsapp_2")}
              />
            </FormRow>

            <FormField
              label="Email"
              type="email"
              placeholder="support@example.com"
              icon={<Mail className="size-4" />}
              error={errors.contact?.email?.message}
              help="For order notices & support inquiries"
              {...register("contact.email")}
            />

            <FormTextarea
              label="Warehouse / Office address"
              rows={2}
              placeholder="Street, area, city"
              error={errors.contact?.address?.message}
              {...register("contact.address")}
            />

            <FormField
              label="Google Maps embed URL"
              placeholder="https://www.google.com/maps/embed?pb=..."
              icon={<LinkIcon className="size-4" />}
              error={errors.contact?.google_maps_url?.message}
              help="Paste only the URL from Google Maps → Share → Embed a map (the src value)."
              {...register("contact.google_maps_url")}
            />
          </SettingsCard>

          {/* ---------------- Social media ---------------- */}
          <SettingsCard
            title="Social media"
            description="Connect official social channels linked in your website footer and order receipts."
          >
            <FormRow>
              <FormField
                label="Facebook"
                placeholder="https://facebook.com/yourpage"
                icon={<SiFacebook className="size-4" />}
                error={errors.social?.facebook?.message}
                {...register("social.facebook")}
              />
              <FormField
                label="Instagram"
                placeholder="https://instagram.com/yourhandle"
                icon={<SiInstagram className="size-4" />}
                error={errors.social?.instagram?.message}
                {...register("social.instagram")}
              />
              <FormField
                label="YouTube"
                placeholder="https://youtube.com/@yourchannel"
                icon={<SiYoutube className="size-4" />}
                error={errors.social?.youtube?.message}
                {...register("social.youtube")}
              />
              <FormField
                label="TikTok"
                placeholder="https://tiktok.com/@yourhandle"
                icon={<Music2 className="size-4" />}
                error={errors.social?.tiktok?.message}
                {...register("social.tiktok")}
              />
            </FormRow>
          </SettingsCard>
        </>
      )}
    </SettingsLayout>
  )
}
