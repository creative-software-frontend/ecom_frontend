import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Lock } from "lucide-react"
import { DialogShell } from "../common/DialogShell"
import { ErrorState } from "../common/ErrorState"
import { InlineNotice } from "../common/InlineNotice"
import { LoadingState } from "../common/LoadingState"
import { StatusBadge, type StatusBadgeVariant } from "../common/StatusBadge"
import { FormToggle } from "../settings/SettingsField"
import { superAdminCourierApi } from "../../api/superAdminCourierApi"
import { useEscapeKey } from "../../hooks/useEscapeKey"
import { getErrorMessage } from "../../lib/errors"
import type {
  CourierAccount,
  CourierAccountStatus,
  CourierSlug,
} from "../../types/courier"
import type { MarketingSettings } from "../../types/settings"
import type { SmsGatewayAccount } from "../../types/smsGateway"
import type { SuperAdminShopListItem } from "../../types/superAdmin"

const COURIER_NAMES: Record<CourierSlug, string> = {
  steadfast: "Steadfast",
  pathao: "Pathao",
  redx: "RedX",
  carrybee: "Carrybee",
}

const STATUS_META: Record<
  CourierAccountStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  connected: { label: "Connected", variant: "success" },
  ready: { label: "Ready", variant: "info" },
  not_connected: { label: "Not Configured", variant: "inactive" },
  error: { label: "Error", variant: "danger" },
}

const noticeClass = (variant: "success" | "error") =>
  variant === "success"
    ? "flex items-center justify-between gap-3 rounded border border-(--status-delivered-text) bg-(--status-delivered-bg) px-3 py-2 text-xs text-(--status-delivered-text)"
    : "flex items-center justify-between gap-3 rounded border border-(--status-cancelled-text) bg-(--status-cancelled-bg) px-3 py-2 text-xs text-(--status-cancelled-text)"

const courierLocksKey = (shopId: number) =>
  ["admin", "super", "shops", shopId, "courier-accounts"] as const

const smsGatewayKey = (shopId: number) =>
  ["admin", "super", "shops", shopId, "sms-gateway"] as const

const marketingKey = (shopId: number) =>
  ["admin", "super", "shops", shopId, "marketing"] as const

/** Hostname-only hint so a configured provider cannot leak anything secret. */
function endpointHint(endpointUrl: string | null): string {
  if (!endpointUrl) return "No endpoint configured"
  try {
    return new URL(endpointUrl).hostname
  } catch {
    return "Configured endpoint"
  }
}

type ShopCourierLocksDrawerProps = {
  open: boolean
  shop: SuperAdminShopListItem | null
  onClose: () => void
}

export function ShopCourierLocksDrawer({
  open,
  shop,
  onClose,
}: ShopCourierLocksDrawerProps) {
  useEscapeKey(onClose, open)

  if (!open || !shop) return null
  return <DrawerContent key={shop.id} shop={shop} onClose={onClose} />
}

