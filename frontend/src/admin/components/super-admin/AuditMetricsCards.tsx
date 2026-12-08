import { FileText, Filter, Store, Users } from "lucide-react"
import type { AuditTabCounts } from "../../types/superAdmin"
import { DashboardMetricCard } from "../dashboard/DashboardMetricCard"

export function AuditMetricsCards({
  counts,
  total,
}: {
  counts?: AuditTabCounts
  total: number
}) {
  const allCount = counts?.all ?? 0
  const shopCount = counts?.shop ?? 0
  const userCount = counts?.user ?? 0

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <DashboardMetricCard
        label="ALL ACTIVITIES"
        value={allCount.toLocaleString()}
        subText="Matching current filters"
        icon={<FileText className="icon-size!" />}
      />
      <DashboardMetricCard
        label="SHOP ACTIVITIES"
        value={shopCount.toLocaleString()}
        subText="Catalog, orders, courier, SMS"
        icon={<Store className="icon-size!" />}
      />
      <DashboardMetricCard
        label="USER ACTIVITIES"
        value={userCount.toLocaleString()}
        subText="Auth, users, roles, platform"
        icon={<Users className="icon-size!" />}
      />
      <DashboardMetricCard
        label="FILTERED RESULTS"
        value={total.toLocaleString()}
        subText="Selected activity tab"
        icon={<Filter className="icon-size!" />}
      />
    </div>
  )
}
