import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "react-router"
import {
  Activity,
  AlertCircle,
  Boxes,
  Layers,
  MoreVertical,
  Package,
  Palette,
  Pencil,
  Ruler,
  Trash2,
} from "lucide-react"
import DataTable, { type TableColumn } from "react-data-table-component"
import { CatalogPageHeader } from "../../components/catalog/CatalogPageHeader"
import { CatalogFiltersBar } from "../../components/catalog/CatalogFiltersBar"
import { CatalogMetricsWrapper } from "../../components/catalog/CatalogMetricsWrapper"
import { MetricCard } from "../../components/products/MetricCard"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { PortalActionMenu } from "../../components/common/PortalActionMenu"
import { StatusBadge } from "../../components/common/StatusBadge"
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog"
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
import { FormSegmentedControl } from "../../components/settings/SettingsField"
import { CreateVariantOptionModal } from "../../components/shop-admin/CreateVariantOptionModal"
import { EditVariantOptionDrawer } from "../../components/shop-admin/EditVariantOptionDrawer"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { ApiError } from "../../api/client"
import { variantsApi, variantQueryKeys } from "../../api/catalogApi"
import { getErrorMessage } from "../../lib/errors"
import { formatTaka } from "../../lib/orderStatus"
import type {
  CatalogStatusFilter,
  ProductVariantCounts,
  ProductVariantRow,
  ProductVariantsListParams,
  VariantAttribute,
  VariantAttributeFilter,
  VariantOption,
  VariantOptionCounts,
  VariantOptionListParams,
  VariantOptionUpdateInput,
  VariantOptionWriteInput,
} from "../../types/catalog"
import { useAuth } from "../../auth/AuthProvider"
import { can } from "../../lib/permissions"

type Notice = { tone: "success" | "error"; message: string } | null
type VariantsTab = "options" | "products"

const LOW_STOCK_THRESHOLD = 5

const EMPTY_OPTION_COUNTS: VariantOptionCounts = {
  total: 0,
  sizes: 0,
  colors: 0,
  active: 0,
  inactive: 0,
}

const EMPTY_PRODUCT_COUNTS: ProductVariantCounts = {
  totalVariants: 0,
  variantProducts: 0,
  outOfStockVariants: 0,
  totalVariantStock: 0,
}

const TAB_OPTIONS = [
  {
    value: "options" as const,
    label: "Variant Options",
    icon: <Layers className="size-3.5" />,
  },
  {
    value: "products" as const,
    label: "Product Variants",
    icon: <Boxes className="size-3.5" />,
  },
]

function attributeLabel(attribute: VariantAttribute): string {
  return attribute === "size" ? "Size" : "Color"
}

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function downloadOptionsCsv(items: VariantOption[]) {
  downloadCsv(
    `variant-options-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Attribute", "Name", "Slug", "Status"],
    items.map((option) => [
      attributeLabel(option.attribute),
      option.name,
      option.slug,
      option.isActive ? "Active" : "Inactive",
    ])
  )
}

function downloadProductVariantsCsv(items: ProductVariantRow[]) {
  downloadCsv(
    `product-variants-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Product", "Slug", "Size", "Color", "SKU", "Price", "Stock", "Status"],
    items.map((row) => [
      row.productName,
      row.productSlug,
      row.size ?? "",
      row.color ?? "",
      row.sku ?? "",
      String(row.price > 0 ? row.price : row.parentPrice),
      String(row.stock),
      !row.productIsActive || row.productIsBlocked
        ? "Inactive"
        : "Active",
    ])
  )
}

function fieldErrors(error: unknown): Record<string, string> | null {
  return error instanceof ApiError && error.fieldErrors
    ? error.fieldErrors
    : null
}

