import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ExternalLink,
  FileEdit,
  Link2,
  Plus,
  Search,
  Star,
  Trash2,
  Download,
  MoreVertical,
} from "lucide-react"
import { useAuth } from "../../auth/AuthProvider"
import { can } from "../../lib/permissions"
import { getErrorMessage } from "../../lib/errors"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { formatTaka } from "../../lib/orderStatus"
import { productImages } from "@/lib/storefrontApi"
import {
  landingPagesApi,
  landingPageQueryKeys,
} from "../../api/landingPagesApi"
import type { LandingPageItem, LandingStatus } from "../../types/landingPages"
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog"
import { PortalActionMenu } from "../../components/common/PortalActionMenu"
import { StatusBadge } from "../../components/common/StatusBadge"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
import { ErrorState } from "../../components/common/ErrorState"
import { EmptyState } from "../../components/common/EmptyState"
import DataTable, { type TableColumn } from "react-data-table-component"
import { downloadCsv } from "../../lib/csvExport"

type StatusFilter = "all" | LandingStatus

const statusLabel = (status: LandingStatus) =>
  status === "published" ? "Published" : "Draft"

const templateLabel = (template: LandingPageItem["template"]) =>
  template === "minimal-offer" ? "Minimal Offer" : "Classic COD"

function productThumb(images: unknown): string | null {
  const first = productImages(images)[0]
  return typeof first === "string" && first ? first : null
}

function publicLandingPath(shopSlug: string, row?: LandingPageItem) {
  const segment = encodeURIComponent(shopSlug)
  if (!row) return `/s/${segment}/landing`
  return `/s/${segment}/landing/${encodeURIComponent(row.slug || String(row.id))}`
}

