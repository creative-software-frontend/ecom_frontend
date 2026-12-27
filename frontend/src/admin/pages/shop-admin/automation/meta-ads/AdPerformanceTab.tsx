import { useState, type FormEvent } from "react"
import { Pause, Play, Plus, Search, Trash2 } from "lucide-react"
import { ConfirmationDialog } from "../../../../components/common/ConfirmationDialog"
import { DialogShell } from "../../../../components/common/DialogShell"
import { EmptyState } from "../../../../components/common/EmptyState"
import { ErrorState } from "../../../../components/common/ErrorState"
import { LoadingState } from "../../../../components/common/LoadingState"
import { StatusBadge } from "../../../../components/common/StatusBadge"
import type { StatusBadgeVariant } from "../../../../components/common/StatusBadge"
import { formatFixed } from "../../../../lib/formatNumber"
import {
  calcIntPercent,
  calcRealCpaBdt,
  formatBdt,
  formatUsd,
  parseScaledDecimal,
  usdToBdtRounded,
  type MetaAdCampaign,
  type MetaCampaignCounts,
  type MetaCampaignStatus,
  type MetaCreateCampaignInput,
  type MetaVerdict,
  type MetaVerdictFilter,
} from "../../../../types/metaAds"

type AdPerformanceTabProps = {
  items: MetaAdCampaign[]
  counts: MetaCampaignCounts
  search: string
  onSearchChange: (value: string) => void
  verdictFilter: MetaVerdictFilter
  onVerdictFilterChange: (value: MetaVerdictFilter) => void
  usdRate: string
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  isCreating: boolean
  isUpdatingStatus: boolean
  isDeleting: boolean
  createError: string | null
  actionError: string | null
  onCreateCampaign: (
    input: MetaCreateCampaignInput,
    onDone?: () => void
  ) => void
  onPauseCampaign: (id: number, onDone?: () => void) => void
  onResumeCampaign: (id: number, onDone?: () => void) => void
  onDeleteCampaign: (id: number, onDone?: () => void) => void
  onClearActionError: () => void
}

type CreateForm = {
  name: string
  externalCampaignId: string
  objective: string
  status: MetaCampaignStatus
  verdict: MetaVerdict
  spendUsd: string
  clicks: string
  ctr: string
  orders: string
  delivered: string
  returned: string
  revenueBdt: string
  recommendation: string
}

const EMPTY_FORM: CreateForm = {
  name: "",
  externalCampaignId: "",
  objective: "",
  status: "active",
  verdict: "watch",
  spendUsd: "0.00",
  clicks: "0",
  ctr: "0.00",
  orders: "0",
  delivered: "0",
  returned: "0",
  revenueBdt: "0",
  recommendation: "",
}

const VERDICT_FILTERS: { key: MetaVerdictFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "scale", label: "Scale" },
  { key: "watch", label: "Watch" },
  { key: "pause", label: "Pause" },
]

const inputClassName =
  "h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"

function verdictBadgeVariant(verdict: MetaVerdict): StatusBadgeVariant {
  if (verdict === "scale") return "success"
  if (verdict === "watch") return "warning"
  return "danger"
}

