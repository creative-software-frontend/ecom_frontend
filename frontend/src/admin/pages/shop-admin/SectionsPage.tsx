import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  Activity,
  AlertCircle,
  LayoutList,
  Lock,
  Package,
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
import { sectionsApi, sectionQueryKeys } from "../../api/catalogApi"
import { getErrorMessage } from "../../lib/errors"
import type {
  CatalogCounts,
  CatalogStatusFilter,
  Section,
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

function downloadSectionsCsv(items: Section[]) {
  const headers = ["Name", "Slug", "Description", "Products", "Status"]
  const rows = items.map((section) => [
    section.name,
    section.slug,
    section.description ?? "",
    section.productCount,
    section.isActive ? "Active" : "Inactive",
  ])
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `sections-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function SectionsPage() {
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 300)
  const [status, setStatus] = useState<CatalogStatusFilter>("all")

  const params = useMemo(
    () => ({ q: debouncedSearch, status }),
    [debouncedSearch, status]
  )
  const sectionsQuery = useQuery({
    queryKey: sectionQueryKeys.list(params),
    queryFn: ({ signal }) => sectionsApi.list(params, signal),
  })

  const sections = sectionsQuery.data?.items ?? []
  const counts = sectionsQuery.data?.counts ?? EMPTY_COUNTS

  const columns: TableColumn<Section>[] = [
    {
      name: "SECTION NAME",
      minWidth: "220px",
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
      name: "DESCRIPTION",
      minWidth: "220px",
      cell: (row) =>
        row.description ? (
          <p className="line-clamp-2 py-2 text-xs text-(--text-muted)">
            {row.description}
          </p>
        ) : (
          <span className="text-xs text-(--text-muted)">—</span>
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

  if (sectionsQuery.isLoading) {
    return (
      <LoadingState
        className="flex min-h-64 items-center justify-center text-sm text-(--text-muted)"
        ariaLabel="Loading sections"
      >
        Loading sections...
      </LoadingState>
    )
  }

  if (sectionsQuery.error) {
    const permissionError =
      sectionsQuery.error instanceof ApiError &&
      sectionsQuery.error.status === 403
    return (
      <ErrorState
        className="m-6 rounded-md border border-(--border-light) bg-(--bg-surface) p-6 text-center"
        messageClassName="mb-3 text-sm text-(--text-muted)"
        buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-sm font-medium text-white"
        message={
          permissionError
            ? "Only shop administrators can manage sections."
            : getErrorMessage(sectionsQuery.error, "Could not load sections.")
        }
        onRetry={() => void sectionsQuery.refetch()}
      />
    )
  }

  return (
    <div className="min-w-0 space-y-3 p-4 md:p-5">
      <CatalogPageHeader
        title="Sections"
        subtitle="View global product sections available for your products"
        badgeText={`${counts.total} Sections`}
        onExport={() => downloadSectionsCsv(sections)}
        exportDisabled={sections.length === 0}
        onAdd={() => {}}
        addLabel=""
        canAdd={false}
      />

      <CatalogMetricsWrapper>
        <MetricCard
          label="Total Sections"
          value={String(counts.total)}
          detail="Across catalog"
          icon={LayoutList}
          tone="teal"
        />
        <MetricCard
          label="Active Sections"
          value={String(counts.active)}
          detail="Visible on site"
          icon={Activity}
          tone="teal"
        />
        <MetricCard
          label="Total Products"
          value={String(counts.linkedProducts)}
          detail="Linked to sections"
          icon={Package}
          tone="indigo"
        />
        <MetricCard
          label="Empty Sections"
          value={String(counts.empty)}
          detail="No products yet"
          icon={AlertCircle}
          tone="coral"
        />
      </CatalogMetricsWrapper>

      <div className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-2.5 text-xs text-(--text-muted)">
        <Lock className="size-3.5 shrink-0" />
        <span>
          Sections are managed by the platform administrator. You can view and select them for your products.
        </span>
      </div>

      <section className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
        <CatalogFiltersBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search section name or slug..."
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
          data={sections}
          customStyles={adminDataTableStyles}
          progressPending={sectionsQuery.isFetching}
          pagination
          noDataComponent={
            <p className="py-10 text-center text-sm text-(--text-muted)">
              No sections found.
            </p>
          }
        />
      </section>
    </div>
  )
}
