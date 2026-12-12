import { useMemo, useState, type FormEvent } from "react"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import DataTable, { type TableColumn } from "react-data-table-component"
import {
  CheckCircle2,
  Inbox,
  Mail,
  MoreVertical,
  Phone,
  Search,
  Trash2,
  Users,
  Download,
} from "lucide-react"
import SiWhatsapp from "@icons-pack/react-simple-icons/icons/SiWhatsapp"
import {
  superAdminApi,
  type DemoRequestListResponse,
  type DemoRequestRecord,
  type DemoRequestStatus,
  type UpdateDemoRequestInput,
} from "../../api/superAdminApi"
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog"
import { DialogShell } from "../../components/common/DialogShell"
import { EmptyState } from "../../components/common/EmptyState"
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
import { PortalActionMenu } from "../../components/common/PortalActionMenu"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../../components/common/StatusBadge"
import { DashboardMetricCard } from "../../components/dashboard/DashboardMetricCard"
import { SIDEBAR_STATS_QUERY_KEY } from "../../hooks/useSidebarStats"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { getErrorMessage } from "../../lib/errors"
import { formatOrderDate } from "../../lib/orderStatus"
import { downloadCsv } from "../../lib/csvExport"

type Notice = { tone: "success" | "error"; message: string }

const DEMO_REQUESTS_QUERY_KEY = ["admin", "demo-requests"] as const

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "")
}

function formatPhone(row: DemoRequestRecord): string {
  return row.countryCode ? `${row.countryCode} ${row.phone}` : row.phone
}

function formatWhatsApp(row: DemoRequestRecord): string {
  if (!row.whatsapp) return ""
  return row.countryCode ? `${row.countryCode} ${row.whatsapp}` : row.whatsapp
}

/**
 * Re-attach the dialling code to a stored national number exactly once. Legacy
 * rows that already include the code are left untouched.
 */
function joinDialCode(countryCode: string | null, national: string): string {
  const dial = digitsOnly(countryCode ?? "")
  const digits = digitsOnly(national).replace(/^0+/, "")
  if (!dial) return digits
  if (digits.startsWith(dial)) return digits
  return `${dial}${digits}`
}

function buildTelHref(row: DemoRequestRecord): string {
  const full = joinDialCode(row.countryCode, row.phone)
  return full ? `tel:+${full}` : "tel:"
}

function buildWhatsAppHref(row: DemoRequestRecord): string | null {
  if (!row.whatsapp) return null

  const full = joinDialCode(row.countryCode, row.whatsapp)
  if (full.length < 6) return null

  return `https://wa.me/${full}`
}

const STATUSES: readonly DemoRequestStatus[] = [
  "new",
  "contacted",
  "scheduled",
  "closed",
  "spam",
]

const STATUS_CONFIG: Record<
  DemoRequestStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  new: { label: "New", variant: "warning" },
  contacted: { label: "Contacted", variant: "info" },
  scheduled: { label: "Scheduled", variant: "primary" },
  closed: { label: "Closed", variant: "success" },
  spam: { label: "Spam", variant: "danger" },
}

const EMPTY_SUMMARY: DemoRequestListResponse["summary"] = {
  newCount: 0,
  contactedCount: 0,
  scheduledCount: 0,
  closedCount: 0,
  spamCount: 0,
  total: 0,
}

const noticeClassName = (tone: Notice["tone"]) =>
  tone === "error"
    ? "flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-2.5 text-sm text-(--status-cancelled-text)"
    : "flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-4 py-2.5 text-sm text-(--status-delivered-text)"

