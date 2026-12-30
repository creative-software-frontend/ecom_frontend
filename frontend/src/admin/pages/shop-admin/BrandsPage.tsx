import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  Layers,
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
import { brandsApi, brandQueryKeys } from "../../api/catalogApi"
import { getErrorMessage } from "../../lib/errors"
import type {
  Brand,
  CatalogCounts,
  CatalogStatusFilter,
} from "../../types/catalog"

const EMPTY_COUNTS: CatalogCounts = {
  total: 0,
  active: 0,
  inactive: 0,
  linkedProducts: 0,
  empty: 0,
}

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function downloadBrandsCsv(items: Brand[]) {
  const headers = ["Name", "Slug", "Products", "Status", "Description", "Logo URL"]
  const rows = items.map((brand) => [
    brand.name,
    brand.slug,
    brand.productCount,
    brand.isActive ? "Active" : "Inactive",
    brand.description ?? "",
    brand.logoUrl ?? "",
  ])
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `brands-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function BrandsPage() {
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 300)
  const [status, setStatus] = useState<CatalogStatusFilter>("all")

  const params = useMemo(
    () => ({ q: debouncedSearch, status }),
    [debouncedSearch, status]
  )
  const brandsQuery = useQuery({
    queryKey: brandQueryKeys.list(params),
    queryFn: ({ signal }) => brandsApi.list(params, signal),
  })

  const brands = brandsQuery.data?.items ?? []
  const counts = brandsQuery.data?.counts ?? EMPTY_COUNTS

  const columns: TableColumn<Brand>[] = [
    {
      name: "BRAND",
      minWidth: "250px",
      cell: (row) => (
        <div className="flex items-center gap-3 py-2">
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-(--border-light) bg-(--bg-app)">
            {row.logoUrl ? (
              <img
                src={row.logoUrl}
                alt={row.name}
                className="size-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold text-(--text-muted)">
                {row.name.substring(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-(--text-primary)">
              {row.name}
            </p>
            <p className="truncate font-mono text-xs text-(--text-muted)">
              {row.slug}
            </p>
          </div>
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

  if (brandsQuery.isLoading) {
    return (
      <LoadingState
        className="flex min-h-64 items-center justify-center text-sm text-(--text-muted)"
        ariaLabel="Loading brands"
      >
        Loading brands...
      </LoadingState>
    )
  }

  if (brandsQuery.error) {
    const permissionError =
      brandsQuery.error instanceof ApiError &&
      brandsQuery.error.status === 403
    return (
      <ErrorState
        className="m-6 rounded-md border border-(--border-light) bg-(--bg-surface) p-6 text-center"
        messageClassName="mb-3 text-sm text-(--text-muted)"
        buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-sm font-medium text-white"
        message={
          permissionError
            ? "Only shop administrators can manage brands."
            : getErrorMessage(brandsQuery.error, "Could not load brands.")
        }
        onRetry={() => void brandsQuery.refetch()}
      />
    )
  }

  return (
    <div className="min-w-0 space-y-3 p-4 md:p-5">
      <CatalogPageHeader
        title="Brands"
        subtitle="View global product brands available for your products"
        badgeText={`${counts.total} Brands`}
        onExport={() => downloadBrandsCsv(brands)}
        exportDisabled={brands.length === 0}
        onAdd={() => {}}
        addLabel=""
        canAdd={false}
      />

      <CatalogMetricsWrapper>
        <MetricCard
          label="Total Brands"
          value={String(counts.total)}
          detail="Across catalog"
          icon={Layers}
          tone="teal"
        />
        <MetricCard
          label="Active Brands"
          value={String(counts.active)}
          detail="Visible on site"
          icon={Activity}
          tone="teal"
        />
        <MetricCard
          label="Total Products"
          value={String(counts.linkedProducts)}
          detail="Linked to brands"
          icon={Package}
          tone="indigo"
        />
        <MetricCard
          label="Empty Brands"
          value={String(counts.empty)}
          detail="No products yet"
          icon={AlertCircle}
          tone="coral"
        />
      </CatalogMetricsWrapper>

      <div className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-2.5 text-xs text-(--text-muted)">
        <Lock className="size-3.5 shrink-0" />
        <span>
          Brands are managed by the platform administrator. You can view and select them for your products.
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
          ]}
        />
        <DataTable
          columns={columns}
          data={brands}
          customStyles={adminDataTableStyles}
          progressPending={brandsQuery.isFetching}
          pagination
          noDataComponent={
            <p className="py-10 text-center text-sm text-(--text-muted)">
              No brands found.
            </p>
          }
        />
      </section>
    </div>
  )
}
