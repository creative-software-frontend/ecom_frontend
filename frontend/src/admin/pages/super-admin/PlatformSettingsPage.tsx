import { useEffect, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Building2,
  Clock,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
} from "lucide-react"
import {
  SiFacebook,
  SiInstagram,
  SiX,
  SiYoutube,
} from "@icons-pack/react-simple-icons"
import { SettingsCard } from "../../components/settings/SettingsLayout"
import { FormField, FormRow } from "../../components/settings/SettingsField"
import { ImageUploadField } from "../../components/common/ImageUploadField"
import { LoadingState } from "../../components/common/LoadingState"
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { superAdminApi } from "../../api/superAdminApi"
import type { CompanyInfo } from "@/lib/companyInfo"
import { ApiError } from "../../api/client"
import { getErrorMessage } from "../../lib/errors"
import { invalidateCompanyInfo } from "@/lib/companyInfo"
import PlatformSmsTab from "../../components/super-admin/PlatformSmsTab"
import PlatformOAuthTab from "../../components/super-admin/PlatformOAuthTab"

const SUPER_COMPANY_INFO_KEY = ["admin", "super", "company-info"] as const

const optionalUrl = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^https?:\/\/\S+$/i.test(value),
    "Enter a valid URL starting with http:// or https://"
  )

const optionalLogoUrl = z
  .string()
  .trim()
  .refine(
    (value) =>
      value === "" ||
      value.startsWith("/uploads/") ||
      /^https?:\/\/\S+$/i.test(value),
    "Logo must be an uploaded image path (/uploads/...) or an http(s) URL"
  )

const companyInfoFormSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(1, "Company name is required")
    .max(120, "Must be 120 characters or fewer"),
  tagline: z
    .string()
    .trim()
    .min(1, "Tagline is required")
    .max(200, "Must be 200 characters or fewer"),
  logoUrl: optionalLogoUrl,
  hotline: z
    .string()
    .trim()
    .min(1, "Hotline is required")
    .max(40, "Must be 40 characters or fewer"),
  whatsappNumber: z
    .string()
    .trim()
    .min(1, "WhatsApp number is required")
    .max(40, "Must be 40 characters or fewer"),
  supportHours: z
    .string()
    .trim()
    .min(1, "Support hours are required")
    .max(80, "Must be 80 characters or fewer"),
  supportEmail: z
    .string()
    .trim()
    .min(1, "Support email is required")
    .max(160, "Must be 160 characters or fewer")
    .email("Enter a valid email address"),
  officeAddress: z
    .string()
    .trim()
    .min(1, "Office address is required")
    .max(300, "Must be 300 characters or fewer"),
  facebookUrl: optionalUrl,
  xUrl: optionalUrl,
  linkedinUrl: optionalUrl,
  instagramUrl: optionalUrl,
  youtubeUrl: optionalUrl,
  copyrightText: z.string().trim().max(200, "Must be 200 characters or fewer"),
})

type FormValues = z.infer<typeof companyInfoFormSchema>

const EMPTY_FORM: FormValues = {
  companyName: "",
  tagline: "",
  logoUrl: "",
  hotline: "",
  whatsappNumber: "",
  supportHours: "",
  supportEmail: "",
  officeAddress: "",
  facebookUrl: "",
  xUrl: "",
  linkedinUrl: "",
  instagramUrl: "",
  youtubeUrl: "",
  copyrightText: "",
}

function toFormValues(data: CompanyInfo): FormValues {
  return {
    companyName: data.companyName,
    tagline: data.tagline,
    logoUrl: data.logoUrl ?? "",
    hotline: data.hotline,
    whatsappNumber: data.whatsappNumber,
    supportHours: data.supportHours,
    supportEmail: data.supportEmail,
    officeAddress: data.officeAddress,
    facebookUrl: data.facebookUrl ?? "",
    xUrl: data.xUrl ?? "",
    linkedinUrl: data.linkedinUrl ?? "",
    instagramUrl: data.instagramUrl ?? "",
    youtubeUrl: data.youtubeUrl ?? "",
    copyrightText: data.copyrightText ?? "",
  }
}

function toPayload(values: FormValues): CompanyInfo {
  return {
    companyName: values.companyName,
    tagline: values.tagline,
    logoUrl: values.logoUrl || null,
    hotline: values.hotline,
    whatsappNumber: values.whatsappNumber,
    supportHours: values.supportHours,
    supportEmail: values.supportEmail,
    officeAddress: values.officeAddress,
    facebookUrl: values.facebookUrl || null,
    xUrl: values.xUrl || null,
    linkedinUrl: values.linkedinUrl || null,
    instagramUrl: values.instagramUrl || null,
    youtubeUrl: values.youtubeUrl || null,
    copyrightText: values.copyrightText || null,
  }
}