export default function DemoRequestsPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<DemoRequestStatus | "all">(
    "all"
  )
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const debouncedSearch = useDebouncedValue(search, 300)

  const [notice, setNotice] = useState<Notice | null>(null)
  const [manageTarget, setManageTarget] = useState<DemoRequestRecord | null>(
    null
  )
  const [manageStatus, setManageStatus] = useState<DemoRequestStatus>("new")
  const [manageNote, setManageNote] = useState("")
  const [manageError, setManageError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DemoRequestRecord | null>(
    null
  )
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const listParams = useMemo(
    () => ({
      status: statusFilter,
      q: debouncedSearch.trim() || undefined,
      page,
      limit: pageSize,
    }),
    [statusFilter, debouncedSearch, page, pageSize]
  )

  const query = useQuery({
    queryKey: [...DEMO_REQUESTS_QUERY_KEY, listParams],
    queryFn: ({ signal }) =>
      superAdminApi.demoRequests.list(listParams, signal),
    placeholderData: keepPreviousData,
    staleTime: 10 * 1000,
  })

  const invalidateDemoData = () => {
    void queryClient.invalidateQueries({ queryKey: DEMO_REQUESTS_QUERY_KEY })
    void queryClient.invalidateQueries({ queryKey: SIDEBAR_STATS_QUERY_KEY })
  }

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: number
      input: UpdateDemoRequestInput
    }) => superAdminApi.demoRequests.update(id, input),
    onSuccess: invalidateDemoData,
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => superAdminApi.demoRequests.remove(id),
    onSuccess: invalidateDemoData,
  })

  function openManage(row: DemoRequestRecord) {
    setManageTarget(row)
    setManageStatus(row.status)
    setManageNote(row.adminNote ?? "")
    setManageError(null)
  }

  async function handleManageSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!manageTarget) return

    setManageError(null)
    try {
      await updateMutation.mutateAsync({
        id: manageTarget.id,
        input: { status: manageStatus, adminNote: manageNote.trim() || null },
      })
      setManageTarget(null)
      setNotice({
        tone: "success",
        message: `Demo request #${manageTarget.id} updated.`,
      })
    } catch (error) {
      setManageError(
        getErrorMessage(error, "Could not update the demo request.")
      )
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return

    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      setDeleteTarget(null)
      setNotice({
        tone: "success",
        message: `Demo request #${deleteTarget.id} deleted.`,
      })
    } catch (error) {
      setDeleteError(
        getErrorMessage(error, "Could not delete the demo request.")
      )
    }
  }

  const items = query.data?.items ?? []
  const summary = query.data?.summary ?? EMPTY_SUMMARY
  const manageWhatsappHref = manageTarget
    ? buildWhatsAppHref(manageTarget)
    : null

  const columns: TableColumn<DemoRequestRecord>[] = [
    {
      name: "LEAD",
      minWidth: "220px",
      grow: 1.4,
      cell: (row) => (
        <div className="min-w-0 py-2">
          <p className="truncate text-sm font-semibold text-(--text-primary)">
            {row.fullName}
          </p>
          <p className="mt-0.5 truncate text-xs text-(--text-muted)">
            {row.email}
          </p>
        </div>
      ),
    },
    {
      name: "CONTACT",
      minWidth: "200px",
      grow: 1,
      cell: (row) => {
        const whatsappHref = buildWhatsAppHref(row)
        return (
          <div className="min-w-0 space-y-1 py-1.5">
            <a
              href={buildTelHref(row)}
              className="inline-flex max-w-full items-center gap-1.5 text-sm text-(--text-primary) tabular-nums hover:text-(--primary) hover:underline"
            >
              <Phone className="size-3.5 shrink-0 text-(--text-muted)" />
              <span className="truncate">{formatPhone(row)}</span>
            </a>
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex max-w-full items-center gap-1.5 text-sm text-(--status-delivered-text) tabular-nums hover:underline"
              >
                <SiWhatsapp className="size-3.5 shrink-0" />
                <span className="truncate">{formatWhatsApp(row)}</span>
              </a>
            ) : null}
            <div>
              <span className="inline-flex items-center rounded-full border border-(--border-light) bg-(--bg-app) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
                {row.countryName || row.countryCode || "—"}
              </span>
            </div>
          </div>
        )
      },
    },
    {
      name: "INTEREST",
      minWidth: "170px",
      grow: 1,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-(--text-primary)">
            {row.service ?? "—"}
          </p>
          <p className="mt-0.5 truncate text-xs text-(--text-muted)">
            {[row.company, row.companySize]
              .filter((part): part is string => Boolean(part))
              .join(" · ") || "—"}
          </p>
        </div>
      ),
    },
    {
      name: "STATUS",
      width: "120px",
      cell: (row) => (
        <StatusBadge
          variant={STATUS_CONFIG[row.status].variant}
          label={STATUS_CONFIG[row.status].label}
        />
      ),
    },
    {
      name: "RECEIVED",
      width: "170px",
      cell: (row) => (
        <span className="text-xs text-(--text-muted) tabular-nums">
          {formatOrderDate(row.createdAt)}
        </span>
      ),
    },
    {
      name: "ACTIONS",
      width: "92px",
      right: true,
      cell: (row) => (
        <PortalActionMenu
          label={`Actions for demo request ${row.id}`}
          trigger={<MoreVertical className="size-4" />}
          triggerClassName="rounded p-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
          menuClassName="w-44"
        >
          {(closeMenu) => (
            <>
              <button
                type="button"
                onClick={() => {
                  closeMenu()
                  openManage(row)
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) hover:bg-(--bg-surface-hover)"
              >
                <Inbox className="size-3.5" /> View / Manage
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenu()
                  setDeleteTarget(row)
                  setDeleteError(null)
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/50"
              >
                <Trash2 className="size-3.5" /> Delete
              </button>
            </>
          )}
        </PortalActionMenu>
      ),
    },
  ]

  return (
    <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-(--text-primary)">
            Demo Requests
          </h1>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Review homepage demo leads, assign a status and keep notes for the
            sales team.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() =>
              downloadCsv(
                "demo-requests.csv",
                ["ID", "Name", "Email", "Phone", "Country", "Status", "Created"],
                items.map((item) => [
                  item.id,
                  item.fullName,
                  item.email,
                  formatPhone(item),
                  item.countryName || item.countryCode || "",
                  item.status,
                  item.createdAt,
                ]),
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="size-4" /> Export CSV
          </button>
          <div className="inline-flex items-center gap-2 rounded-full border border-(--primary)/20 bg-(--primary-soft) px-3 py-1.5">
            <Inbox className="size-3.5 text-(--primary)" />
            <span className="text-xs font-medium text-(--primary)">New</span>
            <span className="text-sm font-bold text-(--primary) tabular-nums">
              {summary.newCount}
            </span>
          </div>
        </div>
      </header>

      <section
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Demo request summary"
      >
        <DashboardMetricCard
          label="New"
          value={summary.newCount}
          subText="Awaiting first response"
          variant="warning"
          icon={<Inbox className="size-4" />}
        />
        <DashboardMetricCard
          label="Contacted"
          value={summary.contactedCount}
          subText="Reply sent"
          icon={<Mail className="size-4" />}
        />
        <DashboardMetricCard
          label="Scheduled"
          value={summary.scheduledCount}
          subText="Demo call booked"
          variant="success"
          icon={<CheckCircle2 className="size-4" />}
        />
        <DashboardMetricCard
          label="Total"
          value={summary.total}
          subText="All submitted leads"
          icon={<Users className="size-4" />}
        />
      </section>

      {notice && (
        <InlineNotice
          message={notice.message}
          variant={notice.tone}
          ariaLive={notice.tone === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => setNotice(null)}
          className={noticeClassName(notice.tone)}
          dismissClassName="text-xs font-medium hover:underline"
        />
      )}

      <section className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)">
        <div className="flex flex-col gap-2 border-b border-(--border-light) p-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-80">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-(--text-muted)" />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search name, email, phone or country..."
              aria-label="Search demo requests"
              className="h-8 w-full rounded-md border border-(--border-light) bg-(--bg-app) pr-3 pl-8 text-xs text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as DemoRequestStatus | "all")
              setPage(1)
            }}
            aria-label="Filter by status"
            className="h-8 rounded-md border border-(--border-light) bg-(--bg-app) px-2 text-xs text-(--text-primary) outline-none focus:border-(--primary)"
          >
            <option value="all">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_CONFIG[status].label}
              </option>
            ))}
          </select>
          <span className="text-xs text-(--text-muted) tabular-nums sm:ml-auto">
            {query.data?.total ?? 0} request
            {(query.data?.total ?? 0) === 1 ? "" : "s"}
          </span>
        </div>

        {query.isLoading ? (
          <LoadingState
            className="flex min-h-64 items-center justify-center text-sm text-(--text-muted)"
            ariaLabel="Loading demo requests"
          >
            Loading demo requests…
          </LoadingState>
        ) : query.isError && !query.data ? (
          <ErrorState
            className="space-y-3 px-6 py-16 text-center"
            messageClassName="text-sm text-(--text-muted)"
            buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-sm font-medium text-white hover:bg-(--primary-hover)"
            message={getErrorMessage(
              query.error,
              "Could not load demo requests."
            )}
            onRetry={() => void query.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="No demo requests found"
            description="Try a different status filter or search query."
            className="flex flex-col items-center justify-center gap-2 py-16 text-center"
            titleClassName="text-sm font-medium text-(--text-primary)"
            descriptionClassName="text-xs text-(--text-muted)"
          />
        ) : (
          <DataTable
            key={`${statusFilter}-${debouncedSearch}`}
            columns={columns}
            data={items}
            customStyles={adminDataTableStyles}
            progressPending={query.isFetching}
            highlightOnHover
            pointerOnHover
            onRowClicked={(row) => openManage(row)}
            pagination
            paginationServer
            paginationTotalRows={query.data?.total ?? 0}
            paginationPerPage={pageSize}
            paginationRowsPerPageOptions={[10, 20, 50]}
            onChangePage={(nextPage) => setPage(nextPage)}
            onChangeRowsPerPage={(nextPerPage, nextPage) => {
              setPageSize(nextPerPage)
              setPage(nextPage)
            }}
            noDataComponent={
              <p className="py-10 text-center text-sm text-(--text-muted)">
                No demo requests found.
              </p>
            }
          />
        )}
      </section>

      {manageTarget && (
        <DialogShell
          title="Manage demo request"
          titleId="demo-request-dialog-title"
          subtitle={
            <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">
              #{manageTarget.id} · {formatOrderDate(manageTarget.createdAt)}
            </p>
          }
          icon={<Inbox className="size-4" />}
          onClose={() => setManageTarget(null)}
          closeDisabled={updateMutation.isPending}
          panelClassName="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) shadow-xl"
        >
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => void handleManageSubmit(event)}
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <dl className="grid gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Full name
                  </dt>
                  <dd className="mt-0.5 text-sm text-(--text-primary)">
                    {manageTarget.fullName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Company
                  </dt>
                  <dd className="mt-0.5 text-sm text-(--text-primary)">
                    {manageTarget.company}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Email
                  </dt>
                  <dd className="mt-0.5 text-sm text-(--text-primary)">
                    <a
                      href={`mailto:${manageTarget.email}`}
                      className="inline-flex items-center gap-1.5 break-all text-(--primary) hover:underline"
                    >
                      <Mail className="size-3.5 shrink-0" />
                      {manageTarget.email}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Country
                  </dt>
                  <dd className="mt-0.5">
                    <span className="inline-flex items-center rounded-full border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-primary)">
                      {manageTarget.countryName ||
                        manageTarget.countryCode ||
                        "—"}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Dial code
                  </dt>
                  <dd className="mt-0.5 text-sm text-(--text-primary) tabular-nums">
                    {manageTarget.countryCode || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Regular mobile
                  </dt>
                  <dd className="mt-0.5 text-sm text-(--text-primary) tabular-nums">
                    <a
                      href={buildTelHref(manageTarget)}
                      className="inline-flex items-center gap-1.5 text-(--primary) hover:underline"
                    >
                      <Phone className="size-3.5 shrink-0" />
                      {formatPhone(manageTarget)}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    WhatsApp
                  </dt>
                  <dd className="mt-0.5 text-sm text-(--text-primary) tabular-nums">
                    {(() => {
                      if (!manageWhatsappHref) return "—"
                      return (
                        <a
                          href={manageWhatsappHref}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1.5 text-(--status-delivered-text) hover:underline"
                        >
                          <SiWhatsapp className="size-3.5 shrink-0" />
                          {formatWhatsApp(manageTarget)}
                        </a>
                      )
                    })()}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Company size
                  </dt>
                  <dd className="mt-0.5 text-sm text-(--text-primary)">
                    {manageTarget.companySize ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Interested in
                  </dt>
                  <dd className="mt-0.5 text-sm text-(--text-primary)">
                    {manageTarget.service ?? "—"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold text-(--text-muted)">
                    Project details
                  </dt>
                  <dd className="mt-0.5 text-sm leading-relaxed whitespace-pre-wrap text-(--text-primary)">
                    {manageTarget.message ?? "—"}
                  </dd>
                </div>
              </dl>

              <div>
                <label
                  htmlFor="demo-request-status"
                  className="mb-1 block text-xs font-semibold text-(--text-primary)"
                >
                  Status
                </label>
                <select
                  id="demo-request-status"
                  value={manageStatus}
                  onChange={(event) =>
                    setManageStatus(event.target.value as DemoRequestStatus)
                  }
                  disabled={updateMutation.isPending}
                  className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:opacity-60"
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_CONFIG[status].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="demo-request-note"
                  className="mb-1 block text-xs font-semibold text-(--text-primary)"
                >
                  Admin note (optional)
                </label>
                <textarea
                  id="demo-request-note"
                  rows={3}
                  maxLength={500}
                  value={manageNote}
                  onChange={(event) => setManageNote(event.target.value)}
                  disabled={updateMutation.isPending}
                  className="w-full resize-none rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2 text-sm text-(--text-primary) outline-none focus:border-(--primary) focus:ring-2 focus:ring-(--primary)/20 disabled:opacity-60"
                />
              </div>

              <p className="text-xs text-(--text-muted)">
                {manageTarget.reviewedBy
                  ? `Reviewed by ${manageTarget.reviewedBy.name} on ${formatOrderDate(manageTarget.reviewedAt ?? manageTarget.createdAt)}`
                  : "Not reviewed yet."}
              </p>

              {manageError && (
                <InlineNotice
                  message={manageError}
                  variant="error"
                  onDismiss={() => setManageError(null)}
                  dismissLabel="Dismiss update error"
                  ariaLive="assertive"
                  className="flex items-start justify-between gap-2 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
                  dismissClassName="shrink-0 text-xs font-medium hover:underline"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-(--border-light) bg-(--bg-app) px-5 py-3">
              <button
                type="button"
                onClick={() => setManageTarget(null)}
                disabled={updateMutation.isPending}
                className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="inline-flex h-8 items-center rounded-md bg-(--primary) px-3 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                {updateMutation.isPending ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </DialogShell>
      )}

      <ConfirmationDialog
        open={deleteTarget !== null}
        title="Delete demo request?"
        description={
          <>
            Delete lead{" "}
            <strong className="tabular-nums">#{deleteTarget?.id ?? ""}</strong>{" "}
            from <strong>{deleteTarget?.company ?? "this company"}</strong>?
            This action cannot be undone.
          </>
        }
        variant="danger"
        icon={Trash2}
        confirmLabel="Delete request"
        isPending={deleteMutation.isPending}
        errorMessage={deleteError}
        onCancel={() => {
          setDeleteTarget(null)
          setDeleteError(null)
        }}
        onConfirm={() => void handleDeleteConfirm()}
      />
    </div>
  )
}
