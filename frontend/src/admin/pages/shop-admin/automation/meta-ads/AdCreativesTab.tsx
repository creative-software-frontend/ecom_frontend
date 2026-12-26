import { useState, type FormEvent } from "react"
import { Link } from "react-router"
import {
  ArrowUpRight,
  Clapperboard,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  type LucideIcon,
} from "lucide-react"
import { ConfirmationDialog } from "../../../../components/common/ConfirmationDialog"
import { DialogShell } from "../../../../components/common/DialogShell"
import { EmptyState } from "../../../../components/common/EmptyState"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import { formatFixed } from "../../../../lib/formatNumber"
import {
  calcRealCpaBdt,
  formatBdt,
  formatUsd,
  usdToBdtRounded,
  type MetaAdCampaign,
  type MetaAdCreative,
  type MetaCreativeCounts,
  type MetaCreativeFormat,
  type MetaCreativeStatus,
  type MetaCreateCreativeInput,
  type MetaFormatFilter,
  parseScaledDecimal,
} from "../../../../types/metaAds"

type AdCreativesTabProps = {
  items: MetaAdCreative[]
  counts: MetaCreativeCounts
  formatFilter: MetaFormatFilter
  onFormatFilterChange: (value: MetaFormatFilter) => void
  campaigns: MetaAdCampaign[]
  usdRate: string
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  canCreate: boolean
  canDelete: boolean
  isCreating: boolean
  isDeleting: boolean
  createError: string | null
  actionError: string | null
  onCreateCreative: (
    input: MetaCreateCreativeInput,
    onDone?: () => void
  ) => void
  onDeleteCreative: (id: number, onDone?: () => void) => void
  onClearActionError: () => void
}

type CreateForm = {
  title: string
  format: MetaCreativeFormat
  campaignId: string
  campaignName: string
  hook: string
  spendUsd: string
  ctr: string
  orders: string
  delivered: string
  status: MetaCreativeStatus
}

const EMPTY_FORM: CreateForm = {
  title: "",
  format: "Image 1:1",
  campaignId: "",
  campaignName: "",
  hook: "",
  spendUsd: "0.00",
  ctr: "0.00",
  orders: "0",
  delivered: "0",
  status: "fresh",
}

const FORMAT_FILTERS: { key: MetaFormatFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "Image 1:1", label: "Image 1:1" },
  { key: "Reel 9:16", label: "Reel 9:16" },
  { key: "Carousel", label: "Carousel" },
]

const FORMAT_OPTIONS: MetaCreativeFormat[] = [
  "Image 1:1",
  "Reel 9:16",
  "Carousel",
]

const STATUS_OPTIONS: MetaCreativeStatus[] = ["winner", "fresh", "fatigue"]

const FORMAT_ICONS: Record<MetaCreativeFormat, LucideIcon> = {
  "Image 1:1": ImageIcon,
  "Reel 9:16": Clapperboard,
  Carousel: Layers,
}

const CREATIVE_BADGES: Record<
  MetaCreativeStatus,
  { variant: StatusBadgeVariant; label: string }
> = {
  winner: { variant: "success", label: "Winner" },
  fresh: { variant: "info", label: "Fresh" },
  fatigue: { variant: "warning", label: "Fatigue" },
}

const inputClassName =
  "h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"

type MiniStatProps = {
  label: string
  value: string
  sub?: string
}

function MiniStat({ label, value, sub }: MiniStatProps) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-2">
      <p className="text-xs text-(--text-muted)">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-(--text-primary) tabular-nums">
        {value}
      </p>
      {sub ? (
        <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">{sub}</p>
      ) : null}
    </div>
  )
}

