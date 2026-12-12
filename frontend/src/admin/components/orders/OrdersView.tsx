import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import DataTable, {
  useTableExport,
  type TableColumn,
} from "react-data-table-component"
import { ApiError } from "../../api/client"
import { getErrorMessage } from "../../lib/errors"
import { EmptyState } from "../../components/common/EmptyState"
import { ErrorState } from "../../components/common/ErrorState"
import { LoadingState } from "../../components/common/LoadingState"
import { StatusBadge } from "../../components/common/StatusBadge"
import { PortalActionMenu } from "../common/PortalActionMenu"
import { createSelectionColumn } from "../common/selectionColumn"
import { useCrossPageSelection } from "../../hooks/useCrossPageSelection"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import type {
  OrderStatus,
  OrderListItem,
  OrderListParams,
  OrdersListResponse,
  UpdateStatusBody,
} from "../../types/order"
import {
  ORDER_STATUS_CONFIG,
  PAYMENT_STATUS_CONFIG,
  formatOrderDate,
  formatTaka,
} from "../../lib/orderStatus"
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Download,
  Eye,
  MoreVertical,
  Phone,
  Plus,
  Printer,
  Search,
  Truck,
} from "lucide-react"
import { adminDataTableStyles } from "../../lib/dataTableStyles"
import {
  buildOrderWhatsAppMessage,
  buildTelHref,
  buildWhatsAppHref,
} from "../../lib/phoneLinks"
import { InlineNotice } from "../common/InlineNotice"
import { OrdersMetricsCards } from "./OrdersMetricsCards"
import { useCourierAccountsQuery } from "../../hooks/useCourierQuery"
import type { CourierSlug } from "../../types/courier"
import {
  COURIER_LABELS,
  DispatchCourierModal,
  isDispatchableAccount,
} from "./DispatchCourierModal"
import { useAuth } from "../../auth/AuthProvider"
import { can, canAny } from "../../lib/permissions"
import { SiWhatsapp } from "@icons-pack/react-simple-icons"

const COURIER_ABBR: Record<string, string> = {
  steadfast: "SF",
  pathao: "PA",
  redx: "RX",
  carrybee: "CB",
}

function cannotDispatchOrder(row: OrderListItem): boolean {
  return (
    ["delivered", "returned", "cancelled"].includes(row.orderStatus) ||
    Boolean(
      row.latestShipment?.consignmentId || row.latestShipment?.trackingCode
    )
  )
}

const DISPATCH_BLOCKED_TITLE = "Already dispatched or in a terminal status"

const PAGE_LIMIT = 10
const STATUS_TABS: { value: "" | OrderStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "returned", label: "Returned" },
  { value: "cancelled", label: "Cancelled" },
]

/**
 * Shared orders list view used by both the shop admin and super admin panels.
 * Panel-specific behavior (API, query keys, routes and extra filters) is passed in as config.
 */
export type OrdersViewProps = {
  api: {
    list(
      params: OrderListParams & { shopId?: number },
      signal?: AbortSignal
    ): Promise<OrdersListResponse>
    updateStatus(id: number | string, body: UpdateStatusBody): Promise<unknown>
  }
  queryKeys: {
    all: readonly unknown[]
    list(params: OrderListParams & { shopId?: number }): readonly unknown[]
  }
  basePath: string
  createOrderPath?: string
  exportFileName?: string
  showShopColumn?: boolean
  shopFilterOptions?: { id: number | string; name: string }[]
  courierDispatchEnabled?: boolean
}

/** Rendered only in the shop panel so super admin never hits /api/shop/*. */
function CourierAssignSelect({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  const accountsQuery = useCourierAccountsQuery()
  const accounts = (accountsQuery.data ?? []).filter(isDispatchableAccount)

  return (
    <label>
      <span className="sr-only">Assign selected orders to courier</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || accountsQuery.isPending}
        className="h-9 min-w-36.25 rounded-md border border-(--border-hover) bg-white px-3 text-xs text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value="">Assign courier</option>
        {/* <option value="send">Send to Courier</option> */}
        {accounts.map((account) => (
          <option key={account.slug} value={account.slug}>
            {COURIER_LABELS[account.slug]}
            {account.isSandbox ? " (Sandbox)" : ""}
          </option>
        ))}
      </select>
    </label>
  )
}