export default function LandingPagesPage() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const shopSlug = user?.shop?.slug?.trim() || null
  const canCreate = can(user, "pages", "create")
  const canUpdate = can(user, "pages", "update")
  const canDelete = can(user, "pages", "delete")

  const queryClient = useQueryClient()
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 300)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [notice, setNotice] = useState<{
    variant: "success" | "error"
    message: string
  } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<LandingPageItem | null>(
    null
  )

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: landingPageQueryKeys.list(),
    queryFn: ({ signal }) => landingPagesApi.list(signal),
  })

  const items = data?.items ?? []

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), 3500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false
      if (!q) return true
      const haystack = [
        item.title,
        item.slug ?? "",
        ...(item.products ?? []).map((product) => product.name),
        item.product?.name ?? "",
      ]
        .join(" ")
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [items, debouncedSearch, statusFilter])

  const metrics = useMemo(() => {
    const total = items.length
    const published = items.filter((item) => item.status === "published").length
    const drafts = items.filter((item) => item.status === "draft").length
    const totalOrders = items.reduce(
      (sum, item) => sum + (item.orderCount ?? 0),
      0
    )
    return { total, published, drafts, totalOrders }
  }, [items])

  const invalidate = async () => {
    await queryClient.invalidateQueries({
      queryKey: landingPageQueryKeys.lists(),
    })
  }

  const statusMutation = useMutation({
    mutationFn: (input: { id: number; status: LandingStatus }) =>
      landingPagesApi.updateStatus(input.id, input.status),
    onSuccess: async (updated) => {
      await invalidate()
      setNotice({
        variant: "success",
        message:
          updated.status === "published"
            ? `"${updated.title}" was published.`
            : `"${updated.title}" moved to draft.`,
      })
    },
    onError: (mutationError) => {
      setNotice({
        variant: "error",
        message: getErrorMessage(mutationError, "Failed to update status."),
      })
    },
  })

  const primaryMutation = useMutation({
    mutationFn: (id: number) => landingPagesApi.setPrimary(id),
    onSuccess: async (updated) => {
      await invalidate()
      setNotice({
        variant: "success",
        message: `"${updated.title}" is now the primary landing page.`,
      })
    },
    onError: (mutationError) => {
      setNotice({
        variant: "error",
        message: getErrorMessage(mutationError, "Failed to set primary page."),
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => landingPagesApi.remove(id),
    onSuccess: async () => {
      await invalidate()
      setNotice({
        variant: "success",
        message: `"${pendingDelete?.title ?? "Landing page"}" was deleted.`,
      })
      setPendingDelete(null)
    },
    onError: (mutationError) => {
      setNotice({
        variant: "error",
        message: getErrorMessage(
          mutationError,
          "Failed to delete landing page."
        ),
      })
    },
  })

  const copyLink = async (path: string, label: string) => {
    const absolute = `${window.location.origin}${path}`
    try {
      await navigator.clipboard.writeText(absolute)
      setNotice({ variant: "success", message: `${label} copied.` })
    } catch {
      setNotice({ variant: "error", message: "Could not copy link." })
    }
  }

  const columns: TableColumn<LandingPageItem>[] = [
    {
      name: "Landing Page",
      sortable: true,
      selector: (row) => row.title,
      grow: 1.4,
      cell: (row) => (
        <div className="min-w-0 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-(--text-muted) tabular-nums">
              #{row.id}
            </span>
            {row.isPrimary ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-(--border-light) bg-(--bg-surface-hover) px-2 py-0.5 text-[10px] font-semibold text-(--text-primary)">
                <Star className="size-2.5" />
                Primary
              </span>
            ) : null}
          </div>
          <p className="truncate text-sm font-semibold text-(--text-primary)">
            {row.title}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-xs text-(--text-muted)">
              {templateLabel(row.template)}
            </p>
            {row.slug ? (
              <span className="inline-flex max-w-48 truncate rounded border border-(--border-light) bg-(--bg-app) px-1.5 py-0.5 font-mono text-[11px] text-(--text-muted)">
                /{row.slug}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      name: "Product",
      grow: 1.4,
      cell: (row) => {
        const product = row.product
        if (!product) {
          return (
            <span className="inline-flex rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg)/60 px-2 py-1 text-xs font-medium text-(--status-pending-text)">
              No product selected
            </span>
          )
        }
        const thumb = productThumb(product.images)
        const blocked = !product.isActive || product.isBlocked
        return (
          <div className="flex min-w-0 items-center gap-2 py-2">
            <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-(--border-light) bg-(--bg-app)">
              {thumb ? (
                <img
                  src={thumb}
                  alt={product.name}
                  className="size-full object-cover"
                />
              ) : (
                <span className="text-[10px] text-(--text-muted)">No img</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm text-(--text-primary)">
                {product.name}
              </p>
              <div className="flex items-center gap-2">
                <span className="text-xs text-(--text-muted) tabular-nums">
                  {formatTaka(product.currentPrice)}
                </span>
                {blocked ? (
                  <span className="rounded-md bg-(--status-cancelled-bg) px-1.5 py-0.5 text-[10px] font-semibold text-(--status-cancelled-text)">
                    Blocked / Inactive
                  </span>
                ) : null}
                {(row.productIds?.length ?? 0) > 1 ? (
                  <span className="rounded-md border border-(--border-light) bg-(--bg-surface-hover) px-1.5 py-0.5 text-[10px] font-semibold text-(--text-primary)">
                    +{(row.productIds?.length ?? 0) - 1} more
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        )
      },
    },
    {
      name: "Status",
      width: "120px",
      cell: (row) => (
        <StatusBadge
          variant={row.status === "published" ? "success" : "warning"}
          label={statusLabel(row.status)}
        />
      ),
    },
    {
      name: "Orders",
      width: "90px",
      right: true,
      sortable: true,
      selector: (row) => row.orderCount ?? 0,
      cell: (row) => (
        <span className="text-sm font-medium text-(--text-primary) tabular-nums">
          {row.orderCount ?? 0}
        </span>
      ),
    },
    {
      name: "Public Links",
      minWidth: "220px",
      cell: (row) => {
        if (!shopSlug)
          return <span className="text-xs text-(--text-muted)">—</span>
        const specificPath = publicLandingPath(shopSlug, row)
        const primaryPath = publicLandingPath(shopSlug)
        const isLive = row.status === "published"
        return (
          <div className="flex flex-wrap items-center gap-1.5 py-2">
            {isLive ? (
              <a
                href={specificPath}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-(--border-light) px-2 py-1 text-xs text-(--text-primary) hover:bg-(--bg-surface-hover)"
              >
                Open
                <ExternalLink className="size-3" />
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => void copyLink(specificPath, "Landing link")}
              className="inline-flex items-center gap-1 rounded-md border border-(--border-light) px-2 py-1 text-xs text-(--text-primary) hover:bg-(--bg-surface-hover)"
            >
              <Link2 className="size-3" />
              Copy
            </button>
            {row.isPrimary && isLive ? (
              <button
                type="button"
                onClick={() =>
                  void copyLink(primaryPath, "Primary landing link")
                }
                className="inline-flex items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface-hover) px-2 py-1 text-xs text-(--text-primary)"
                title={primaryPath}
              >
                Primary URL
              </button>
            ) : null}
          </div>
        )
      },
    },
    {
      name: "Actions",
      width: "91px",
      right: true,
      cell: (row) => {
        const hasBoundProduct =
          (row.productIds?.length ?? 0) > 0 || Boolean(row.productId)
        const isPublished = row.status === "published"
        return (
          <PortalActionMenu
            label={`Actions for ${row.title}`}
            trigger={<MoreVertical className="size-4" />}
            triggerClassName="inline-flex size-8 items-center justify-center rounded-md text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
          >
            {(close) => (
              <div className="flex flex-col">
                <Link
                  to={`/shop/landing-pages/${row.id}/edit`}
                  onClick={close}
                  className="flex items-center gap-2 rounded px-2 py-1.5 text-xs text-(--text-primary) hover:bg-(--bg-surface-hover)"
                >
                  <FileEdit className="size-3.5" />
                  Edit
                </Link>
                {isPublished && shopSlug ? (
                  <a
                    href={publicLandingPath(shopSlug, row)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={close}
                    className="flex items-center gap-2 rounded px-2 py-1.5 text-xs text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  >
                    <ExternalLink className="size-3.5" />
                    Open Live
                  </a>
                ) : null}
                {canUpdate && isPublished && !row.isPrimary ? (
                  <button
                    type="button"
                    onClick={() => {
                      close()
                      primaryMutation.mutate(row.id)
                    }}
                    className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  >
                    <Star className="size-3.5" />
                    Set as Primary
                  </button>
                ) : null}
                {canUpdate ? (
                  <button
                    type="button"
                    disabled={!isPublished && !hasBoundProduct}
                    onClick={() => {
                      close()
                      statusMutation.mutate({
                        id: row.id,
                        status: isPublished ? "draft" : "published",
                      })
                    }}
                    className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isPublished ? "Move to Draft" : "Publish"}
                  </button>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      close()
                      setPendingDelete(row)
                    }}
                    className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </button>
                ) : null}
              </div>
            )}
          </PortalActionMenu>
        )
      },
    },
  ]

  return (
    <div className="min-w-0 space-y-3 p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">
              Landing Pages
            </h1>
            <span className="rounded-full border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted) tabular-nums">
              {metrics.total}
            </span>
          </div>
          <p className="mt-1 text-sm text-(--text-muted)">
            Build conversion-focused, product-bound landing pages for your shop.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() =>
              downloadCsv(
                "landing-pages.csv",
                [
                  "ID",
                  "Title",
                  "Slug",
                  "Product",
                  "Products",
                  "Template",
                  "Status",
                  "Primary",
                  "Orders",
                  "Created",
                ],
                filtered.map((item) => [
                  item.id,
                  item.title,
                  item.slug ?? "",
                  item.product?.name ?? "",
                  (item.products ?? [])
                    .map((product) => product.name)
                    .join(" | "),
                  item.template,
                  item.status,
                  item.isPrimary ? "Yes" : "No",
                  item.orderCount,
                  item.createdAt,
                ])
              )
            }
            className="inline-flex h-9 items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" /> Export
          </button>
          {canCreate ? (
            <Link
              to="/shop/landing-pages/new"
              className="inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground) hover:bg-(--primary-hover)"
            >
              <Plus className="size-4" />
              Create Landing Page
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total", value: metrics.total },
          { label: "Published", value: metrics.published },
          { label: "Drafts", value: metrics.drafts },
          { label: "Total Orders", value: metrics.totalOrders },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-3"
          >
            <p className="text-xs font-medium text-(--text-muted)">
              {card.label}
            </p>
            <p className="mt-1 text-xl font-semibold text-(--text-primary) tabular-nums">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {notice ? (
        <InlineNotice
          variant={notice.variant}
          message={notice.message}
          onDismiss={() => setNotice(null)}
          dismissLabel="Dismiss notice"
          className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
            notice.variant === "success"
              ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/40 text-(--status-delivered-text)"
              : "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 text-(--status-cancelled-text)"
          }`}
        />
      ) : null}

      <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex flex-wrap items-center gap-3 border-b border-(--border-light) px-4 py-3">
          <div className="relative min-w-55 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-(--text-muted)" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by title or product"
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-8 text-sm text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            className="h-9 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </div>

        {isLoading ? (
          <LoadingState className="px-4 py-10 text-sm text-(--text-muted)">
            Loading landing pages...
          </LoadingState>
        ) : isError ? (
          <ErrorState
            className="px-4 py-10"
            message={getErrorMessage(error, "Failed to load landing pages.")}
            messageClassName="text-sm text-(--status-cancelled-text)"
            buttonClassName="mt-3 inline-flex h-8 items-center rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary)"
            onRetry={() => void refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            className="px-4 py-10"
            title="No landing pages yet"
            description="Create a landing page to promote a specific product with a focused checkout flow."
            titleClassName="text-sm font-semibold text-(--text-primary)"
            descriptionClassName="mt-1 text-sm text-(--text-muted)"
            action={
              canCreate ? (
                <Link
                  to="/shop/landing-pages/new"
                  className="mt-4 inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-(--primary-foreground)"
                >
                  Create Landing Page
                </Link>
              ) : undefined
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            className="px-4 py-10"
            title="No matching landing pages"
            description="Try a different title, product name, or status filter."
            titleClassName="text-sm font-semibold text-(--text-primary)"
            descriptionClassName="mt-1 text-sm text-(--text-muted)"
          />
        ) : (
          <DataTable
            columns={columns}
            data={filtered}
            customStyles={adminDataTableStyles}
            pagination
            paginationPerPage={10}
            paginationRowsPerPageOptions={[10, 20, 50]}
            highlightOnHover
            persistTableHead
            responsive
          />
        )}
      </div>

      <ConfirmationDialog
        open={pendingDelete !== null}
        title="Delete landing page?"
        description={
          pendingDelete ? (
            <span>
              <span className="font-medium">{pendingDelete.title}</span> will be
              permanently deleted. Orders that already reference it will keep
              their history, but the page link will stop working.
            </span>
          ) : (
            ""
          )
        }
        confirmLabel="Delete"
        variant="danger"
        icon={Trash2}
        isPending={deleteMutation.isPending}
        onCancel={() => {
          if (!deleteMutation.isPending) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id)
        }}
      />
    </div>
  )
}