export default function PlatformSettingsPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<
    "general" | "platform-sms" | "oauth-apps"
  >("general")
  const [notice, setNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: SUPER_COMPANY_INFO_KEY,
    queryFn: ({ signal }) => superAdminApi.companyInfo.get(signal),
  })

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    control,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(companyInfoFormSchema),
    defaultValues: EMPTY_FORM,
  })

  const logoUrlValue = useWatch({ control, name: "logoUrl" }) ?? ""

  useEffect(() => {
    if (data) reset(toFormValues(data))
  }, [data, reset])

  const updateMutation = useMutation({
    mutationFn: (values: CompanyInfo) =>
      superAdminApi.companyInfo.update(values),
    onSuccess: (updated) => {
      queryClient.setQueryData(SUPER_COMPANY_INFO_KEY, updated)
      void queryClient.invalidateQueries({ queryKey: SUPER_COMPANY_INFO_KEY })
      invalidateCompanyInfo()
      reset(toFormValues(updated))
      setNotice({
        variant: "success",
        message: "Platform company information saved.",
      })
    },
    onError: (mutationError) => {
      const fieldErrors =
        mutationError instanceof ApiError
          ? mutationError.fieldErrors
          : undefined
      if (fieldErrors) {
        let mapped = false
        for (const [field, message] of Object.entries(fieldErrors)) {
          if (field in EMPTY_FORM) {
            setError(field as keyof FormValues, {
              type: "server",
              message,
            })
            mapped = true
          }
        }
        if (mapped) {
          setNotice({
            variant: "error",
            message: "Please fix the highlighted fields and try again.",
          })
          return
        }
      }
      setNotice({
        variant: "error",
        message: getErrorMessage(
          mutationError,
          "Could not save company information."
        ),
      })
    },
  })

  const copyrightValue = useWatch({ control, name: "copyrightText" }) ?? ""
  const companyNameValue = useWatch({ control, name: "companyName" }) ?? ""

  function onSubmit(values: FormValues) {
    setNotice(null)
    updateMutation.mutate(toPayload(values))
  }

  return (
    <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-(--text-primary)">
            Platform Settings
          </h1>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Company information shown on the public homepage, shop support and
            admin footer.
          </p>
        </div>
        {activeTab === "general" && (
          <div className="flex items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={() => data && reset(toFormValues(data))}
                disabled={updateMutation.isPending}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              onClick={handleSubmit(onSubmit)}
              disabled={!isDirty || updateMutation.isPending || isLoading}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-white hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updateMutation.isPending ? "Saving…" : "Save changes"}
            </button>
          </div>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Platform settings sections"
        className="flex gap-1 overflow-x-auto border-b border-(--border-light)"
      >
        {(
          [
            ["general", "General"],
            ["platform-sms", "Platform SMS"],
            ["oauth-apps", "OAuth Apps"],
          ] as const
        ).map(([id, label]) => {
          const selected = activeTab === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`platform-settings-panel-${id}`}
              onClick={() => setActiveTab(id)}
              className={`border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                selected
                  ? "border-(--primary) text-(--primary)"
                  : "border-transparent text-(--text-muted) hover:text-(--text-primary)"
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      <div
        id={`platform-settings-panel-${activeTab}`}
        role="tabpanel"
      >
        {activeTab === "general" ? (
          <>
      {notice && (
        <InlineNotice
          message={notice.message}
          variant={notice.variant}
          ariaLive={notice.variant === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => setNotice(null)}
          className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
            notice.variant === "success"
              ? "border-(--status-delivered-text) bg-(--status-delivered-bg) text-(--status-delivered-text)"
              : "border-(--status-cancelled-text) bg-(--status-cancelled-bg) text-(--status-cancelled-text)"
          }`}
        />
      )}

      {isLoading && (
        <LoadingState className="flex min-h-60 items-center justify-center text-sm text-(--text-muted)">
          Loading platform settings…
        </LoadingState>
      )}

      {error && !isLoading && (
        <ErrorState
          message={`Failed to load platform settings: ${getErrorMessage(error, "Unknown error")}`}
          onRetry={() => void refetch()}
          className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4 text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
        />
      )}

      {!isLoading && !error && (
        <>
          <SettingsCard
            title="Brand Identity"
            description="Company name, tagline and logo used across the platform."
          >
            <ImageUploadField
              value={logoUrlValue}
              onChange={(url) =>
                setValue("logoUrl", url ?? "", {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              folder="logos"
              label="Company logo"
              hint="PNG, JPG or WebP, square aspect ratio, maximum file size 5 MB."
              aspect="square"
              error={
                typeof errors.logoUrl?.message === "string"
                  ? errors.logoUrl.message
                  : undefined
              }
            />

            <FormRow>
              <FormField
                label="Company name"
                required
                placeholder="DZKOM"
                icon={<Building2 className="size-4" />}
                error={errors.companyName?.message}
                {...register("companyName")}
              />
              <FormField
                label="Tagline"
                required
                placeholder="Smart Order Management"
                icon={<Share2 className="size-4" />}
                error={errors.tagline?.message}
                {...register("tagline")}
              />
            </FormRow>

            <FormField
              label="Copyright text"
              placeholder="© 2026 DZKOM. All rights reserved."
              icon={<Clock className="size-4" />}
              error={errors.copyrightText?.message}
              help="Leave blank to auto-generate from the company name and current year."
              {...register("copyrightText")}
            />
            <p className="text-xs text-(--text-muted)">
              Preview:{" "}
              <span className="font-medium text-(--text-primary)">
                {copyrightValue ||
                  `© ${new Date().getFullYear()} ${companyNameValue || "DZKOM"}. All rights reserved.`}
              </span>
            </p>
          </SettingsCard>

          <SettingsCard
            title="Support & Contact"
            description="Public support channels shown on the homepage and shop support page."
          >
            <FormRow>
              <FormField
                label="Hotline"
                required
                placeholder="01891614300"
                icon={<Phone className="size-4" />}
                error={errors.hotline?.message}
                {...register("hotline")}
              />
              <FormField
                label="WhatsApp number"
                required
                placeholder="8801891614300"
                icon={<MessageCircle className="size-4" />}
                error={errors.whatsappNumber?.message}
                help="Country code without + is recommended (e.g. 880…)."
                {...register("whatsappNumber")}
              />
            </FormRow>

            <FormRow>
              <FormField
                label="Support hours"
                required
                placeholder="9 AM – 10 PM"
                icon={<Clock className="size-4" />}
                error={errors.supportHours?.message}
                {...register("supportHours")}
              />
              <FormField
                label="Support email"
                required
                type="email"
                placeholder="hello@dzkom.com"
                icon={<Mail className="size-4" />}
                error={errors.supportEmail?.message}
                {...register("supportEmail")}
              />
            </FormRow>

            <FormField
              label="Office address"
              required
              placeholder="Level 5, Gulshan Avenue, Dhaka 1212, Bangladesh"
              icon={<MapPin className="size-4" />}
              error={errors.officeAddress?.message}
              {...register("officeAddress")}
            />
          </SettingsCard>

          <SettingsCard
            title="Social Links"
            description="Official profiles linked from the public homepage footer."
          >
            <FormRow>
              <FormField
                label="Facebook"
                placeholder="https://facebook.com/yourpage"
                icon={<SiFacebook className="size-4" />}
                error={errors.facebookUrl?.message}
                {...register("facebookUrl")}
              />
              <FormField
                label="X (Twitter)"
                placeholder="https://x.com/yourhandle"
                icon={<SiX className="size-4" />}
                error={errors.xUrl?.message}
                {...register("xUrl")}
              />
            </FormRow>
            <FormRow>
              <FormField
                label="LinkedIn"
                placeholder="https://linkedin.com/company/yourcompany"
                icon={<Link2 className="size-4" />}
                error={errors.linkedinUrl?.message}
                {...register("linkedinUrl")}
              />
              <FormField
                label="Instagram"
                placeholder="https://instagram.com/yourhandle"
                icon={<SiInstagram className="size-4" />}
                error={errors.instagramUrl?.message}
                {...register("instagramUrl")}
              />
            </FormRow>
            <FormRow>
              <FormField
                label="YouTube"
                placeholder="https://youtube.com/@yourchannel"
                icon={<SiYoutube className="size-4" />}
                error={errors.youtubeUrl?.message}
                {...register("youtubeUrl")}
              />
            </FormRow>
          </SettingsCard>
          </>
        )}
        </>
        ) : activeTab === "platform-sms" ? (
          <PlatformSmsTab />
        ) : (
          <PlatformOAuthTab />
        )}
      </div>
    </div>
  )
}
