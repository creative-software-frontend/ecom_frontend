import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Activity,
  AlertCircle,
  LayoutList,
  MoreVertical,
  Package,
  Pencil,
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
import { CreateSectionModal } from "../../components/shop-admin/CreateSectionModal"
import { EditSectionDrawer } from "../../components/shop-admin/EditSectionDrawer"
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { ApiError } from "../../api/client"
import { sectionsApi, sectionQueryKeys } from "../../api/catalogApi"
import { getErrorMessage } from "../../lib/errors"
import type {
  CatalogCounts,
  CatalogStatusFilter,
  Section,
  SectionWriteInput,
} from "../../types/catalog"
import { useAuth } from "../../auth/AuthProvider"
import { can } from "../../lib/permissions"

type Notice = { tone: "success" | "error"; message: string } | null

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

function fieldErrors(error: unknown): Record<string, string> | null {
  return error instanceof ApiError && error.fieldErrors
    ? error.fieldErrors
    : null
}

export default function SectionsPage() {
  const queryClient = useQueryClient()
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canCreate = can(user, "products", "create")
  const canUpdate = can(user, "products", "update")
  const canDelete = can(user, "products", "delete")
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 300)
  const [status, setStatus] = useState<CatalogStatusFilter>("all")
  const [notice, setNotice] = useState<Notice>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [createFieldErrors, setCreateFieldErrors] = useState<
    Record<string, string> | null
  >(null)
  const [editingSection, setEditingSection] = useState<Section | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [editFieldErrors, setEditFieldErrors] = useState<
    Record<string, string> | null
  >(null)
  const [deletingSection, setDeletingSection] = useState<Section | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const params = useMemo(
    () => ({ q: debouncedSearch, status }),
    [debouncedSearch, status]
  )
  const sectionsQuery = useQuery({
    queryKey: sectionQueryKeys.list(params),
    queryFn: ({ signal }) => sectionsApi.list(params, signal),
  })

  const invalidateSections = () =>
    queryClient.invalidateQueries({ queryKey: sectionQueryKeys.all })

  const createMutation = useMutation({
    mutationFn: (input: SectionWriteInput) => sectionsApi.create(input),
    onSuccess: (section) => {
      void invalidateSections()
      setCreateOpen(false)
      setCreateError(null)
      setCreateFieldErrors(null)
      setNotice({ tone: "success", message: `"${section.name}" was added.` })
    },
    onError: (error) => {
      setCreateError(getErrorMessage(error, "Could not create the section."))
      setCreateFieldErrors(fieldErrors(error))
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({
      section,
      input,
    }: {
      section: Section
      input: SectionWriteInput
    }) => sectionsApi.update(section.id, input),
    onSuccess: (section) => {
      void invalidateSections()
      setEditingSection(null)
      setEditError(null)
      setEditFieldErrors(null)
      setNotice({ tone: "success", message: `"${section.name}" was updated.` })
    },
    onError: (error) => {
      setEditError(getErrorMessage(error, "Could not update the section."))
      setEditFieldErrors(fieldErrors(error))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (section: Section) => sectionsApi.remove(section.id),
    onSuccess: (_, section) => {
      void invalidateSections()
      setDeletingSection(null)
      setDeleteError(null)
      setNotice({ tone: "success", message: `"${section.name}" was deleted.` })
    },
    onError: (error) => {
      setDeleteError(getErrorMessage(error, "Could not delete the section."))
    },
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
    {
      name: "",
      width: "56px",
      right: true,
      cell: (row) =>
        !canUpdate && !canDelete ? null : (
          <PortalActionMenu
            label={`Actions for ${row.name}`}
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
                      setEditingSection(row)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <Pencil className="size-3.5" /> Edit Section
                  </button>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setDeleteError(null)
                      setDeletingSection(row)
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
        subtitle="Organize product sections like Flash Sale and New Arrivals"
        badgeText={`${counts.total} Sections`}
        onExport={() => downloadSectionsCsv(sections)}
        exportDisabled={sections.length === 0}
        onAdd={() => {
          setCreateError(null)
          setCreateFieldErrors(null)
          setCreateOpen(true)
        }}
        addLabel="Add Section"
        canAdd={canCreate}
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

      <EditSectionDrawer
        open={editingSection !== null}
        section={editingSection}
        isPending={updateMutation.isPending}
        error={editError}
        fieldErrors={editFieldErrors}
        onClearError={() => setEditError(null)}
        onClose={() => setEditingSection(null)}
        onSubmit={(input) => {
          if (editingSection) {
            updateMutation.mutate({ section: editingSection, input })
          }
        }}
      />

      <ConfirmationDialog
        open={deletingSection !== null}
        variant="danger"
        icon={Trash2}
        title="Delete Section?"
        description={
          <>
            Are you sure you want to delete{" "}
            <strong>{deletingSection?.name}</strong>? This action cannot be
            undone.
          </>
        }
        notice={
          deletingSection && deletingSection.productCount > 0 ? (
            <div className="flex items-start gap-2 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg)/50 p-2.5 text-xs text-(--status-pending-text)">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {deletingSection.productCount} product
                {deletingSection.productCount === 1 ? "" : "s"} use this
                section label. Products will keep their saved section label.
              </span>
            </div>
          ) : null
        }
        confirmLabel="Delete Section"
        isPending={deleteMutation.isPending}
        errorMessage={deleteError}
        onCancel={() => setDeletingSection(null)}
        onConfirm={() => {
          if (deletingSection) deleteMutation.mutate(deletingSection)
        }}
      />
      <CreateSectionModal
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