function DrawerContent({
  shop,
  onClose,
}: {
  shop: SuperAdminShopListItem
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const queryKey = courierLocksKey(shop.id)
  const smsKey = smsGatewayKey(shop.id)
  const [notice, setNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)

  const accountsQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      superAdminCourierApi.listAccounts(shop.id, signal),
  })

  const smsQuery = useQuery({
    queryKey: smsKey,
    queryFn: ({ signal }) =>
      superAdminCourierApi.getSmsGateway(shop.id, signal),
  })

  const marketingQuery = useQuery({
    queryKey: marketingKey(shop.id),
    queryFn: ({ signal }) => superAdminCourierApi.getMarketing(shop.id, signal),
  })

  const lockMutation = useMutation({
    mutationFn: ({
      slug,
      isLocked,
    }: {
      slug: CourierSlug
      isLocked: boolean
    }) => superAdminCourierApi.setLock(shop.id, slug, isLocked),
    onMutate: async ({ slug, isLocked }) => {
      setNotice(null)
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<CourierAccount[]>(queryKey)
      queryClient.setQueryData<CourierAccount[]>(queryKey, (current) =>
        current?.map((account) =>
          account.slug === slug ? { ...account, isLocked } : account
        )
      )
      return { previous }
    },
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous)
      setNotice({
        variant: "error",
        message: getErrorMessage(error, "Could not update courier lock."),
      })
    },
    onSuccess: (_data, variables) => {
      setNotice({
        variant: "success",
        message: `${COURIER_NAMES[variables.slug]} credentials ${
          variables.isLocked ? "locked" : "unlocked"
        }.`,
      })
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey })
    },
  })

  const smsLockMutation = useMutation({
    mutationFn: (isLocked: boolean) =>
      superAdminCourierApi.setSmsGatewayLock(shop.id, isLocked),
    onMutate: async (isLocked) => {
      setNotice(null)
      await queryClient.cancelQueries({ queryKey: smsKey })
      const previous = queryClient.getQueryData<SmsGatewayAccount>(smsKey)
      queryClient.setQueryData<SmsGatewayAccount>(smsKey, (current) =>
        current ? { ...current, isLocked } : current
      )
      return { previous }
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(smsKey, context.previous)
      }
      setNotice({
        variant: "error",
        message: getErrorMessage(error, "Could not update SMS gateway lock."),
      })
    },
    onSuccess: (_data, isLocked) => {
      setNotice({
        variant: "success",
        message: `SMS gateway credentials ${isLocked ? "locked" : "unlocked"}.`,
      })
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: smsKey })
    },
  })

  const marketingLockMutation = useMutation({
    mutationFn: (isLocked: boolean) =>
      superAdminCourierApi.setMarketingLock(shop.id, isLocked),
    onMutate: async (isLocked) => {
      setNotice(null)
      const key = marketingKey(shop.id)
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<MarketingSettings>(key)
      queryClient.setQueryData<MarketingSettings>(key, (current) =>
        current ? { ...current, isLocked } : current
      )
      return { previous }
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(marketingKey(shop.id), context.previous)
      }
      setNotice({
        variant: "error",
        message: getErrorMessage(error, "Could not update marketing lock."),
      })
    },
    onSuccess: (_data, isLocked) => {
      setNotice({
        variant: "success",
        message: `Marketing credentials ${isLocked ? "locked" : "unlocked"}.`,
      })
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: marketingKey(shop.id) })
    },
  })

  return (
    <DialogShell
      title="API Credential Locks"
      titleId="shop-api-locks-title"
      subtitle={
        <p className="font-mono text-[11px] text-(--text-muted)">{shop.slug}</p>
      }
      icon={<Lock className="size-4" />}
      onClose={onClose}
      placement="drawer"
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {notice && (
            <InlineNotice
              message={notice.message}
              variant={notice.variant}
              className={noticeClass(notice.variant)}
              dismissLabel="Dismiss notice"
              onDismiss={() => setNotice(null)}
            />
          )}

          <section className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
              Courier Gateways
            </h3>

            {accountsQuery.isLoading && (
              <LoadingState className="py-10 text-center text-sm text-(--text-muted)">
                Loading courier accounts…
              </LoadingState>
            )}

            {accountsQuery.isError && (
              <ErrorState
                message={`Failed to load courier accounts: ${getErrorMessage(
                  accountsQuery.error,
                  "Unknown error"
                )}`}
                onRetry={() => void accountsQuery.refetch()}
                className="py-6 text-center text-sm text-(--status-cancelled-text)"
                buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
              />
            )}

            {accountsQuery.data?.map((account) => {
              const status = STATUS_META[account.status] ?? STATUS_META.error
              return (
                <div
                  key={account.slug}
                  className="rounded-md border border-(--border-light) bg-(--bg-app) p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-(--text-primary)">
                          {COURIER_NAMES[account.slug]}
                        </span>
                        <StatusBadge
                          variant={status.variant}
                          label={status.label}
                        />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--text-muted)">
                        <span>
                          {account.isSandbox ? "Sandbox" : "Production"}
                        </span>
                        <span>{account.enabled ? "Enabled" : "Disabled"}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-(--text-muted)">
                        {account.isLocked ? "Locked" : "Unlocked"}
                      </span>
                      <FormToggle
                        checked={account.isLocked}
                        disabled={lockMutation.isPending}
                        onChange={(next) =>
                          lockMutation.mutate({
                            slug: account.slug,
                            isLocked: next,
                          })
                        }
                        aria-label={`Lock ${COURIER_NAMES[account.slug]} credentials for ${shop.name}`}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
              SMS Gateway
            </h3>

            {smsQuery.isLoading && (
              <LoadingState className="py-6 text-center text-sm text-(--text-muted)">
                Loading SMS gateway…
              </LoadingState>
            )}

            {smsQuery.isError && (
              <ErrorState
                message={`Failed to load SMS gateway: ${getErrorMessage(
                  smsQuery.error,
                  "Unknown error"
                )}`}
                onRetry={() => void smsQuery.refetch()}
                className="py-4 text-center text-sm text-(--status-cancelled-text)"
                buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
              />
            )}

            {smsQuery.data && (
              <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-(--text-primary)">
                        Custom HTTP REST
                      </span>
                      <StatusBadge
                        variant={
                          (STATUS_META[smsQuery.data.status] ??
                            STATUS_META.error).variant
                        }
                        label={
                          (STATUS_META[smsQuery.data.status] ??
                            STATUS_META.error).label
                        }
                      />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--text-muted)">
                      <span>
                        {smsQuery.data.enabled ? "Enabled" : "Disabled"}
                      </span>
                      <span
                        className="max-w-[200px] truncate font-mono"
                        title={endpointHint(smsQuery.data.endpointUrl)}
                      >
                        {endpointHint(smsQuery.data.endpointUrl)}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-(--text-muted)">
                      {smsQuery.data.isLocked ? "Locked" : "Unlocked"}
                    </span>
                    <FormToggle
                      checked={smsQuery.data.isLocked}
                      disabled={smsLockMutation.isPending}
                      onChange={(next) => smsLockMutation.mutate(next)}
                      aria-label={`Lock SMS gateway credentials for ${shop.name}`}
                    />
                  </div>
                </div>
                {smsQuery.data.statusMessage && (
                  <p className="mt-2 text-[11px] text-(--text-muted)">
                    {smsQuery.data.statusMessage}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
              Marketing &amp; Tracking
            </h3>

            {marketingQuery.isLoading && (
              <LoadingState className="py-6 text-center text-sm text-(--text-muted)">
                Loading marketing settings…
              </LoadingState>
            )}

            {marketingQuery.isError && (
              <ErrorState
                message={`Failed to load marketing settings: ${getErrorMessage(
                  marketingQuery.error,
                  "Unknown error"
                )}`}
                onRetry={() => void marketingQuery.refetch()}
                className="py-4 text-center text-sm text-(--status-cancelled-text)"
                buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-3 py-1.5 text-xs font-medium text-(--text-primary)"
              />
            )}

            {marketingQuery.data && (
              <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-(--text-primary)">
                        Marketing Integrations
                      </span>
                      <StatusBadge
                        variant={
                          marketingQuery.data.facebook.enabled ||
                          marketingQuery.data.tiktok.enabled ||
                          marketingQuery.data.gtm.enabled
                            ? "success"
                            : "inactive"
                        }
                        label={
                          marketingQuery.data.facebook.enabled ||
                          marketingQuery.data.tiktok.enabled ||
                          marketingQuery.data.gtm.enabled
                            ? "Active"
                            : "Inactive"
                        }
                      />
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-(--text-muted)">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-(--text-primary)">
                          Facebook
                        </span>
                        <span>
                          {marketingQuery.data.facebook.enabled
                            ? "Enabled"
                            : "Disabled"}
                        </span>
                        <span>
                          Token:{" "}
                          {marketingQuery.data.facebook.token_saved
                            ? "Saved"
                            : "Not saved"}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-(--text-primary)">
                          TikTok
                        </span>
                        <span>
                          {marketingQuery.data.tiktok.enabled
                            ? "Enabled"
                            : "Disabled"}
                        </span>
                        <span>
                          Token:{" "}
                          {marketingQuery.data.tiktok.token_saved
                            ? "Saved"
                            : "Not saved"}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-(--text-primary)">
                          GTM
                        </span>
                        <span>
                          {marketingQuery.data.gtm.enabled ? "Enabled" : "Disabled"}
                        </span>
                        <span>
                          Container:{" "}
                          {marketingQuery.data.gtm.container_id
                            ? "Configured"
                            : "Not configured"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-(--text-muted)">
                      {marketingQuery.data.isLocked ? "Locked" : "Unlocked"}
                    </span>
                    <FormToggle
                      checked={marketingQuery.data.isLocked}
                      disabled={marketingLockMutation.isPending}
                      onChange={(next) => marketingLockMutation.mutate(next)}
                      aria-label={`Lock marketing credentials for ${shop.name}`}
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-2.5 text-[11px] leading-relaxed text-(--text-muted)">
            Locked credentials cannot be changed by shop users. Where supported,
            shop users can still enable, disable, and test integrations.
          </div>
        </div>

        <div className="border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            Close
          </button>
        </div>
      </div>
    </DialogShell>
  )
}