function optionalDecimal(
  raw: string,
  max: string,
  label: string,
  errors: Record<string, string>,
  key: string
): string | undefined {
  const value = raw.trim()
  if (value === "") return undefined
  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    errors[key] =
      `${label} must be a non-negative number with up to 2 decimal places.`
    return undefined
  }
  const scaled = parseScaledDecimal(value, 2)
  const maxScaled = parseScaledDecimal(max, 2)
  if (scaled > maxScaled) {
    errors[key] = `${label} is above the allowed maximum.`
    return undefined
  }
  return value
}

function optionalInt(
  raw: string,
  label: string,
  errors: Record<string, string>,
  key: string
): number | undefined {
  const value = raw.trim()
  if (value === "") return undefined
  if (!/^\d+$/.test(value)) {
    errors[key] = `${label} must be a whole number of 0 or more.`
    return undefined
  }
  return Number(value)
}

export function AdCreativesTab({
  items,
  counts,
  formatFilter,
  onFormatFilterChange,
  campaigns,
  usdRate,
  isLoading,
  errorMessage,
  onRetry,
  canCreate,
  canDelete,
  isCreating,
  isDeleting,
  createError,
  actionError,
  onCreateCreative,
  onDeleteCreative,
  onClearActionError,
}: AdCreativesTabProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [form, setForm] = useState<CreateForm>(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [deleteCreativeId, setDeleteCreativeId] = useState<number | null>(null)

  const pendingDeleteCreative =
    items.find((creative) => creative.id === deleteCreativeId) ?? null

  const openCreate = () => {
    setForm(EMPTY_FORM)
    setFormErrors({})
    setIsCreateOpen(true)
  }

  const closeCreate = () => {
    setIsCreateOpen(false)
    setFormErrors({})
  }

  const handleCampaignChange = (value: string) => {
    const selected = campaigns.find((campaign) => String(campaign.id) === value)
    setForm((current) => ({
      ...current,
      campaignId: value,
      campaignName: selected ? selected.name : current.campaignName,
    }))
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors: Record<string, string> = {}
    const title = form.title.trim()
    if (!title) errors.title = "Creative title is required."
    else if (title.length > 200)
      errors.title = "Creative title must be 200 characters or fewer."

    const campaignName = form.campaignName.trim()
    if (campaignName.length > 200)
      errors.campaignName = "Campaign name must be 200 characters or fewer."

    const hook = form.hook.trim()
    if (hook.length > 500) errors.hook = "Hook must be 500 characters or fewer."

    const spendUsd = optionalDecimal(
      form.spendUsd,
      "10000000",
      "Spend (USD)",
      errors,
      "spendUsd"
    )
    const ctr = optionalDecimal(form.ctr, "100", "CTR", errors, "ctr")
    const orders = optionalInt(form.orders, "Orders", errors, "orders")
    const delivered = optionalInt(
      form.delivered,
      "Delivered",
      errors,
      "delivered"
    )

    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    const input: MetaCreateCreativeInput = {
      title,
      format: form.format,
      status: form.status,
    }
    if (form.campaignId) input.campaignId = Number(form.campaignId)
    if (campaignName) input.campaignName = campaignName
    if (hook) input.hook = hook
    if (spendUsd !== undefined) input.spendUsd = spendUsd
    if (ctr !== undefined) input.ctr = ctr
    if (orders !== undefined) input.orders = orders
    if (delivered !== undefined) input.delivered = delivered

    onCreateCreative(input, closeCreate)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-3">
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Format filter"
        >
          {FORMAT_FILTERS.map((filter) => {
            const active = formatFilter === filter.key
            return (
              <button
                key={filter.key}
                type="button"
                aria-pressed={active}
                onClick={() => onFormatFilterChange(filter.key)}
                className={[
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                  active
                    ? "bg-(--primary) text-(--primary-foreground)"
                    : "border border-(--border-light) bg-(--bg-surface) text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)",
                ].join(" ")}
              >
                {filter.label}
                <span className="tabular-nums">({counts[filter.key]})</span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-(--text-muted)">
            Real CPA is calculated per delivered order.
          </p>
          {canCreate ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add Creative
            </button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
        >
          {actionError}
        </div>
      ) : null}

      {isLoading ? (
        <LoadingState className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10">
          <p className="text-sm text-(--text-muted)">Loading creatives...</p>
        </LoadingState>
      ) : errorMessage ? (
        <ErrorState
          className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10"
          message={errorMessage}
          onRetry={onRetry}
          messageClassName="text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-3 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          role="alert"
        />
      ) : items.length === 0 ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-10">
          <EmptyState
            title="No creatives found"
            description="No creative uses this format yet."
            action={
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onFormatFilterChange("all")}
                  className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  Clear filters
                </button>
                {canCreate ? (
                  <button
                    type="button"
                    onClick={openCreate}
                    className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
                  >
                    Add Creative
                  </button>
                ) : null}
              </div>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((creative) => {
            const Icon = FORMAT_ICONS[creative.format]
            const badge = CREATIVE_BADGES[creative.status]
            const realCpa = calcRealCpaBdt(
              creative.spendUsd,
              creative.delivered,
              usdRate
            )

            return (
              <article
                key={creative.id}
                className="flex flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"
              >
                <div className="relative m-3 flex h-28 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-app)">
                  <Icon
                    className="size-9 text-(--primary)"
                    aria-hidden="true"
                  />
                  <span className="absolute top-2 left-2 inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
                    {creative.format}
                  </span>
                </div>

                <div className="flex-1 space-y-3 px-3 pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-(--text-primary)">
                        {creative.title}
                      </h3>
                      <Link
                        to="/shop/automation/meta-ads?tab=performance"
                        className="mt-0.5 inline-block text-xs font-medium text-(--primary) hover:underline"
                      >
                        {creative.campaignName}
                      </Link>
                    </div>
                    <StatusBadge variant={badge.variant} label={badge.label} />
                  </div>

                  {creative.hook ? (
                    <blockquote className="border-l-2 border-(--primary) bg-(--primary-soft) px-2 py-1.5 text-xs text-(--text-primary) italic">
                      “{creative.hook}”
                    </blockquote>
                  ) : null}

                  <div className="grid grid-cols-2 gap-2">
                    <MiniStat
                      label="Spend"
                      value={formatUsd(creative.spendUsd)}
                      sub={formatBdt(
                        usdToBdtRounded(creative.spendUsd, usdRate)
                      )}
                    />
                    <MiniStat
                      label="CTR"
                      value={`${formatFixed(creative.ctr, 2)}%`}
                    />
                    <MiniStat
                      label="Delivered"
                      value={String(creative.delivered)}
                      sub={`${creative.orders} orders`}
                    />
                    <MiniStat
                      label="Real CPA"
                      value={realCpa === null ? "—" : formatBdt(realCpa)}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-(--border-light) bg-(--bg-app) px-3 py-2">
                  <Link
                    to="/shop/automation/ai-studio?tab=write"
                    className="inline-flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
                  >
                    Make variation in AI Studio
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </Link>
                  {canDelete ? (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => {
                        onClearActionError()
                        setDeleteCreativeId(creative.id)
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
                    >
                      <Trash2 className="size-3" aria-hidden="true" />
                      Delete
                    </button>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      )}

      <ConfirmationDialog
        open={deleteCreativeId !== null}
        title="Delete this creative?"
        description={
          pendingDeleteCreative
            ? `Delete "${pendingDeleteCreative.title}"? This removes the creative from your shop database.`
            : "This creative will be deleted."
        }
        confirmLabel="Delete creative"
        cancelLabel="Cancel"
        variant="danger"
        icon={Trash2}
        isPending={isDeleting}
        errorMessage={actionError}
        onCancel={() => {
          onClearActionError()
          setDeleteCreativeId(null)
        }}
        onConfirm={() => {
          if (deleteCreativeId !== null) {
            onClearActionError()
            onDeleteCreative(deleteCreativeId, () => setDeleteCreativeId(null))
          }
        }}
      />

      {isCreateOpen ? (
        <DialogShell
          title="Add Creative"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Record an ad creative in your shop ledger.
            </p>
          }
          titleId="meta-create-creative-title"
          onClose={closeCreate}
        >
          <form onSubmit={handleSubmit} noValidate>
            <div className="max-h-[70vh] space-y-3 overflow-y-auto px-5 py-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Creative Title *
                </span>
                <input
                  type="text"
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  maxLength={200}
                  placeholder="e.g. Panjabi Weekend Offer"
                  className={inputClassName}
                />
                {formErrors.title ? (
                  <span className="text-xs text-(--status-cancelled-text)">
                    {formErrors.title}
                  </span>
                ) : null}
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Format
                  </span>
                  <select
                    value={form.format}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        format: event.target.value as MetaCreativeFormat,
                      }))
                    }
                    className={inputClassName}
                  >
                    {FORMAT_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Status
                  </span>
                  <select
                    value={form.status}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        status: event.target.value as MetaCreativeStatus,
                      }))
                    }
                    className={inputClassName}
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {CREATIVE_BADGES[option].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Linked Campaign
                </span>
                <select
                  value={form.campaignId}
                  onChange={(event) => handleCampaignChange(event.target.value)}
                  className={inputClassName}
                >
                  <option value="">None</option>
                  {campaigns.map((campaign) => (
                    <option key={campaign.id} value={String(campaign.id)}>
                      {campaign.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Campaign Name
                </span>
                <input
                  type="text"
                  value={form.campaignName}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      campaignName: event.target.value,
                    }))
                  }
                  maxLength={200}
                  className={inputClassName}
                />
                {formErrors.campaignName ? (
                  <span className="text-xs text-(--status-cancelled-text)">
                    {formErrors.campaignName}
                  </span>
                ) : null}
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Hook
                </span>
                <textarea
                  value={form.hook}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      hook: event.target.value,
                    }))
                  }
                  maxLength={500}
                  rows={2}
                  className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-2 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"
                />
                {formErrors.hook ? (
                  <span className="text-xs text-(--status-cancelled-text)">
                    {formErrors.hook}
                  </span>
                ) : null}
              </label>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Spend (USD)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.spendUsd}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        spendUsd: event.target.value,
                      }))
                    }
                    className={inputClassName}
                  />
                  {formErrors.spendUsd ? (
                    <span className="text-xs text-(--status-cancelled-text)">
                      {formErrors.spendUsd}
                    </span>
                  ) : null}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    CTR (%)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.ctr}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        ctr: event.target.value,
                      }))
                    }
                    className={inputClassName}
                  />
                  {formErrors.ctr ? (
                    <span className="text-xs text-(--status-cancelled-text)">
                      {formErrors.ctr}
                    </span>
                  ) : null}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Orders
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.orders}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        orders: event.target.value,
                      }))
                    }
                    className={inputClassName}
                  />
                  {formErrors.orders ? (
                    <span className="text-xs text-(--status-cancelled-text)">
                      {formErrors.orders}
                    </span>
                  ) : null}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Delivered
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.delivered}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        delivered: event.target.value,
                      }))
                    }
                    className={inputClassName}
                  />
                  {formErrors.delivered ? (
                    <span className="text-xs text-(--status-cancelled-text)">
                      {formErrors.delivered}
                    </span>
                  ) : null}
                </label>
              </div>

              {createError ? (
                <p
                  role="alert"
                  className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 p-2 text-xs text-(--status-cancelled-text)"
                >
                  {createError}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
              <button
                type="button"
                onClick={closeCreate}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover) disabled:opacity-50"
              >
                {isCreating ? "Saving..." : "Add creative"}
              </button>
            </div>
          </form>
        </DialogShell>
      ) : null}
    </div>
  )
}
