import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  ShoppingBag,
} from "lucide-react"
import { DashboardMetricCard } from "../dashboard/DashboardMetricCard"
import { formatTaka } from "../../lib/orderStatus"
import type { OrderCounts } from "../../types/order"

export function OrdersMetricsCards({ counts }: { counts: OrderCounts }) {
  const issueCount = counts.cancelled.count + counts.returned.count
  const issueTotal = counts.cancelled.totalPrice + counts.returned.totalPrice

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <DashboardMetricCard
        label="Total Orders"
        value={counts.all.count}
        subText={`${formatTaka(counts.all.totalPrice)} total value`}
        icon={<ShoppingBag className="icon-size!" />}
      />
      <DashboardMetricCard
        label="Pending"
        value={counts.pending.count}
        subText={`${formatTaka(counts.pending.totalPrice)} awaiting confirmation`}
        icon={<Clock3 className="icon-size!" />}
        variant="warning"
      />
      <DashboardMetricCard
        label="Delivered"
        value={counts.delivered.count}
        subText={`${formatTaka(counts.delivered.totalPrice)} collected`}
        icon={<CheckCircle2 className="icon-size!" />}
        variant="success"
      />
      <DashboardMetricCard
        label="Cancelled / Returned"
        value={issueCount}
        subText={`${formatTaka(issueTotal)} not collected`}
        icon={<AlertCircle className="icon-size!" />}
        variant="danger"
      />
    </div>
  )
}
