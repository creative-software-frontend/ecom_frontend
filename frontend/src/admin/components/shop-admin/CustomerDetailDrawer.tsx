import { useQuery } from "@tanstack/react-query"
import { UserRound } from "lucide-react"
import { Link } from "react-router"
import { DialogShell } from "../common/DialogShell"
import { EmptyState } from "../common/EmptyState"
import { ErrorState } from "../common/ErrorState"
import { LoadingState } from "../common/LoadingState"
import { StatusBadge } from "../common/StatusBadge"
import {
  shopCustomerQueryKeys,
  shopCustomersApi,
} from "../../api/shopCustomersApi"
import { getErrorMessage } from "../../lib/errors"
import {
  formatTaka,
  getOrderStatusConfig,
  getPaymentStatusConfig,
} from "../../lib/orderStatus"
import { formatDate, relativeTime } from "../../lib/formatTime"
import { useEscapeKey } from "../../hooks/useEscapeKey"
import type { OrderStatus, PaymentStatus } from "../../types/order"

type CustomerDetailDrawerProps = {
  open: boolean
  phone: string | null
  onClose: () => void
}

const orderStatuses: readonly OrderStatus[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "returned",
  "cancelled",
]

function toOrderStatus(status: string): OrderStatus {
  return orderStatuses.find((value) => value === status) ?? "pending"
}

function toPaymentStatus(status: string): PaymentStatus {
  return status === "paid" ? "paid" : "unpaid"
}

export function CustomerDetailDrawer({
  open,
  phone,
  onClose,
}: CustomerDetailDrawerProps) {
  const detailsQuery = useQuery({
    queryKey: shopCustomerQueryKeys.details(phone ?? ""),
    queryFn: ({ signal }) => shopCustomersApi.details(phone ?? "", signal),
    enabled: open && Boolean(phone),
    retry: false,
  })

  useEscapeKey(onClose, open)
  if (!open || !phone) return null

  const details = detailsQuery.data
  const customer = details?.customer
  const orders = details?.orders ?? []

  return (
    <DialogShell
      title="Customer Details"
      placement="drawer"
      subtitle={
        <p className="mt-0.5 text-[11px] text-(--text-muted) tabular-nums">
          {phone}
        </p>
      }
      icon={<UserRound className="size-4" />}
      onClose={onClose}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4">
        {detailsQuery.isLoading ? (
          <LoadingState
            className="flex items-center justify-center py-12 text-sm text-(--text-muted)"
            ariaLabel="Loading customer details"
          >
            Loading customer…
          </LoadingState>
        ) : detailsQuery.isError ? (
          <ErrorState
            className="flex flex-col items-center gap-3 py-12 text-center"
            messageClassName="text-sm text-(--text-muted)"
            buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-xs font-medium text-white hover:bg-(--primary-hover)"
            message={getErrorMessage(
              detailsQuery.error,
              "Could not load customer details."
            )}
            onRetry={() => void detailsQuery.refetch()}
          />
        ) : !customer ? (
          <EmptyState
            className="py-12 text-center"
            title="Customer not found"
            titleClassName="text-sm font-semibold text-(--text-primary)"
            description="This customer may no longer have any orders in this shop."
            descriptionClassName="mt-1 text-xs text-(--text-muted)"
          />
        ) : (
          <div className="space-y-4">
            <section className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-(--text-primary)">
                    {customer.name || "Unknown customer"}
                  </p>
                  <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">
                    {customer.phone}
                  </p>
                </div>
                <StatusBadge
                  variant={customer.totalOrders > 1 ? "success" : "info"}
                  label={customer.totalOrders > 1 ? "Repeat" : "New"}
                />
              </div>
              <p className="mt-2 text-xs text-(--text-muted)">
                {customer.address || "No address on file"}
              </p>
              <p className="mt-1 text-xs text-(--text-muted)">
                {customer.deliveryArea} · Last order{" "}
                {relativeTime(customer.lastOrderAt)}
              </p>

              <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-(--border-light) pt-3">
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-(--text-muted) uppercase">
                    Total orders
                  </dt>
                  <dd className="mt-0.5 text-sm font-bold text-(--text-primary) tabular-nums">
                    {customer.totalOrders}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-(--text-muted) uppercase">
                    Valid spent
                  </dt>
                  <dd className="mt-0.5 text-sm font-bold text-(--text-primary) tabular-nums">
                    {formatTaka(customer.totalSpent)}
                  </dd>
                </div>
              </dl>
            </section>

            <section aria-label="Order history">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold tracking-wider text-(--text-muted) uppercase">
                  Order history
                </h3>
                <span className="text-xs text-(--text-muted) tabular-nums">
                  {orders.length} order{orders.length === 1 ? "" : "s"}
                </span>
              </div>

              {orders.length === 0 ? (
                <EmptyState
                  className="rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-8 text-center"
                  title="No orders yet"
                  titleClassName="text-xs font-semibold text-(--text-primary)"
                  description="Orders placed by this customer will appear here."
                  descriptionClassName="mt-1 text-xs text-(--text-muted)"
                />
              ) : (
                <ul className="space-y-2">
                  {orders.map((order) => {
                    const statusConfig = getOrderStatusConfig(
                      toOrderStatus(order.status)
                    )
                    const paymentConfig = getPaymentStatusConfig(
                      toPaymentStatus(order.paymentStatus)
                    )
                    return (
                      <li
                        key={order.id}
                        className="rounded-md border border-(--border-light) bg-(--bg-surface) p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/shop/orders/${order.id}`}
                            className="text-xs font-semibold text-(--primary) tabular-nums hover:underline"
                          >
                            {order.orderNumber}
                          </Link>
                          <span className="text-xs font-semibold text-(--text-primary) tabular-nums">
                            {formatTaka(order.total)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            variant={statusConfig.variant}
                            label={statusConfig.label}
                            className="px-1.5! py-0! text-[10px]!"
                          />
                          <StatusBadge
                            variant={paymentConfig.variant}
                            label={paymentConfig.label}
                            className="px-1.5! py-0! text-[10px]!"
                          />
                          <span className="text-[11px] text-(--text-muted)">
                            {formatDate(order.createdAt)}
                          </span>
                        </div>

                        <ul className="mt-2 space-y-1 border-t border-(--border-light) pt-2">
                          {order.items.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="min-w-0 truncate text-(--text-muted)">
                                {item.product.name} ×{" "}
                                <span className="tabular-nums">
                                  {item.quantity}
                                </span>
                              </span>
                              <span className="shrink-0 text-(--text-primary) tabular-nums">
                                {formatTaka(item.lineTotal)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </DialogShell>
  )
}
