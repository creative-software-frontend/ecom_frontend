import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  FolderTree,
  Package,
  Activity,
  AlertCircle,
  Lock,
} from "lucide-react"
import DataTable, { type TableColumn } from "react-data-table-component"
import { CatalogPageHeader } from "../../components/catalog/CatalogPageHeader"
import { CatalogFiltersBar } from "../../components/catalog/CatalogFiltersBar"
import { CatalogMetricsWrapper } from "../../components/catalog/CatalogMetricsWrapper"
import { MetricCard } from "../../components/products/MetricCard"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { StatusBadge } from "../../components/common/StatusBadge"
import { ErrorState } from "../../components/common/ErrorState"
import { LoadingState } from "../../components/common/LoadingState"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { ApiError } from "../../api/client"
import { categoriesApi, categoryQueryKeys } from "../../api/catalogApi"
import { getErrorMessage } from "../../lib/errors"
import type {
  Category,
  CategoryLevelFilter,
  CategoryCounts,
  CatalogStatusFilter,
} from "../../types/catalog"

const EMPTY_COUNTS: CategoryCounts = {
  total: 0,
  parents: 0,
  subcategories: 0,
  active: 0,
  inactive: 0,
  linkedProducts: 0,
  empty: 0,
}

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function downloadCategoriesCsv(items: Category[]) {
  const headers = [
    "Name",
    "Slug",
    "Level",
    "Parent",
    "Products",
    "Status",
    "Description",
  ]
  const rows = items.map((category) => [
    category.name,
    category.slug,
    category.parentId === null ? "Category" : "Subcategory",
    category.parentName ?? "",
    category.productCount,
    category.isActive ? "Active" : "Inactive",
    category.description ?? "",
  ])
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `categories-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function CategoriesPage() {
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 300)
  const [status, setStatus] = useState<CatalogStatusFilter>("all")
  const [level, setLevel] = useState<CategoryLevelFilter>("all")

  const params = useMemo(
    () => ({ q: debouncedSearch, status, level }),
    [debouncedSearch, status, level]
  )
  const categoriesQuery = useQuery({
    queryKey: categoryQueryKeys.list(params),
    queryFn: ({ signal }) => categoriesApi.list(params, signal),
  })

  const categories = categoriesQuery.data?.items ?? []
  const counts = categoriesQuery.data?.counts ?? EMPTY_COUNTS

  const columns: TableColumn<Category>[] = [
    {
      name: "CATEGORY NAME",
      minWidth: "280px",
      cell: (row) => (
        <div className={`py-2 ${row.parentId === null ? "" : "pl-5"}`}>
          <div className="flex flex-wrap items-center gap-2">
            {row.parentId !== null && (
              <FolderTree className="size-3.5 text-(--text-muted)" />
            )}
            <p className="text-sm font-semibold text-(--text-primary)">
              {row.name}
            </p>
            {row.parentId !== null && (
              <StatusBadge
                variant="info"
                label={`Subcategory of ${row.parentName ?? `#${row.parentId}`}`}
              />
            )}
          </div>
          <p className="font-mono text-xs text-(--text-muted)">{row.slug}</p>
        </div>
      ),
    },
    {
      name: "PRODUCTS",
      width: "120px",
      cell: (row) => (
        <span className="text-sm font-medium text-(--text-primary) tabular-nums">
          {row.productCount}
        </span>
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
  ]

  if (categoriesQuery.isLoading) {
    return (
      <LoadingState
        className="flex min-h-64 items-center justify-center text-sm text-(--text-muted)"
        ariaLabel="Loading categories"
      >
        Loading categories...
      </LoadingState>
    )
  }

  if (categoriesQuery.error) {
    const permissionError =
      categoriesQuery.error instanceof ApiError &&
      categoriesQuery.error.status === 403
    return (
      <ErrorState
        className="m-6 rounded-md border border-(--border-light) bg-(--bg-surface) p-6 text-center"
        messageClassName="mb-3 text-sm text-(--text-muted)"
        buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-sm font-medium text-white"
        message={
          permissionError
            ? "Only shop administrators can manage categories."
            : getErrorMessage(categoriesQuery.error, "Could not load categories.")
        }
        onRetry={() => void categoriesQuery.refetch()}
      />
    )
  }

  return (
    <div className="min-w-0 space-y-3 p-4 md:p-5">
      <CatalogPageHeader
        title="Categories"
        subtitle="View global categories and subcategories available for your products"
        badgeText={`${counts.total} Categories`}
        onExport={() => downloadCategoriesCsv(categories)}
        exportDisabled={categories.length === 0}
        onAdd={() => {}}
        addLabel=""
        canAdd={false}
      />

      <CatalogMetricsWrapper>
        <MetricCard
          label="Total Categories"
          value={String(counts.total)}
          detail={`${counts.parents} categories · ${counts.subcategories} subcategories`}
          icon={FolderTree}
          tone="teal"
        />
        <MetricCard
          label="Active Categories"
          value={String(counts.active)}
          detail="Visible on site"
          icon={Activity}
          tone="teal"
        />
        <MetricCard
          label="Categorized Products"
          value={String(counts.linkedProducts)}
          detail="Total assignments"
          icon={Package}
          tone="indigo"
        />
        <MetricCard
          label="Empty Categories"
          value={String(counts.empty)}
          detail="Needs attention"
          icon={AlertCircle}
          tone="coral"
        />
      </CatalogMetricsWrapper>

      <div className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-2.5 text-xs text-(--text-muted)">
        <Lock className="size-3.5 shrink-0" />
        <span>
          Categories are managed by the platform administrator. You can view and select them for your products.
        </span>
      </div>

      <section className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
        <CatalogFiltersBar
          searchValue={search}
          onSearchChange={setSearch}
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
              value: level,
              onChange: (value) => setLevel(value as CategoryLevelFilter),
              placeholder: "All Levels",
              options: [
                { label: "Categories only", value: "parent" },
                { label: "Subcategories only", value: "subcategory" },
              ],
            },
          ]}
        />
        <DataTable
          columns={columns}
          data={categories}
          customStyles={adminDataTableStyles}
          progressPending={categoriesQuery.isFetching}
          pagination
          noDataComponent={
            <p className="py-10 text-center text-sm text-(--text-muted)">
              No categories found.
            </p>
          }
        />
      </section>
    </div>
  )
}