function optionalDecimal(
  raw: string,
  decimals: number,
  max: string,
  label: string,
  errors: Record<string, string>,
  key: string
): string | undefined {
  const value = raw.trim()
  if (value === "") return undefined
  const regex = new RegExp(`^\\d+(\\.\\d{1,${decimals}})?$`)
  if (!regex.test(value)) {
    errors[key] =
      `${label} must be a non-negative number with up to ${decimals} decimal places.`
    return undefined
  }
  const scaled = parseScaledDecimal(value, decimals)
  const maxScaled = parseScaledDecimal(max, decimals)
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

export function AdPerformanceTab({
  items,
  counts,
  search,
  onSearchChange,
  verdictFilter,
  onVerdictFilterChange,
  usdRate,
  isLoading,
  errorMessage,
  onRetry,
  canCreate,
  canUpdate,
  canDelete,
  isCreating,
  isUpdatingStatus,
  isDeleting,
  createError,
  actionError,
  onCreateCampaign,
  onPauseCampaign,
  onResumeCampaign,
  onDeleteCampaign,
  onClearActionError,
}: AdPerformanceTabProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [form, setForm] = useState<CreateForm>(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [pauseCampaignId, setPauseCampaignId] = useState<number | null>(null)
  const [deleteCampaignId, setDeleteCampaignId] = useState<number | null>(null)

  const pendingPauseCampaign =
    items.find((campaign) => campaign.id === pauseCampaignId) ?? null
  const pendingDeleteCampaign =
    items.find((campaign) => campaign.id === deleteCampaignId) ?? null

  const openCreate = () => {
    setForm(EMPTY_FORM)
    setFormErrors({})
    setIsCreateOpen(true)
  }

  const closeCreate = () => {
    setIsCreateOpen(false)
    setFormErrors({})
  }

  const clearFilters = () => {
    onSearchChange("")
    onVerdictFilterChange("all")
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors: Record<string, string> = {}
    const name = form.name.trim()
    if (!name) errors.name = "Campaign name is required."
    else if (name.length > 200)
      errors.name = "Campaign name must be 200 characters or fewer."

    const externalCampaignId = form.externalCampaignId.trim()
    if (externalCampaignId.length > 100)
      errors.externalCampaignId =
        "External campaign ID must be 100 characters or fewer."

    const objective = form.objective.trim()
    if (objective.length > 100)
      errors.objective = "Objective must be 100 characters or fewer."

    const recommendation = form.recommendation.trim()
    if (recommendation.length > 500)
      errors.recommendation = "Recommendation must be 500 characters or fewer."

    const spendUsd = optionalDecimal(
      form.spendUsd,
      2,
      "10000000",
      "Spend (USD)",
      errors,
      "spendUsd"
    )
    const ctr = optionalDecimal(form.ctr, 2, "100", "CTR", errors, "ctr")
    const clicks = optionalInt(form.clicks, "Clicks", errors, "clicks")
    const orders = optionalInt(form.orders, "Orders", errors, "orders")
    const delivered = optionalInt(
      form.delivered,
      "Delivered",
      errors,
      "delivered"
    )
    const returned = optionalInt(form.returned, "Returned", errors, "returned")
    const revenueBdt = optionalInt(
      form.revenueBdt,
      "Revenue (BDT)",
      errors,
      "revenueBdt"
    )

    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    const input: MetaCreateCampaignInput = {
      name,
      status: form.status,
      verdict: form.verdict,
    }
    if (externalCampaignId) input.externalCampaignId = externalCampaignId
    if (objective) input.objective = objective
    if (spendUsd !== undefined) input.spendUsd = spendUsd
    if (ctr !== undefined) input.ctr = ctr
    if (clicks !== undefined) input.clicks = clicks
    if (orders !== undefined) input.orders = orders
    if (delivered !== undefined) input.delivered = delivered
    if (returned !== undefined) input.returned = returned
    if (revenueBdt !== undefined) input.revenueBdt = revenueBdt
    if (recommendation) input.recommendation = recommendation

    onCreateCampaign(input, closeCreate)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) p-3">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-(--text-muted)"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search name or objective"
            aria-label="Search campaigns by name or objective"
            className="h-8 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-8 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Verdict filter"
        >
          {VERDICT_FILTERS.map((filter) => {
            const active = verdictFilter === filter.key
            return (
              <button
                key={filter.key}
                type="button"
                aria-pressed={active}
                onClick={() => onVerdictFilterChange(filter.key)}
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

        {canCreate ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) transition-colors hover:bg-(--primary-hover)"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add Campaign
          </button>
        ) : null}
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
          <p className="text-sm text-(--text-muted)">Loading campaigns...</p>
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
            title="No campaigns found"
            description="Try a different search term or verdict filter, or add a campaign."
            action={
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={clearFilters}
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
                    Add Campaign
                  </button>
                ) : null}
              </div>
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-(--border-light) bg-(--bg-surface)">
          <table className="w-full min-w-280 text-left text-xs">
            <thead className="bg-(--bg-table-header) text-(--text-muted)">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Campaign
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Status
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Verdict
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Spend
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Clicks / CTR
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Orders / Delivered / Return %
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Real CPA
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((campaign) => {
                const realCpa = calcRealCpaBdt(
                  campaign.spendUsd,
                  campaign.delivered,
                  usdRate
                )
                const returnRate = calcIntPercent(
                  campaign.returned,
                  campaign.orders
                )

                return (
                  <tr
                    key={campaign.id}
                    className="border-t border-(--border-light)"
                  >
                    <td className="max-w-xs px-3 py-2.5 align-top">
                      <p className="text-sm font-medium text-(--text-primary)">
                        {campaign.name}
                      </p>
                      <p className="mt-0.5 text-xs text-(--text-muted)">
                        {campaign.objective}
                      </p>
                      {campaign.recommendation ? (
                        <p className="mt-1 text-xs text-(--text-muted)">
                          {campaign.recommendation}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <StatusBadge
                        variant={
                          campaign.status === "active" ? "active" : "inactive"
                        }
                        label={
                          campaign.status === "active" ? "Active" : "Paused"
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <StatusBadge
                        variant={verdictBadgeVariant(campaign.verdict)}
                        label={
                          campaign.verdict === "scale"
                            ? "Scale"
                            : campaign.verdict === "watch"
                              ? "Watch"
                              : "Pause"
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5 align-top text-(--text-primary) tabular-nums">
                      <span className="font-medium">
                        {formatUsd(campaign.spendUsd)}
                      </span>
                      <span className="mt-0.5 block text-(--text-muted)">
                        {formatBdt(usdToBdtRounded(campaign.spendUsd, usdRate))}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top text-(--text-primary) tabular-nums">
                      <span className="font-medium">{campaign.clicks}</span>
                      <span className="mt-0.5 block text-(--text-muted)">
                        {formatFixed(campaign.ctr, 2)}% CTR
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top text-(--text-primary) tabular-nums">
                      <span className="font-medium">
                        {campaign.orders} / {campaign.delivered}
                      </span>
                      <span className="mt-0.5 block text-(--text-muted)">
                        {returnRate}% returned
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top font-medium text-(--text-primary) tabular-nums">
                      {realCpa === null ? "—" : formatBdt(realCpa)}
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canUpdate ? (
                          campaign.status === "active" ? (
                            <button
                              type="button"
                              disabled={isUpdatingStatus}
                              onClick={() => {
                                onClearActionError()
                                setPauseCampaignId(campaign.id)
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
                            >
                              <Pause className="size-3" aria-hidden="true" />
                              Pause
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isUpdatingStatus}
                              onClick={() => {
                                onClearActionError()
                                onResumeCampaign(campaign.id)
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--primary-soft) px-2 text-xs font-medium text-(--primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
                            >
                              <Play className="size-3" aria-hidden="true" />
                              Resume
                            </button>
                          )
                        ) : null}
                        {canDelete ? (
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => {
                              onClearActionError()
                              setDeleteCampaignId(campaign.id)
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
                          >
                            <Trash2 className="size-3" aria-hidden="true" />
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmationDialog
        open={pauseCampaignId !== null}
        title="Pause this campaign?"
        description={
          pendingPauseCampaign
            ? `Pause "${pendingPauseCampaign.name}"? You can resume it from the same row.`
            : "This campaign will be paused."
        }
        confirmLabel="Pause campaign"
        cancelLabel="Keep active"
        variant="warning"
        icon={Pause}
        isPending={isUpdatingStatus}
        errorMessage={actionError}
        onCancel={() => {
          onClearActionError()
          setPauseCampaignId(null)
        }}
        onConfirm={() => {
          if (pauseCampaignId !== null) {
            onClearActionError()
            onPauseCampaign(pauseCampaignId, () => setPauseCampaignId(null))
          }
        }}
      />

      <ConfirmationDialog
        open={deleteCampaignId !== null}
        title="Delete this campaign?"
        description={
          pendingDeleteCampaign
            ? `Delete "${pendingDeleteCampaign.name}"? This removes the campaign record from your shop database.`
            : "This campaign will be deleted."
        }
        confirmLabel="Delete campaign"
        cancelLabel="Cancel"
        variant="danger"
        icon={Trash2}
        isPending={isDeleting}
        errorMessage={actionError}
        onCancel={() => {
          onClearActionError()
          setDeleteCampaignId(null)
        }}
        onConfirm={() => {
          if (deleteCampaignId !== null) {
            onClearActionError()
            onDeleteCampaign(deleteCampaignId, () => setDeleteCampaignId(null))
          }
        }}
      />

      {isCreateOpen ? (
        <DialogShell
          title="Add Campaign"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Record a Meta campaign in your shop ledger.
            </p>
          }
          titleId="meta-create-campaign-title"
          onClose={closeCreate}
        >
          <form onSubmit={handleSubmit} noValidate>
            <div className="max-h-[70vh] space-y-3 overflow-y-auto px-5 py-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Campaign Name *
                </span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  maxLength={200}
                  placeholder="e.g. Cotton Panjabi – Prospecting"
                  className={inputClassName}
                />
                {formErrors.name ? (
                  <span className="text-xs text-(--status-cancelled-text)">
                    {formErrors.name}
                  </span>
                ) : null}
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    External Campaign ID
                  </span>
                  <input
                    type="text"
                    value={form.externalCampaignId}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        externalCampaignId: event.target.value,
                      }))
                    }
                    maxLength={100}
                    className={inputClassName}
                  />
                  {formErrors.externalCampaignId ? (
                    <span className="text-xs text-(--status-cancelled-text)">
                      {formErrors.externalCampaignId}
                    </span>
                  ) : null}
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Objective
                  </span>
                  <input
                    type="text"
                    value={form.objective}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        objective: event.target.value,
                      }))
                    }
                    maxLength={100}
                    placeholder="Sales conversions"
                    className={inputClassName}
                  />
                  {formErrors.objective ? (
                    <span className="text-xs text-(--status-cancelled-text)">
                      {formErrors.objective}
                    </span>
                  ) : null}
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Status
                  </span>
                  <select
                    value={form.status}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        status: event.target.value as MetaCampaignStatus,
                      }))
                    }
                    className={inputClassName}
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-(--text-primary)">
                    Verdict
                  </span>
                  <select
                    value={form.verdict}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        verdict: event.target.value as MetaVerdict,
                      }))
                    }
                    className={inputClassName}
                  >
                    <option value="scale">Scale</option>
                    <option value="watch">Watch</option>
                    <option value="pause">Pause</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {(
                  [
                    ["clicks", "Clicks"],
                    ["orders", "Orders"],
                    ["delivered", "Delivered"],
                    ["returned", "Returned"],
                    ["revenueBdt", "Revenue (BDT)"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block space-y-1">
                    <span className="text-xs font-medium text-(--text-primary)">
                      {label}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form[key]}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          [key]: event.target.value,
                        }))
                      }
                      className={inputClassName}
                    />
                    {formErrors[key] ? (
                      <span className="text-xs text-(--status-cancelled-text)">
                        {formErrors[key]}
                      </span>
                    ) : null}
                  </label>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-(--text-primary)">
                  Recommendation
                </span>
                <textarea
                  value={form.recommendation}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      recommendation: event.target.value,
                    }))
                  }
                  maxLength={500}
                  rows={2}
                  className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-2 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary) focus:outline-none"
                />
                {formErrors.recommendation ? (
                  <span className="text-xs text-(--status-cancelled-text)">
                    {formErrors.recommendation}
                  </span>
                ) : null}
              </label>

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
                {isCreating ? "Saving..." : "Add campaign"}
              </button>
            </div>
          </form>
        </DialogShell>
      ) : null}
    </div>
  )
}
