import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Banknote, Download, Eye, Repeat, Search, Users } from "lucide-react"
import DataTable, { type TableColumn } from "react-data-table-component"
import { DashboardMetricCard } from "../../components/dashboard/DashboardMetricCard"
import { CustomerDetailDrawer } from "../../components/shop-admin/CustomerDetailDrawer"
import { EmptyState } from "../../components/common/EmptyState"
import { ErrorState } from "../../components/common/ErrorState"
import { LoadingState } from "../../components/common/LoadingState"
import {
  shopCustomerQueryKeys,
  shopCustomersApi,
  type ShopCustomer,
} from "../../api/shopCustomersApi"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import { formatTaka } from "../../lib/orderStatus"
import { relativeTime } from "../../lib/formatTime"
import { getErrorMessage } from "../../lib/errors"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"

const DEFAULT_PAGE_SIZE = 20

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function downloadCustomersCsv(customers: ShopCustomer[]) {
  const headers = [
    "Name",
    "Phone",
    "Address",
    "Area",
    "Total Orders",
    "Valid Orders",
    "Cancelled",
    "Returned",
    "Total Spent (BDT)",
    "Last Order",
  ]
  const rows = customers.map((customer) => [
    customer.name,
    customer.phone,
    customer.address,
    customer.deliveryArea,
    customer.totalOrders,
    customer.validOrders,
    customer.cancelledOrders,
    customer.returnedOrders,
    customer.totalSpent,
    customer.lastOrderAt,
  ])
  const csv = [headers, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `shop-customers-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export default function CustomersPage() {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null)
  const debouncedSearch = useDebouncedValue(search, 300)

  const customersQuery = useQuery({
    queryKey: shopCustomerQueryKeys.list({
      q: debouncedSearch.trim() || undefined,
      page,
      limit: pageSize,
    }),
    queryFn: ({ signal }) =>
      shopCustomersApi.list(
        {
          q: debouncedSearch.trim() || undefined,
          page,
          limit: pageSize,
        },
        signal
      ),
  })

  const items = customersQuery.data?.items ?? []
  const total = customersQuery.data?.total ?? 0
  const summary = customersQuery.data?.summary ?? {
    totalCustomers: 0,
    repeatCustomers: 0,
    totalValidRevenue: 0,
  }

  const columns = useMemo<TableColumn<ShopCustomer>[]>(
    () => [
      {
        name: "Customer",
        selector: (customer) => customer.name,
        minWidth: "220px",
        cell: (customer) => (
          <div className="min-w-0 py-1">
            <p className="truncate text-xs font-semibold text-(--text-primary)">
              {customer.name || "Unknown customer"}
            </p>
            <p className="truncate text-xs text-(--text-muted) tabular-nums">
              {customer.phone}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-(--text-muted)">
              {customer.address || "No address"}
            </p>
          </div>
        ),
      },
      {
        name: "Area",
        selector: (customer) => customer.deliveryArea,
        minWidth: "120px",
        cell: (customer) => (
          <span className="inline-flex max-w-40 rounded-full bg-(--bg-surface-hover) px-2 py-1 text-xs text-(--text-primary)">
            {customer.deliveryArea}
          </span>
        ),
      },
      {
        name: "Orders",
        selector: (customer) => customer.totalOrders,
        minWidth: "130px",
        cell: (customer) => {
          const invalid = customer.cancelledOrders + customer.returnedOrders
          return (
            <div>
              <p className="text-xs font-semibold text-(--text-primary) tabular-nums">
                {customer.totalOrders} total
              </p>
              <p className="text-[11px] text-(--text-muted) tabular-nums">
                {customer.validOrders} valid · {invalid} cancelled/returned
              </p>
            </div>
          )
        },
      },
      {
        name: "Total Spent",
        selector: (customer) => customer.totalSpent,
        minWidth: "120px",
        right: true,
        cell: (customer) => (
          <span className="text-xs font-semibold text-(--text-primary) tabular-nums">
            {formatTaka(customer.totalSpent)}
          </span>
        ),
      },
      {
        name: "Last Order",
        selector: (customer) => customer.lastOrderAt,
        minWidth: "110px",
        cell: (customer) => (
          <span className="text-xs text-(--text-muted)">
            {relativeTime(customer.lastOrderAt)}
          </span>
        ),
      },
      {
        name: "Action",
        minWidth: "120px",
        right: true,
        cell: (customer) => (
          <button
            type="button"
            onClick={() => setSelectedPhone(customer.phone)}
            className="inline-flex items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 py-1 text-xs font-medium whitespace-nowrap text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
          >
            <Eye className="size-3.5" /> View Orders
          </button>
        ),
      },
    ],
    []
  )

  const errorMessage = customersQuery.error
    ? getErrorMessage(customersQuery.error, "Could not load customers.")
    : null

  return (
    <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-(--text-primary)">Customers</h1>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Customers aggregated from this shop&apos;s orders
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCustomersCsv(items)}
          disabled={items.length === 0}
          className="inline-flex h-9 items-center gap-1.5 self-start rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="size-4" /> Export CSV
        </button>
      </header>

      <section
        className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="Customer summary"
      >
        <DashboardMetricCard
          label="Total Customers"
          value={summary.totalCustomers}
          subText="Unique phone numbers"
          icon={<Users className="size-4" />}
        />
        <DashboardMetricCard
          label="Repeat Customers"
          value={summary.repeatCustomers}
          subText="More than one order"
          icon={<Repeat className="size-4" />}
          variant="success"
        />
        <DashboardMetricCard
          label="Valid Revenue"
          value={formatTaka(summary.totalValidRevenue)}
          subText="Excludes cancelled & returned"
          icon={<Banknote className="size-4" />}
        />
      </section>

      <section
        className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"
        aria-label="Customer list"
      >
        <div className="flex flex-col gap-3 border-b border-(--border-light) p-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative flex w-full items-center sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 size-4 text-(--text-muted)" />
            <span className="sr-only">Search customers</span>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search name, phone, or address…"
              className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-8 text-xs text-(--text-primary) placeholder:text-(--text-muted) focus:border-(--primary)"
            />
          </label>
          <span className="text-xs text-(--text-muted) tabular-nums">
            {total} customer{total === 1 ? "" : "s"}
          </span>
        </div>

        {customersQuery.isLoading ? (
          <LoadingState
            className="flex items-center justify-center py-14 text-sm text-(--text-muted)"
            ariaLabel="Loading customers"
          >
            Loading customers…
          </LoadingState>
        ) : errorMessage ? (
          <ErrorState
            className="flex flex-col items-center gap-3 py-14 text-center"
            messageClassName="text-sm text-(--text-muted)"
            buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-xs font-medium text-white hover:bg-(--primary-hover)"
            message={errorMessage}
            onRetry={() => void customersQuery.refetch()}
          />
        ) : (
          <DataTable
            className="admin-data-table"
            ariaLabel="Shop customers"
            keyField="phone"
            columns={columns}
            data={items}
            customStyles={adminDataTableStyles}
            responsive
            pagination
            paginationServer
            paginationTotalRows={total}
            paginationDefaultPage={page}
            paginationPerPage={pageSize}
            paginationRowsPerPageOptions={[10, 20, 50]}
            onChangePage={setPage}
            onChangeRowsPerPage={(nextPageSize) => {
              setPageSize(nextPageSize)
              setPage(1)
            }}
            noDataComponent={
              <EmptyState
                className="px-4 py-10 text-center"
                title="No customers found."
                titleClassName="text-sm font-medium text-(--text-primary)"
                description="Try changing your search."
                descriptionClassName="mt-1 text-xs text-(--text-muted)"
              />
            }
          />
        )}
      </section>

      <CustomerDetailDrawer
        open={selectedPhone !== null}
        phone={selectedPhone}
        onClose={() => setSelectedPhone(null)}
      />
    </div>
  )
}