export function OrdersView({
  api,
  queryKeys,
  basePath,
  createOrderPath = `${basePath}/new`,
  exportFileName = "orders.csv",
  showShopColumn = false,
  shopFilterOptions,
  courierDispatchEnabled = false,
}: OrdersViewProps) {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canCreateOrder = can(user, "orders", "create")
  const canUpdateOrder = can(user, "orders", "update")
  const canDispatchCourier = canAny(user, [
    ["orders", "update"],
    ["courier", "update"],
  ])
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const status = (searchParams.get("status") ?? "") as OrderStatus | ""
  const q = searchParams.get("q") ?? ""
  const shopId =
    shopFilterOptions && searchParams.get("shopId")
      ? Number(searchParams.get("shopId"))
      : undefined
  const paymentStatus = searchParams.get("paymentStatus") ?? ""
  const area = searchParams.get("area") ?? ""
  const dateFrom = searchParams.get("dateFrom") ?? ""
  const dateTo = searchParams.get("dateTo") ?? ""
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1)

  const [inputValue, setInputValue] = useState(q)
  const [searchSequence, setSearchSequence] = useState(0)
  const searchValue = useMemo(
    () => ({ value: inputValue, sequence: searchSequence }),
    [inputValue, searchSequence]
  )
  const debouncedSearch = useDebouncedValue(searchValue, 300)
  const searchScheduledRef = useRef(false)

  const queryClient = useQueryClient()
  const [bulkStatus, setBulkStatus] = useState<OrderStatus | "">("")
  const [courierSelection, setCourierSelection] = useState("")
  const [dispatchOpen, setDispatchOpen] = useState(false)
  const [dispatchInitialSlug, setDispatchInitialSlug] =
    useState<CourierSlug | null>(null)
  const [singleDispatchTarget, setSingleDispatchTarget] =
    useState<OrderListItem | null>(null)
  const [bulkNotice, setBulkNotice] = useState<{
    tone: "success" | "warning" | "error"
    message: string
  } | null>(null)
  const params = useMemo(() => {
    const next: OrderListParams & { shopId?: number } = {
      page,
      limit: PAGE_LIMIT,
    }
    if (shopFilterOptions && shopId) next.shopId = shopId
    if (status) next.status = status
    if (paymentStatus === "paid" || paymentStatus === "unpaid") {
      next.paymentStatus = paymentStatus
    }
    if (area) next.area = area
    if (dateFrom) next.dateFrom = dateFrom
    if (dateTo) next.dateTo = dateTo
    if (q.trim()) next.q = q.trim()
    return next
  }, [
    page,
    shopFilterOptions,
    shopId,
    status,
    paymentStatus,
    area,
    dateFrom,
    dateTo,
    q,
  ])

  const {
    data,
    isPending: loading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.list(params),
    queryFn: ({ signal }) => api.list(params, signal),
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
    refetchOnWindowFocus: true,
    retry: (failureCount, queryError) =>
      !(queryError instanceof ApiError && queryError.status >= 400) &&
      failureCount < 2,
  })

  const tableRows = useMemo(() => data?.items ?? [], [data?.items])
  const selection = useCrossPageSelection<OrderListItem>(tableRows)
  const { selectedItems: selectedOrders, clearSelection } = selection
  const dispatchTargets = singleDispatchTarget
    ? [singleDispatchTarget]
    : selectedOrders

  const bulkStatusMutation = useMutation({
    mutationFn: ({
      orderIds,
      orderStatus,
    }: {
      orderIds: number[]
      orderStatus: OrderStatus
    }) =>
      Promise.allSettled(
        orderIds.map((id) => api.updateStatus(id, { orderStatus }))
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.all }),
  })
  const bulkUpdating = bulkStatusMutation.isPending

  function resetSelectedOrders() {
    clearSelection()
    setBulkNotice(null)
    setCourierSelection("")
  }

  function handleStatusTab(value: "" | OrderStatus) {
    resetSelectedOrders()
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set("status", value)
        else next.delete("status")
        next.set("page", "1")
        return next
      },
      { replace: false }
    )
  }

  function handleSearchChange(e: React.ChangeEvent<HTMLInputElement>) {
    resetSelectedOrders()
    searchScheduledRef.current = true
    setInputValue(e.target.value)
    setSearchSequence((seq) => seq + 1)
  }

  function updateFilter(key: string, value: string) {
    resetSelectedOrders()
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        next.set("page", "1")
        return next
      },
      { replace: true }
    )
  }

  useEffect(() => {
    if (!searchScheduledRef.current) return
    searchScheduledRef.current = false
    setBulkNotice(null)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (debouncedSearch.value.trim()) {
          next.set("q", debouncedSearch.value.trim())
        } else {
          next.delete("q")
        }
        next.set("page", "1")
        return next
      },
      { replace: false }
    )
  }, [debouncedSearch, setSearchParams])

  async function handleBulkStatusUpdate() {
    if (!canUpdateOrder) return
    if (!bulkStatus || selectedOrders.length === 0 || bulkUpdating) return

    setBulkNotice(null)
    try {
      const results = await bulkStatusMutation.mutateAsync({
        orderIds: selectedOrders.map((order) => order.id),
        orderStatus: bulkStatus,
      })

      const rejectedReasons = results
        .filter(
          (result): result is PromiseRejectedResult =>
            result.status === "rejected"
        )
        .map((result) => getErrorMessage(result.reason))

      const failedCount = rejectedReasons.length
      const succeededCount = results.length - failedCount
      const uniqueReasons = [...new Set(rejectedReasons)]
      const reasonSummary = uniqueReasons.slice(0, 2).join(" · ")

      setBulkStatus("")

      if (failedCount === results.length) {
        setBulkNotice({
          tone: "error",
          message: `Could not update ${failedCount} selected order(s): ${reasonSummary}`,
        })
        return
      }

      resetSelectedOrders()

      if (failedCount > 0) {
        setBulkNotice({
          tone: "warning",
          message: `${succeededCount} order(s) updated; ${failedCount} failed: ${reasonSummary}`,
        })
        return
      }

      setBulkNotice({
        tone: "success",
        message: `${succeededCount} order(s) updated to ${ORDER_STATUS_CONFIG[bulkStatus].label.toLowerCase()}.`,
      })
    } catch (mutationError) {
      setBulkNotice({
        tone: "error",
        message: getErrorMessage(
          mutationError,
          "Failed to update selected orders."
        ),
      })
    }
  }

  async function handleApply() {
    const selection = canDispatchCourier ? courierSelection : ""
    if (bulkStatus && canUpdateOrder) {
      await handleBulkStatusUpdate()
    }
    if (selection && selectedOrders.length > 0) {
      setDispatchInitialSlug(
        selection === "send" ? null : (selection as CourierSlug)
      )
      setDispatchOpen(true)
    }
    setCourierSelection("")
  }

  const total = data?.total ?? 0
  const counts = data?.counts ?? {
    all: { count: 0, totalPrice: 0 },
    pending: { count: 0, totalPrice: 0 },
    confirmed: { count: 0, totalPrice: 0 },
    shipped: { count: 0, totalPrice: 0 },
    delivered: { count: 0, totalPrice: 0 },
    returned: { count: 0, totalPrice: 0 },
    cancelled: { count: 0, totalPrice: 0 },
  }
  // React Data Table Column Definitions
  const selectionColumn = createSelectionColumn({
    selection,
    getRowLabel: (order) => order.orderNumber,
  })

  const columns = useMemo<TableColumn<OrderListItem>[]>(
    () => [
      selectionColumn,
      {
        name: "Order",
        selector: (row) => row.orderNumber,
        sortable: true,
        cell: (row) => (
          <Link
            to={`${basePath}/${row.id}`}
            className="font-medium text-primary hover:underline"
          >
            {row.orderNumber}
          </Link>
        ),
        width: "150px",
      },
      ...(showShopColumn
        ? [
            {
              name: "Shop",
              selector: (row: OrderListItem) => row.shopName,
              sortable: true,
              cell: (row: OrderListItem) => (
                <span className="inline-flex items-center rounded-md bg-(--bg-table-header) px-2 py-0.5 text-xs font-medium whitespace-nowrap text-(--text-primary)">
                  {row.shopName}
                </span>
              ),
              width: "150px",
            },
          ]
        : []),
      {
        name: "Source & Ref",
        selector: (row) =>
          [row.source, row.externalOrderId, row.externalRemark]
            .filter(Boolean)
            .join(" · "),
        minWidth: "170px",
        maxWidth: "230px",
        cell: (row) => {
          const hasSourceRef = Boolean(
            row.source || row.externalOrderId || row.externalRemark
          )

          if (!hasSourceRef) {
            return <span className="text-xs text-(--text-muted)">—</span>
          }

          return (
            <div className="flex flex-col gap-0.5 py-1.5">
              {row.source ? (
                <span className="inline-flex w-fit items-center rounded border border-(--border-light) bg-(--bg-app) px-1.5 py-0.5 text-xs font-medium capitalize text-(--text-primary)">
                  {row.source}
                </span>
              ) : null}
              {row.externalOrderId ? (
                <span className="font-mono text-xs font-medium text-(--text-primary) tabular-nums">
                  Ref: #{row.externalOrderId}
                </span>
              ) : null}
              {row.externalRemark ? (
                <span
                  className="line-clamp-2 text-xs leading-snug text-(--text-muted)"
                  title={row.externalRemark}
                >
                  {row.externalRemark}
                </span>
              ) : null}
            </div>
          )
        },
      },
      {
        name: "Date & Time",
        selector: (row) => row.createdAt,
        sortable: true,
        cell: (row) => (
          <span className="text-xs text-(--text-muted) tabular-nums">
            {formatOrderDate(row.createdAt)}
          </span>
        ),
      },
      {
        name: "Customer",
        selector: (row) => row.customerName,
        sortable: true,
        minWidth: "220px",
        cell: (row) => {
          const telHref = buildTelHref(row.customerPhone)
          const waHref = buildWhatsAppHref(
            row.customerPhone,
            buildOrderWhatsAppMessage({
              customerName: row.customerName,
              shopName: row.shopName || `Shop #${row.shopId}`,
              shopId: row.shopId,
              orderNumber: row.orderNumber,
              totalTaka: formatTaka(row.total),
            })
          )

          return (
            <div className="space-y-0.5 py-0.5">
              <div className="font-semibold text-(--text-primary)">
                {row.customerName}
              </div>
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 truncate text-xs text-(--text-muted) tabular-nums">
                  {row.customerPhone}
                </div>
                {telHref ? (
                  <a
                    href={telHref}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Call ${row.customerName}`}
                    title={`Call ${row.customerPhone}`}
                    className="inline-flex size-6 shrink-0 items-center justify-center rounded border border-(--border-light) text-(--text-muted) transition-colors hover:border-(--primary) hover:text-(--primary)"
                  >
                    <Phone className="size-3.5" />
                  </a>
                ) : null}
                {waHref ? (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`WhatsApp ${row.customerName}`}
                    title="Send WhatsApp message"
                    className="inline-flex size-6 shrink-0 items-center justify-center rounded border border-(--border-light) text-(--text-muted) transition-colors hover:border-(--primary) hover:text-(--primary)"
                  >
                    <SiWhatsapp className="size-3.5" />
                  </a>
                ) : null}
              </div>
              <div
                className="truncate text-xs text-(--text-muted)"
                title={row.customerAddress}
              >
                {row.customerAddress}
              </div>
            </div>
          )
        },
      },
      {
        name: "Delivery Area",
        selector: (row) => row.deliveryArea,
        sortable: true,
        cell: (row) => (
          <span className="text-(--text-muted)">{row.deliveryArea}</span>
        ),
      },
      {
        name: "Items",
        selector: (row) => row.itemCount,
        sortable: true,
        cell: (row) => (
          <span className="font-medium text-(--text-primary)">
            {row.itemCount} {row.itemCount === 1 ? "item" : "items"}
          </span>
        ),
        width: "90px",
      },
      {
        name: "Total",
        selector: (row) => row.total,
        sortable: true,
        right: true,
        minWidth: "140px",
        cell: (row) => {
          const selling = row.currentPrice ?? row.total
          const buying = row.buyingPrice ?? 0
          const profit = selling - buying
          const profitPct = buying > 0 ? Math.round((profit / buying) * 100) : 0

          return (
            <div className="flex flex-col items-end leading-tight">
              <span className="text-xs font-semibold text-(--text-primary) tabular-nums">
                {formatTaka(selling)}
              </span>
              {buying > 0 ? (
                <span className="text-xs text-(--text-muted) tabular-nums">
                  Buy {formatTaka(buying)}
                  <span
                    className={`ml-1 font-medium ${
                      profit >= 0 ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    · Profit {profit >= 0 ? "+" : ""}
                    {formatTaka(profit)} ({profit >= 0 ? "+" : ""}
                    {profitPct}%)
                  </span>
                </span>
              ) : (
                <span className="text-xs text-(--text-muted) italic">
                  No cost set
                </span>
              )}
            </div>
          )
        },
      },
      {
        name: "Payment",
        selector: (row) => row.paymentStatus,
        sortable: true,
        center: true,
        cell: (row) => {
          const payCfg = PAYMENT_STATUS_CONFIG[row.paymentStatus]
          return (
            <StatusBadge
              variant={payCfg.variant}
              label={payCfg.label}
              className="text-xs!"
            />
          )
        },
      },
      {
        name: "Status",
        selector: (row) => row.orderStatus,
        sortable: true,
        center: true,
        cell: (row) => {
          const orderCfg = ORDER_STATUS_CONFIG[row.orderStatus]
          const shipment = row.latestShipment
          const tracking = shipment?.trackingCode ?? shipment?.consignmentId
          return (
            <div className="flex flex-col items-center gap-1">
              <StatusBadge
                variant={orderCfg.variant}
                label={orderCfg.label}
                className="text-xs!"
              />
              {shipment && tracking ? (
                <span
                  title={`${shipment.courierSlug} shipment`}
                  className="inline-flex items-center gap-1 rounded bg-(--bg-table-header) px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap text-(--text-muted)"
                >
                  {COURIER_ABBR[shipment.courierSlug] ??
                    shipment.courierSlug.slice(0, 2).toUpperCase()}{" "}
                  • #{tracking}
                </span>
              ) : null}
            </div>
          )
        },
      },
      {
        id: "actions",
        name: "Actions",
        width: "92px",
        right: true,
        ignoreRowClick: true,
        cell: (row) => (
          <PortalActionMenu
            label={`Actions for ${row.orderNumber}`}
            trigger={<MoreVertical className="size-4" />}
            triggerClassName="rounded p-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
            menuClassName="w-44"
          >
            {(closeMenu) => (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMenu()
                    void navigate(`${basePath}/${row.id}`)
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  <Eye className="size-3.5" /> View Details
                </button>
                {courierDispatchEnabled && canDispatchCourier ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={cannotDispatchOrder(row)}
                    title={
                      cannotDispatchOrder(row)
                        ? DISPATCH_BLOCKED_TITLE
                        : undefined
                    }
                    onClick={() => {
                      closeMenu()
                      setDispatchInitialSlug(null)
                      setSingleDispatchTarget(row)
                      setDispatchOpen(true)
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:text-(--text-muted) disabled:hover:bg-transparent"
                  >
                    <Truck className="size-3.5" /> Send to Courier
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMenu()
                    void navigate(`${basePath}/invoice?ids=${row.id}`)
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  <Printer className="size-3.5" /> Print Invoice
                </button>
              </>
            )}
          </PortalActionMenu>
        ),
      },
    ],
    [
      basePath,
      selectionColumn,
      showShopColumn,
      canDispatchCourier,
      courierDispatchEnabled,
      navigate,
    ]
  )

  const exportColumns = useMemo(
    () =>
      columns.filter(
        (column) => column.id !== "selection" && column.id !== "actions"
      ),
    [columns]
  )
  const { download } = useTableExport<OrderListItem>({
    columns: exportColumns,
    rows: data?.items ?? [],
  })

  return (
    <div className="min-w-0 space-y-4 p-4 sm:p-6">
      <Link
        to="/admin/shops"
        className="inline-flex items-center gap-2 text-sm font-medium text-(--text-muted) transition-colors hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to shops
      </Link>
      {/* Header Section */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-(--text-primary)">Orders</h1>
            <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-(--text-muted)">
              {total} Total
            </span>
          </div>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Manage and confirm customer orders across Bangladesh
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => download(exportFileName)}
            className="admin-template-button admin-template-button--secondary h-8 px-3 text-xs"
          >
            <Download className="icon-size" /> Export CSV
          </button>
          {canCreateOrder ? (
            <Link
              to={createOrderPath}
              className="admin-template-button admin-template-button--primary h-8 px-3 text-xs"
            >
              <Plus className="icon-size" /> Create Order
            </Link>
          ) : null}
        </div>
      </div>

      <div className="print:hidden">
        <OrdersMetricsCards counts={counts} />
      </div>

      {/* Main Container Card */}
      <div className="admin-dashboard-card overflow-hidden print:hidden">
        {/* Search & Filters Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-(--border-light) bg-white px-3 py-3">
          <label className="relative min-w-55 flex-1">
            <span className="sr-only">Search orders</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-(--text-muted)"
              aria-hidden="true"
            />
            <input
              id="orders-search"
              type="search"
              placeholder="Search by order number, external ID, name or phone"
              value={inputValue}
              onChange={handleSearchChange}
              className="h-9 w-full rounded-md border border-(--border-light) bg-white pr-3 pl-9 text-xs text-(--text-primary) outline-none placeholder:text-(--text-muted) focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </label>
          <div className="flex h-9 min-w-57.5 flex-1 items-center gap-2 rounded-md border border-(--border-light) bg-white px-2.5 text-xs text-(--text-primary) sm:flex-none">
            <CalendarDays
              className="size-3.5 shrink-0 text-(--text-muted)"
              aria-hidden="true"
            />
            <label className="min-w-0 flex-1">
              <span className="sr-only">Start date</span>
              <input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(event) =>
                  updateFilter("dateFrom", event.target.value)
                }
                className="w-full min-w-0 bg-transparent text-xs outline-none"
              />
            </label>
            <span className="shrink-0 text-(--text-muted)" aria-hidden="true">
              –
            </span>
            <label className="min-w-0 flex-1">
              <span className="sr-only">End date</span>
              <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(event) => updateFilter("dateTo", event.target.value)}
                className="w-full min-w-0 bg-transparent text-xs outline-none"
              />
            </label>
          </div>
          {shopFilterOptions ? (
            <label className="min-w-40 flex-1 sm:flex-none">
              <span className="sr-only">Filter by shop</span>
              <select
                value={shopId?.toString() ?? ""}
                onChange={(event) => updateFilter("shopId", event.target.value)}
                className="h-9 w-full rounded-md border border-(--border-light) bg-white px-3 text-xs text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="">All Shops</option>
                {shopFilterOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="min-w-30 flex-1 sm:flex-none">
            <span className="sr-only">Filter by delivery area</span>
            <select
              value={area}
              onChange={(event) => updateFilter("area", event.target.value)}
              className="h-9 w-full rounded-md border border-(--border-light) bg-white px-3 text-xs text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="">All Areas</option>
              {(data?.areas ?? []).map((orderArea) => (
                <option key={orderArea} value={orderArea}>
                  {orderArea}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-32.5 flex-1 sm:flex-none">
            <span className="sr-only">Filter by payment status</span>
            <select
              value={paymentStatus}
              onChange={(event) =>
                updateFilter("paymentStatus", event.target.value)
              }
              className="h-9 w-full rounded-md border border-(--border-light) bg-white px-3 text-xs text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="">All Payment</option>
              <option value="paid">Paid</option>
              <option value="unpaid">Unpaid</option>
            </select>
          </label>
          <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-(--bg-app) px-3 text-xs font-medium text-(--text-primary)">
            <span className="size-1.5 rounded-full bg-primary" />
            {total} of {counts.all?.count} shown
          </span>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex scrollbar-none gap-1 overflow-x-auto border-b border-(--border-light) bg-(--bg-table-header) px-4 pt-3 whitespace-nowrap">
          {STATUS_TABS.map(({ value, label }) => {
            const count =
              value === ""
                ? counts.all.count
                : counts[value as keyof typeof counts].count
            const totalPrice =
              value === ""
                ? counts.all.totalPrice
                : counts[value as keyof typeof counts].totalPrice
            const isActive = status === value
            return (
              <button
                key={value}
                type="button"
                onClick={() => handleStatusTab(value)}
                aria-pressed={isActive}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? "border-b-2 border-b-primary text-primary"
                    : "cursor-pointer border-b-2 border-b-transparent text-(--text-muted) hover:text-(--text-primary)"
                }`}
              >
                {label} <span className="ml-1 opacity-75">({count})</span>
                <span> • ৳{totalPrice}</span>
              </button>
            )
          })}
        </div>

        {/* Bulk Actions Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-(--border-light) bg-white px-3 py-2.5">
          <span className="inline-flex h-9 shrink-0 items-center rounded-full bg-(--bg-app) px-3 text-xs font-semibold text-(--text-primary)">
            Selected ({selectedOrders.length})
          </span>
          {selectedOrders.length > 0 ? (
            <button
              type="button"
              onClick={resetSelectedOrders}
              className="admin-template-button admin-template-button--secondary h-9 px-3 text-xs"
            >
              Clear
            </button>
          ) : null}
          <button
            type="button"
            disabled
            title="SMS sending is not configured"
            className="admin-template-button admin-template-button--secondary h-9 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            SMS
          </button>
          <button
            type="button"
            disabled={selectedOrders.length === 0}
            onClick={() => {
              const ids = selectedOrders.map((o) => o.id).join(",")
              void navigate(`${basePath}/invoice?ids=${ids}`)
            }}
            className="admin-template-button admin-template-button--secondary h-9 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="icon-size" /> Print
          </button>
          {canUpdateOrder ? (
            <label>
              <span className="sr-only">Update selected order status</span>
              <select
                value={bulkStatus}
                onChange={(event) =>
                  setBulkStatus(event.target.value as OrderStatus | "")
                }
                disabled={selectedOrders.length === 0 || bulkUpdating}
                className="h-9 min-w-36.25 rounded-md border border-(--border-hover) bg-white px-3 text-xs text-(--text-primary) outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">Update status</option>
                {STATUS_TABS.filter(
                  ({ value }) => value !== "" && value !== "pending"
                ).map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            <span className="sr-only">Update selected order source</span>
            <select
              disabled
              title="Order sources are not configured"
              className="h-9 min-w-36.25 rounded-md border border-(--border-hover) bg-white px-3 text-xs text-(--text-primary) outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option>Update source</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Assign selected orders to employee</span>
            <select
              disabled
              title="Employee assignment is not configured"
              className="h-9 min-w-38.75 rounded-md border border-(--border-hover) bg-white px-3 text-xs text-(--text-primary) outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option>Assign employee</option>
            </select>
          </label>
          {courierDispatchEnabled && canDispatchCourier ? (
            <CourierAssignSelect
              value={courierSelection}
              onChange={setCourierSelection}
              disabled={selectedOrders.length === 0 || bulkUpdating}
            />
          ) : (
            <label>
              <span className="sr-only">Assign selected orders to courier</span>
              <select
                disabled
                title="Courier assignment is available in the shop panel"
                className="h-9 min-w-36.25 rounded-md border border-(--border-hover) bg-white px-3 text-xs text-(--text-primary) outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option>Assign courier</option>
              </select>
            </label>
          )}
          <button
            type="button"
            disabled={
              selectedOrders.length === 0 ||
              !(
                (canUpdateOrder && bulkStatus) ||
                (canDispatchCourier && courierSelection)
              ) ||
              bulkUpdating
            }
            onClick={() => void handleApply()}
            className="admin-template-button admin-template-button--primary h-9 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="icon-size" />
            {bulkUpdating ? "Applying…" : "Apply"}
          </button>
        </div>
        {bulkNotice ? (
          <div className="border-b border-(--border-light) bg-white px-4 py-2.5">
            <InlineNotice
              variant={bulkNotice.tone === "success" ? "success" : "error"}
              ariaLive={bulkNotice.tone === "error" ? "assertive" : "polite"}
              message={bulkNotice.message}
              dismissLabel="Dismiss"
              dismissText="✕"
              onDismiss={() => setBulkNotice(null)}
              className={
                bulkNotice.tone === "success"
                  ? "flex items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
                  : bulkNotice.tone === "warning"
                    ? "flex items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
                    : "flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              }
              dismissClassName={
                bulkNotice.tone === "success"
                  ? "rounded px-1.5 py-0.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                  : bulkNotice.tone === "warning"
                    ? "rounded px-1.5 py-0.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
                    : "rounded px-1.5 py-0.5 text-xs font-medium text-red-700 hover:bg-red-100"
              }
            />
          </div>
        ) : null}

        {/* Content Table / Loading / Error states */}
        {loading ? (
          <LoadingState className="flex items-center justify-center py-16 text-sm text-(--text-muted)">
            Loading orders…
          </LoadingState>
        ) : isError ? (
          <ErrorState
            message={getErrorMessage(error, "Failed to load orders.")}
            onRetry={() => void refetch()}
            className="flex flex-col items-center gap-3 py-16 text-center"
          />
        ) : (
          <DataTable
            className="admin-data-table"
            keyField="id"
            columns={columns}
            data={data?.items ?? []}
            customStyles={adminDataTableStyles}
            pagination
            paginationServer
            paginationTotalRows={total}
            paginationDefaultPage={page}
            paginationPerPage={PAGE_LIMIT}
            paginationRowsPerPageOptions={[10, 20, 50]}
            onChangePage={(newPage) => {
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev)
                next.set("page", String(newPage))
                return next
              })
            }}
            noDataComponent={
              <div className="py-12 text-center text-(--text-muted)">
                <EmptyState title="No orders found." />
              </div>
            }
          />
        )}
      </div>

      {courierDispatchEnabled && canDispatchCourier && dispatchOpen ? (
        <DispatchCourierModal
          open={dispatchOpen}
          targets={dispatchTargets.map((order) => ({
            id: order.id,
            orderNumber: order.orderNumber,
            total: order.total,
            advance: order.advance ?? 0,
            paymentStatus: order.paymentStatus,
            orderStatus: order.orderStatus,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            customerAddress: order.customerAddress,
            deliveryArea: order.deliveryArea,
          }))}
          initialSlug={singleDispatchTarget ? null : dispatchInitialSlug}
          onClose={() => {
            setDispatchOpen(false)
            setCourierSelection("")
            setSingleDispatchTarget(null)
          }}
          onDispatched={async () => {
            await queryClient.invalidateQueries({ queryKey: queryKeys.all })
            if (singleDispatchTarget) setSingleDispatchTarget(null)
            else resetSelectedOrders()
          }}
        />
      ) : null}
    </div>
  )
}