export default function VariantsPage() {
  const queryClient = useQueryClient()
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canCreate = can(user, "products", "create")
  const canUpdate = can(user, "products", "update")
  const canDelete = can(user, "products", "delete")

  const [tab, setTab] = useState<VariantsTab>("options")
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 300)
  const [status, setStatus] = useState<CatalogStatusFilter>("all")
  const [attribute, setAttribute] = useState<VariantAttributeFilter>("all")
  const [notice, setNotice] = useState<Notice>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [createFieldErrors, setCreateFieldErrors] = useState<
    Record<string, string> | null
  >(null)
  const [editingOption, setEditingOption] = useState<VariantOption | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [editFieldErrors, setEditFieldErrors] = useState<
    Record<string, string> | null
  >(null)
  const [deletingOption, setDeletingOption] = useState<VariantOption | null>(
    null
  )
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const optionParams = useMemo<VariantOptionListParams>(
    () => ({ q: debouncedSearch, status, attribute }),
    [debouncedSearch, status, attribute]
  )
  const productParams = useMemo<ProductVariantsListParams>(
    () => ({ q: debouncedSearch }),
    [debouncedSearch]
  )

  const optionsQuery = useQuery({
    queryKey: variantQueryKeys.optionList(optionParams),
    queryFn: ({ signal }) => variantsApi.listOptions(optionParams, signal),
    enabled: tab === "options",
  })
  const productsQuery = useQuery({
    queryKey: variantQueryKeys.productList(productParams),
    queryFn: ({ signal }) => variantsApi.listProducts(productParams, signal),
    enabled: tab === "products",
  })

  const invalidateOptions = () =>
    queryClient.invalidateQueries({ queryKey: variantQueryKeys.options() })
  const invalidateProductVariants = () =>
    queryClient.invalidateQueries({ queryKey: variantQueryKeys.products() })

  const createMutation = useMutation({
    mutationFn: (input: VariantOptionWriteInput) =>
      variantsApi.createOption(input),
    onSuccess: (option) => {
      void invalidateOptions()
      void invalidateProductVariants()
      setCreateOpen(false)
      setCreateError(null)
      setCreateFieldErrors(null)
      setNotice({
        tone: "success",
        message: `"${attributeLabel(option.attribute)} · ${option.name}" was added.`,
      })
    },
    onError: (error) => {
      setCreateError(
        getErrorMessage(error, "Could not create the variant option.")
      )
      setCreateFieldErrors(fieldErrors(error))
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({
      option,
      input,
    }: {
      option: VariantOption
      input: VariantOptionUpdateInput
    }) => variantsApi.updateOption(option.id, input),
    onSuccess: (option) => {
      void invalidateOptions()
      void invalidateProductVariants()
      setEditingOption(null)
      setEditError(null)
      setEditFieldErrors(null)
      setNotice({
        tone: "success",
        message: `"${attributeLabel(option.attribute)} · ${option.name}" was updated.`,
      })
    },
    onError: (error) => {
      setEditError(
        getErrorMessage(error, "Could not update the variant option.")
      )
      setEditFieldErrors(fieldErrors(error))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (option: VariantOption) =>
      variantsApi.removeOption(option.id),
    onSuccess: (_, option) => {
      void invalidateOptions()
      void invalidateProductVariants()
      setDeletingOption(null)
      setDeleteError(null)
      setNotice({
        tone: "success",
        message: `"${attributeLabel(option.attribute)} · ${option.name}" was deleted.`,
      })
    },
    onError: (error) => {
      setDeleteError(
        getErrorMessage(error, "Could not delete the variant option.")
      )
    },
  })

  const options = optionsQuery.data?.items ?? []
  const optionCounts = optionsQuery.data?.counts ?? EMPTY_OPTION_COUNTS
  const variantRows = productsQuery.data?.items ?? []
  const productCounts = productsQuery.data?.counts ?? EMPTY_PRODUCT_COUNTS

  const activeQuery = tab === "options" ? optionsQuery : productsQuery
  const activeItemsCount =
    tab === "options" ? options.length : variantRows.length

  const handleExport = () => {
    if (tab === "options") downloadOptionsCsv(options)
    else downloadProductVariantsCsv(variantRows)
  }

  const optionColumns: TableColumn<VariantOption>[] = [
    {
      name: "OPTION NAME",
      minWidth: "240px",
      cell: (row) => (
        <div className="min-w-0 py-2">
          <p className="truncate text-sm font-semibold text-(--text-primary)">
            {row.name}
          </p>
          <p className="truncate font-mono text-xs text-(--text-muted)">
            {row.slug}
          </p>
        </div>
      ),
    },
    {
      name: "ATTRIBUTE",
      width: "140px",
      cell: (row) => (
        <StatusBadge
          variant={row.attribute === "size" ? "info" : "primary"}
          label={attributeLabel(row.attribute)}
        />
      ),
    },
    {
      name: "STATUS",
      width: "120px",
      cell: (row) => (
        <StatusBadge
          variant={row.isActive ? "active" : "inactive"}
          label={row.isActive ? "Active" : "Inactive"}
        />
      ),
    },
    {
      name: "",
      width: "56px",
      right: true,
      cell: (row) =>
        !canUpdate && !canDelete ? null : (
          <PortalActionMenu
            label={`Actions for ${attributeLabel(row.attribute)} ${row.name}`}
            trigger={<MoreVertical className="size-4" />}
            triggerClassName="rounded p-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
            menuClassName="w-40"
          >
            {(closeMenu) => (
              <>
                {canUpdate ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setEditError(null)
                      setEditFieldErrors(null)
                      setEditingOption(row)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <Pencil className="size-3.5" /> Edit Option
                  </button>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setDeleteError(null)
                      setDeletingOption(row)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </button>
                ) : null}
              </>
            )}
          </PortalActionMenu>
        ),
    },
  ]

  const variantColumns: TableColumn<ProductVariantRow>[] = [
    {
      name: "PRODUCT",
      minWidth: "240px",
      cell: (row) => (
        <div className="min-w-0 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-(--text-primary)">
              {row.productName}
            </p>
            {!row.productIsActive ? (
              <StatusBadge variant="inactive" label="Inactive" />
            ) : null}
            {row.productIsBlocked ? (
              <StatusBadge variant="danger" label="Blocked" />
            ) : null}
          </div>
          <p className="truncate font-mono text-xs text-(--text-muted)">
            {row.productSlug}
          </p>
        </div>
      ),
    },
    {
      name: "VARIANT",
      minWidth: "170px",
      cell: (row) => {
        const hasSize = Boolean(row.size)
        const hasColor = Boolean(row.color)
        if (!hasSize && !hasColor) {
          return <span className="text-xs text-(--text-muted)">—</span>
        }
        return (
          <div className="flex flex-wrap items-center gap-1 py-2">
            {hasSize ? (
              <span className="inline-flex items-center rounded-md bg-(--bg-app) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
                {row.size}
              </span>
            ) : null}
            {hasColor ? (
              <span className="inline-flex items-center rounded-md bg-(--bg-app) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
                {row.color}
              </span>
            ) : null}
          </div>
        )
      },
    },
    {
      name: "SKU",
      minWidth: "140px",
      cell: (row) =>
        row.sku ? (
          <span className="font-mono text-xs text-(--text-primary)">
            {row.sku}
          </span>
        ) : (
          <span className="text-xs text-(--text-muted)">—</span>
        ),
    },
    {
      name: "PRICE",
      width: "150px",
      cell: (row) => (
        <div className="py-2">
          <p className="text-sm font-medium text-(--text-primary) tabular-nums">
            {formatTaka(row.price > 0 ? row.price : row.parentPrice)}
          </p>
          {row.price <= 0 ? (
            <p className="text-xs text-(--text-muted)">Parent price</p>
          ) : null}
        </div>
      ),
    },
    {
      name: "STOCK",
      width: "120px",
      cell: (row) => (
        <div className="flex items-center gap-2 py-2">
          <span className="text-sm font-medium text-(--text-primary) tabular-nums">
            {row.stock}
          </span>
          {row.stock <= 0 ? (
            <StatusBadge variant="out-of-stock" label="Out" />
          ) : row.stock <= LOW_STOCK_THRESHOLD ? (
            <StatusBadge variant="low-stock" label="Low" />
          ) : null}
        </div>
      ),
    },
    {
      name: "",
      width: "130px",
      right: true,
      cell: (row) =>
        canUpdate ? (
          <Link
            to={`/shop/products/${row.productId}/edit`}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            <Pencil className="size-3.5" /> Edit Product
          </Link>
        ) : null,
    },
  ]

  const filters =
    tab === "options" ? (
      <CatalogFiltersBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search option name or slug..."
        selects={[
          {
            value: status,
            onChange: (value) => setStatus(value as CatalogStatusFilter),
            placeholder: "All Statuses",
            options: [
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
            ],
          },
          {
            value: attribute,
            onChange: (value) => setAttribute(value as VariantAttributeFilter),
            placeholder: "All Attributes",
            options: [
              { label: "Size", value: "size" },
              { label: "Color", value: "color" },
            ],
          },
        ]}
      />
    ) : (
      <CatalogFiltersBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search product name, SKU, size, or color..."
        selects={[]}
      />
    )

  const table =
    tab === "options" ? (
      <DataTable
        columns={optionColumns}
        data={options}
        customStyles={adminDataTableStyles}
        progressPending={optionsQuery.isFetching}
        pagination
        noDataComponent={
          <p className="py-10 text-center text-sm text-(--text-muted)">
            No variant options found.
          </p>
        }
      />
    ) : (
      <DataTable
        columns={variantColumns}
        data={variantRows}
        customStyles={adminDataTableStyles}
        progressPending={productsQuery.isFetching}
        pagination
        noDataComponent={
          <p className="py-10 text-center text-sm text-(--text-muted)">
            No product variants found.
          </p>
        }
      />
    )

  const activeError = activeQuery.error
  const permissionError =
    activeQuery.error instanceof ApiError && activeQuery.error.status === 403

  return (
    <div className="min-w-0 space-y-3 p-4 md:p-5">
      <CatalogPageHeader
        title="Variants"
        subtitle="Manage size & color options and review product SKU variants"
        badgeText={
          tab === "options"
            ? `${optionCounts.total} Options`
            : `${productCounts.totalVariants} SKUs`
        }
        onExport={handleExport}
        exportDisabled={activeItemsCount === 0}
        onAdd={() => {
          setCreateError(null)
          setCreateFieldErrors(null)
          setCreateOpen(true)
        }}
        addLabel="Add Option"
        canAdd={canCreate && tab === "options"}
      />

      <div className="max-w-md">
        <FormSegmentedControl
          options={TAB_OPTIONS}
          value={tab}
          onChange={setTab}
          aria-label="Variant view"
        />
      </div>

      {tab === "options" ? (
        <CatalogMetricsWrapper>
          <MetricCard
            label="Total Options"
            value={String(optionCounts.total)}
            detail="Sizes and colors"
            icon={Layers}
            tone="teal"
          />
          <MetricCard
            label="Size Options"
            value={String(optionCounts.sizes)}
            detail="Size attribute"
            icon={Ruler}
            tone="indigo"
          />
          <MetricCard
            label="Color Options"
            value={String(optionCounts.colors)}
            detail="Color attribute"
            icon={Palette}
            tone="indigo"
          />
          <MetricCard
            label="Active Options"
            value={String(optionCounts.active)}
            detail="Visible in forms"
            icon={Activity}
            tone="teal"
          />
        </CatalogMetricsWrapper>
      ) : (
        <CatalogMetricsWrapper>
          <MetricCard
            label="Total SKUs"
            value={String(productCounts.totalVariants)}
            detail="Across all products"
            icon={Boxes}
            tone="teal"
          />
          <MetricCard
            label="Variant Products"
            value={String(productCounts.variantProducts)}
            detail="Products with SKUs"
            icon={Package}
            tone="indigo"
          />
          <MetricCard
            label="Total Variant Stock"
            value={String(productCounts.totalVariantStock)}
            detail="Units across SKUs"
            icon={Activity}
            tone="teal"
          />
          <MetricCard
            label="Out of Stock"
            value={String(productCounts.outOfStockVariants)}
            detail="SKUs needing stock"
            icon={AlertCircle}
            tone="coral"
          />
        </CatalogMetricsWrapper>
      )}

      {notice && (
        <InlineNotice
          message={notice.message}
          variant={notice.tone}
          ariaLive={notice.tone === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => setNotice(null)}
          className={
            notice.tone === "error"
              ? "flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-2.5 text-sm text-(--status-cancelled-text)"
              : "flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-4 py-2.5 text-sm text-(--status-delivered-text)"
          }
        />
      )}

      <section className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
        {filters}
        {activeQuery.isLoading ? (
          <LoadingState
            className="flex items-center justify-center py-14 text-sm text-(--text-muted)"
            ariaLabel="Loading variants"
          >
            Loading variants...
          </LoadingState>
        ) : activeError ? (
          <ErrorState
            message={
              permissionError
                ? "Only shop administrators can manage variants."
                : getErrorMessage(activeError, "Could not load variants.")
            }
            onRetry={() => void activeQuery.refetch()}
            className="flex flex-col items-center gap-3 py-14 text-center"
            messageClassName="text-sm text-(--text-muted)"
            buttonClassName="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-white hover:bg-(--primary-hover)"
          />
        ) : (
          table
        )}
      </section>

      <EditVariantOptionDrawer
        open={editingOption !== null}
        option={editingOption}
        isPending={updateMutation.isPending}
        error={editError}
        fieldErrors={editFieldErrors}
        onClearError={() => setEditError(null)}
        onClose={() => setEditingOption(null)}
        onSubmit={(input) => {
          if (editingOption) {
            updateMutation.mutate({ option: editingOption, input })
          }
        }}
      />

      <ConfirmationDialog
        open={deletingOption !== null}
        variant="danger"
        icon={Trash2}
        title="Delete Variant Option?"
        description={
          <>
            Are you sure you want to delete{" "}
            <strong>
              {deletingOption ? attributeLabel(deletingOption.attribute) : ""} ·{" "}
              {deletingOption?.name}
            </strong>
            ? This action cannot be undone.
          </>
        }
        notice={
          <div className="flex items-start gap-2 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg)/50 p-2.5 text-xs text-(--status-pending-text)">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Existing products keep their saved variant values. Only the
              option list used by product forms changes.
            </span>
          </div>
        }
        confirmLabel="Delete Option"
        isPending={deleteMutation.isPending}
        errorMessage={deleteError}
        onCancel={() => setDeletingOption(null)}
        onConfirm={() => {
          if (deletingOption) deleteMutation.mutate(deletingOption)
        }}
      />

      <CreateVariantOptionModal
        open={createOpen}
        isPending={createMutation.isPending}
        error={createError}
        fieldErrors={createFieldErrors}
        onClearError={() => setCreateError(null)}
        onClose={() => setCreateOpen(false)}
        onSubmit={(input) => {
          createMutation.mutate(input)
        }}
      />
    </div>
  )
}
