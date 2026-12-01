import { useEffect, useState } from "react"
import { Controller, useForm, useWatch, type FieldPath } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  BadgeCheck,
  ExternalLink,
  FlaskConical,
  Info,
  Lock,
  Share2,
  Shield,
  Tag,
  TrendingUp,
} from "lucide-react"
import { SettingsLayout } from "../SettingsLayout"
import { FieldError, FormToggle } from "../SettingsField"
import { MaskedTokenField } from "../MaskedTokenField"
import { ErrorState } from "../../common/ErrorState"
import { InlineNotice } from "../../common/InlineNotice"
import { LoadingState } from "../../common/LoadingState"
import { ApiError } from "../../../api/client"
import { useAuth } from "../../../auth/AuthProvider"
import {
  useMarketingSettingsQuery,
  useUpdateMarketingSettingsMutation,
} from "../../../hooks/useSettingsQuery"
import { getErrorMessage } from "../../../lib/errors"
import { can } from "../../../lib/permissions"
import {
  defaultMarketingValues,
  marketingSchema,
  type MarketingFormValues,
} from "../../../schemas/marketingSchema"
import type { MarketingSettings } from "../../../types/settings"

const FORM_FIELD_PATHS: readonly FieldPath<MarketingFormValues>[] = [
  "facebook.enabled",
  "facebook.pixel_id",
  "facebook.test_event_code",
  "facebook.token_input",
  "tiktok.enabled",
  "tiktok.pixel_id",
  "tiktok.token_input",
  "gtm.enabled",
  "gtm.container_id",
]

function toFormValues(data: MarketingSettings): MarketingFormValues {
  return {
    facebook: {
      enabled: data.facebook.enabled,
      pixel_id: data.facebook.pixel_id ?? "",
      test_event_code: data.facebook.test_event_code ?? "",
      token_input: "",
    },
    tiktok: {
      enabled: data.tiktok.enabled,
      pixel_id: data.tiktok.pixel_id ?? "",
      token_input: "",
    },
    gtm: {
      enabled: data.gtm.enabled,
      container_id: data.gtm.container_id ?? "",
    },
  }
}

function StatusChip({ active, note }: { active: boolean; note?: string }) {
  if (!active) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-(--bg-table-header) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
        <span className="size-1.5 rounded-full bg-(--text-muted)" />
        Inactive
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-(--status-delivered-bg) px-2 py-0.5 text-xs font-medium text-(--status-delivered-text)">
      <span className="size-1.5 rounded-full bg-(--status-delivered-text)" />
      Active{note ? ` (${note})` : ""}
    </span>
  )
}

function IntegrationHeader({
  iconBg,
  icon,
  title,
  description,
  statusActive,
  statusNote,
  externalLabel,
  externalHref,
  enabled,
  onToggle,
  disabled,
}: {
  iconBg: string
  icon: React.ReactNode
  title: string
  description: string
  statusActive: boolean
  statusNote?: string
  externalLabel: string
  externalHref: string
  enabled: boolean
  onToggle: (next: boolean) => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex flex-1 items-start gap-3">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-md ${iconBg}`}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-(--text-primary)">
              {title}
            </h2>
            <StatusChip active={statusActive} note={statusNote} />
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-(--text-muted)">
            {description}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <a
          href={externalHref}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-(--text-muted) transition-colors hover:text-primary"
        >
          {externalLabel}
          <ExternalLink className="size-3" />
        </a>
        <FormToggle checked={enabled} onChange={onToggle} disabled={disabled} />
      </div>
    </div>
  )
}

export default function MarketingTab() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canUpdate = can(user, "marketing", "update")

  const { data, isLoading, error, refetch } = useMarketingSettingsQuery()
  const updateMutation = useUpdateMarketingSettingsMutation()
  const [saveNotice, setSaveNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
  const [editingFbToken, setEditingFbToken] = useState(false)
  const [editingTtToken, setEditingTtToken] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<MarketingFormValues>({
    resolver: zodResolver(marketingSchema),
    defaultValues: defaultMarketingValues,
  })

  useEffect(() => {
    if (data) {
      reset(toFormValues(data))
      setEditingFbToken(false)
      setEditingTtToken(false)
    }
  }, [data, reset])

  const fbEnabled = useWatch({ control, name: "facebook.enabled" })
  const ttEnabled = useWatch({ control, name: "tiktok.enabled" })
  const gtmEnabled = useWatch({ control, name: "gtm.enabled" })

  const isLocked = Boolean(data?.isLocked)
  const isReadOnly = !canUpdate || isLocked

  async function onSubmit(values: MarketingFormValues) {
    setSaveNotice(null)
    try {
      await updateMutation.mutateAsync(values)
      setSaveNotice({
        variant: "success",
        message: "Marketing settings saved successfully.",
      })
    } catch (err) {
      const message = getErrorMessage(err, "Failed to save marketing settings.")
      const fieldErrors = err instanceof ApiError ? err.fieldErrors : null
      if (fieldErrors) {
        for (const path of FORM_FIELD_PATHS) {
          const fieldMessage = fieldErrors[path]
          if (fieldMessage) setError(path, { type: "server", message: fieldMessage })
        }
        for (const [path, fieldMessage] of Object.entries(fieldErrors)) {
          if (!FORM_FIELD_PATHS.includes(path as FieldPath<MarketingFormValues>)) {
            setError(path as FieldPath<MarketingFormValues>, {
              type: "server",
              message: fieldMessage,
            })
          }
        }
      }
      setSaveNotice({ variant: "error", message })
    }
  }

  function handleDiscard() {
    if (data) reset(toFormValues(data))
    else reset(defaultMarketingValues)
    setEditingFbToken(false)
    setEditingTtToken(false)
    setSaveNotice(null)
  }

  if (isLoading) {
    return (
      <SettingsLayout activeTab="marketing" isDirty={false} isSaving={false}>
        <LoadingState className="py-12 text-center text-sm text-(--text-muted)">
          Loading marketing settings...
        </LoadingState>
      </SettingsLayout>
    )
  }

  if (error || !data) {
    return (
      <SettingsLayout activeTab="marketing" isDirty={false} isSaving={false}>
        <ErrorState
          message={getErrorMessage(error, "Failed to load marketing settings.")}
          onRetry={() => void refetch()}
          className="py-12 text-center text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
        />
      </SettingsLayout>
    )
  }

  return (
    <SettingsLayout
      activeTab="marketing"
      isDirty={isDirty && !isReadOnly}
      isSaving={isSubmitting}
      onDiscard={isReadOnly ? undefined : handleDiscard}
      onSave={isReadOnly ? undefined : handleSubmit(onSubmit)}
    >
      {saveNotice && (
        <InlineNotice
          message={saveNotice.message}
          variant={saveNotice.variant}
          dismissLabel="Dismiss notice"
          onDismiss={() => setSaveNotice(null)}
        />
      )}

      {isLocked && (
        <div className="flex items-start gap-3 rounded-md border border-(--status-pending-text) bg-(--status-pending-bg) px-4 py-3 text-sm text-(--status-pending-text)">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">Marketing settings are locked</p>
            <p className="mt-0.5 text-xs opacity-90">
              Marketing credentials are locked by platform administration. Contact
              support to unlock.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface-hover) p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-white">
            <Shield className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-(--text-primary)">
                Restricted Access &amp; Script Injection Notice
              </h2>
              <span className="rounded-full bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
                Admin Clearance Only
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-(--text-muted)">
              Tracking pixels inject low-latency measurement scripts directly into
              customer storefront pages to dispatch server-side telemetry and track
              campaign performance. Tokens operate in high-privilege context.
            </p>
          </div>
        </div>
      </div>

      <section className="space-y-4 rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <Controller
          control={control}
          name="facebook.enabled"
          render={({ field }) => (
            <IntegrationHeader
              iconBg="bg-blue-50 text-blue-600"
              icon={<Share2 className="size-4" />}
              title="Facebook Pixel & Conversions API"
              description="Track purchases, add-to-carts, and optimize Meta ad campaigns via browser pixel and server CAPI redundancy."
              statusActive={field.value}
              statusNote="Browser + CAPI"
              externalLabel="Meta Events Manager"
              externalHref="https://business.facebook.com/events_manager"
              enabled={field.value}
              onToggle={field.onChange}
              disabled={isReadOnly}
            />
          )}
        />

        {fbEnabled ? (
          <div className="space-y-3 rounded-md bg-(--bg-surface-hover) p-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label
                  htmlFor="fb-pixel-id"
                  className="mb-1.5 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                >
                  Pixel ID
                </label>
                <input
                  id="fb-pixel-id"
                  type="text"
                  disabled={isReadOnly}
                  placeholder="e.g. 849201948201940"
                  className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:cursor-not-allowed disabled:opacity-60"
                  {...register("facebook.pixel_id")}
                />
                {errors.facebook?.pixel_id && (
                  <FieldError>{errors.facebook.pixel_id.message}</FieldError>
                )}
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="fb-test-event"
                    className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
                  >
                    Test event code{" "}
                    <span className="font-normal text-(--text-muted)">
                      (optional)
                    </span>
                  </label>
                  <span className="shrink-0 text-xs font-medium text-amber-600">
                    Clear before live campaigns
                  </span>
                </div>
                <div className="flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-surface) pr-2 pl-3">
                  <FlaskConical className="mr-2 size-3.5 shrink-0 text-(--text-muted)" />
                  <input
                    id="fb-test-event"
                    type="text"
                    disabled={isReadOnly}
                    placeholder="TEST84920"
                    className="h-full min-w-0 flex-1 bg-transparent text-sm text-(--text-primary) outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    {...register("facebook.test_event_code")}
                  />
                </div>
                {errors.facebook?.test_event_code && (
                  <FieldError>
                    {errors.facebook.test_event_code.message}
                  </FieldError>
                )}
              </div>
            </div>

            <MaskedTokenField
              id="fb-token"
              label="Conversions API Access Token"
              saved={data.facebook.token_saved}
              savedAt={data.facebook.token_updated_at}
              editing={editingFbToken}
              onReplace={() => setEditingFbToken(true)}
              onCancel={() => setEditingFbToken(false)}
              register={register("facebook.token_input")}
              error={errors.facebook?.token_input?.message}
              disabled={isReadOnly}
            />
          </div>
        ) : null}
      </section>

      <section className="space-y-4 rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <Controller
          control={control}
          name="tiktok.enabled"
          render={({ field }) => (
            <IntegrationHeader
              iconBg="bg-fuchsia-50 text-fuchsia-600"
              icon={<TrendingUp className="size-4" />}
              title="TikTok Pixel & Events API"
              description="Measure TikTok advertising conversions, sync catalog engagements, and optimize checkout funnel events."
              statusActive={field.value}
              externalLabel="TikTok Ads Manager"
              externalHref="https://ads.tiktok.com/i18n/dashboard"
              enabled={field.value}
              onToggle={field.onChange}
              disabled={isReadOnly}
            />
          )}
        />

        {ttEnabled ? (
          <div className="space-y-3 rounded-md bg-(--bg-surface-hover) p-3">
            <div>
              <label
                htmlFor="tt-pixel-id"
                className="mb-1.5 block text-xs font-semibold tracking-wider text-(--text-muted) uppercase"
              >
                Pixel ID
              </label>
              <input
                id="tt-pixel-id"
                type="text"
                disabled={isReadOnly}
                placeholder="e.g. CTR9824X82901P"
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:cursor-not-allowed disabled:opacity-60"
                {...register("tiktok.pixel_id")}
              />
              {errors.tiktok?.pixel_id && (
                <FieldError>{errors.tiktok.pixel_id.message}</FieldError>
              )}
            </div>

            <MaskedTokenField
              id="tt-token"
              label="Events API Access Token"
              saved={data.tiktok.token_saved}
              savedAt={data.tiktok.token_updated_at}
              editing={editingTtToken}
              onReplace={() => setEditingTtToken(true)}
              onCancel={() => setEditingTtToken(false)}
              register={register("tiktok.token_input")}
              error={errors.tiktok?.token_input?.message}
              disabled={isReadOnly}
            />
          </div>
        ) : null}
      </section>

      <section className="space-y-4 rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
        <Controller
          control={control}
          name="gtm.enabled"
          render={({ field }) => (
            <IntegrationHeader
              iconBg="bg-indigo-50 text-indigo-600"
              icon={<Tag className="size-4" />}
              title="Google Tag Manager"
              description="Deploy tracking tags, conversion scripts, and analytics via a single GTM container without editing storefront code."
              statusActive={field.value}
              statusNote="Container"
              externalLabel="Tag Manager Console"
              externalHref="https://tagmanager.google.com/"
              enabled={field.value}
              onToggle={field.onChange}
              disabled={isReadOnly}
            />
          )}
        />

        {gtmEnabled ? (
          <div className="space-y-3 rounded-md bg-(--bg-surface-hover) p-3">
            <div>
              <label
                htmlFor="gtm-container"
                className="mb-1.5 block text-[11px] font-semibold tracking-wider text-(--text-muted) uppercase"
              >
                Container ID
              </label>
              <input
                id="gtm-container"
                type="text"
                placeholder="GTM-XXXXXXX"
                autoComplete="off"
                spellCheck={false}
                disabled={isReadOnly}
                className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 font-mono text-[13px] tracking-wide text-(--text-primary) transition-all outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:cursor-not-allowed disabled:opacity-60"
                {...register("gtm.container_id")}
              />
              {errors.gtm?.container_id && (
                <FieldError>{errors.gtm.container_id.message}</FieldError>
              )}
              <p className="mt-1 text-[11px] text-(--text-muted)">
                Find it at the top of your GTM dashboard (format: GTM-XXXXXXX).
                Publicly safe to share — no secret needed.
              </p>
            </div>

            <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-3">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 size-3.5 shrink-0 text-(--text-muted)" />
                <p className="text-[11px] leading-relaxed text-(--text-muted)">
                  Container is injected into storefront pages on next deploy. For
                  server-side tagging (sGTM), configure the separate
                  server-container URL — not managed here.
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface-hover) px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-(--text-muted)">
          <Lock className="size-3.5 shrink-0" />
          <span>
            Tokens are stored securely using field-level encryption and are never
            shown again in plain text.
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-muted)">
          <BadgeCheck className="size-3.5" />
          TLS 1.3 Strict
        </span>
      </div>
    </SettingsLayout>
  )
}
