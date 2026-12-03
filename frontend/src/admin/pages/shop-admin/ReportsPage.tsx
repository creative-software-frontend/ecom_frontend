import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Banknote, Calculator, ShoppingBag, Truck } from "lucide-react"
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartOptions,
} from "chart.js"
import { Bar, Line } from "react-chartjs-2"
import { DashboardMetricCard } from "../../components/dashboard/DashboardMetricCard"
import { EmptyState } from "../../components/common/EmptyState"
import { ErrorState } from "../../components/common/ErrorState"
import { LoadingState } from "../../components/common/LoadingState"
import { StatusBadge, type StatusBadgeVariant } from "../../components/common/StatusBadge"
import {
  shopReportQueryKeys,
  shopReportsApi,
  type ReportPeriod,
  type ReportStatusCounts,
  type SalesTrendItem,
} from "../../api/shopReportsApi"
import { formatTaka } from "../../lib/orderStatus"
import { getErrorMessage } from "../../lib/errors"

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend
)

const PERIOD_OPTIONS: ReadonlyArray<{
  value: ReportPeriod
  label: string
}> = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "month", label: "This Month" },
]

const PIPELINE_STATUSES: ReadonlyArray<{
  key: keyof ReportStatusCounts
  label: string
  variant: StatusBadgeVariant
}> = [
  { key: "pending", label: "Pending", variant: "warning" },
  { key: "confirmed", label: "Confirmed", variant: "info" },
  { key: "shipped", label: "Shipped", variant: "primary" },
  { key: "delivered", label: "Delivered", variant: "success" },
  { key: "returned", label: "Returned", variant: "warning" },
  { key: "cancelled", label: "Cancelled", variant: "danger" },
]

type ChartColors = {
  primary: string
  platform: string
  muted: string
  border: string
}

function SalesTrendCharts({
  items,
  colors,
}: {
  items: SalesTrendItem[]
  colors: ChartColors
}) {
  const labels = items.map((item) => item.label)

  const revenueData = {
    labels,
    datasets: [
      {
        label: "Revenue",
        data: items.map((item) => item.revenue),
        backgroundColor: colors.primary,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  }

  const ordersData = {
    labels,
    datasets: [
      {
        label: "Orders",
        data: items.map((item) => item.totalOrders),
        borderColor: colors.platform,
        backgroundColor: colors.platform,
        pointBackgroundColor: colors.platform,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: items.length > 14 ? 0 : 2,
        fill: false,
      },
    ],
  }

  const revenueOptions: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => `Revenue: ${formatTaka(Number(context.parsed.y))}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: colors.muted, font: { size: 10 } },
      },
      y: {
        beginAtZero: true,
        ticks: {
          color: colors.muted,
          font: { size: 10 },
          callback: (value) => formatTaka(Number(value)),
        },
        grid: { color: colors.border },
        border: { display: false },
      },
    },
  }

  const ordersOptions: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) =>
            `${Number(context.parsed.y)} order${Number(context.parsed.y) === 1 ? "" : "s"}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: colors.muted, font: { size: 10 } },
      },
      y: {
        beginAtZero: true,
        ticks: {
          precision: 0,
          color: colors.muted,
          font: { size: 10 },
        },
        grid: { color: colors.border },
        border: { display: false },
      },
    },
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div>
        <p className="mb-2 text-xs font-semibold text-(--text-primary)">
          Daily revenue
        </p>
        <div className="h-48">
          <Bar data={revenueData} options={revenueOptions} />
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-(--text-primary)">
          Daily orders
        </p>
        <div className="h-48">
          <Line data={ordersData} options={ordersOptions} />
        </div>
      </div>
    </div>
  )
}

export default function ReportsPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [period, setPeriod] = useState<ReportPeriod>("30d")
  const [chartColors, setChartColors] = useState<ChartColors | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const styles = window.getComputedStyle(container)
    const primary = styles.getPropertyValue("--primary").trim()
    const colors: ChartColors = {
      primary,
      platform:
        styles.getPropertyValue("--platform-primary").trim() || primary,
      muted: styles.getPropertyValue("--text-muted").trim(),
      border: styles.getPropertyValue("--border-light").trim(),
    }
    if (primary) setChartColors(colors)
  }, [])

  const summaryQuery = useQuery({
    queryKey: shopReportQueryKeys.summary(period),
    queryFn: ({ signal }) => shopReportsApi.summary(period, signal),
  })
  const trendQuery = useQuery({
    queryKey: shopReportQueryKeys.salesTrend(period),
    queryFn: ({ signal }) => shopReportsApi.salesTrend(period, signal),
  })
  const topProductsQuery = useQuery({
    queryKey: shopReportQueryKeys.topProducts({ period, limit: 10 }),
    queryFn: ({ signal }) =>
      shopReportsApi.topProducts({ period, limit: 10 }, signal),
  })

  const summary = summaryQuery.data
  const trendItems = trendQuery.data?.items ?? []
  const topProducts = topProductsQuery.data?.items ?? []
  const hasTrendData = trendItems.some(
    (item) => item.totalOrders > 0 || item.revenue > 0
  )

  return (
    <div
      ref={containerRef}
      className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6"
    >
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-(--text-primary)">Reports</h1>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Period performance for orders, payments, and top products
          </p>
        </div>
        <div
          className="inline-flex flex-wrap rounded-md border border-(--border-light) bg-(--bg-surface) p-0.5"
          role="group"
          aria-label="Report period"
        >
          {PERIOD_OPTIONS.map((option) => {
            const active = period === option.value
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setPeriod(option.value)}
                aria-pressed={active}
                className={
                  active
                    ? "rounded bg-(--primary) px-3 py-1.5 text-xs font-semibold text-white"
                    : "rounded px-3 py-1.5 text-xs font-medium text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                }
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </header>

      <section aria-label="Report summary">
        {summaryQuery.isLoading ? (
          <LoadingState
            className="flex items-center justify-center py-10 text-sm text-(--text-muted)"
            ariaLabel="Loading report summary"
          >
            Loading summary…
          </LoadingState>
        ) : summaryQuery.error ? (
          <ErrorState
            className="flex flex-col items-center gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) py-10 text-center"
            messageClassName="text-sm text-(--text-muted)"
            buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-xs font-medium text-white hover:bg-(--primary-hover)"
            message={getErrorMessage(
              summaryQuery.error,
              "Could not load report summary."
            )}
            onRetry={() => void summaryQuery.refetch()}
          />
        ) : summary ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <DashboardMetricCard
              label="Valid Revenue"
              value={formatTaka(summary.validRevenue)}
              subText={`From ${summary.validOrders} valid order${summary.validOrders === 1 ? "" : "s"}`}
              icon={<Banknote className="size-4" />}
            />
            <DashboardMetricCard
              label="Total Orders"
              value={summary.totalOrders}
              subText={`${summary.validOrders} valid`}
              icon={<ShoppingBag className="size-4" />}
            />
            <DashboardMetricCard
              label="Avg. Order Value"
              value={formatTaka(summary.avgOrderValue)}
              subText="Per valid order"
              icon={<Calculator className="size-4" />}
            />
            <DashboardMetricCard
              label="Delivered"
              value={summary.deliveredOrders}
              subText={formatTaka(summary.deliveredRevenue)}
              icon={<Truck className="size-4" />}
              variant="success"
            />
          </div>
        ) : null}
      </section>

      <section
        className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4"
        aria-label="Sales trend"
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-(--text-primary)">
              Sales Trend
            </h2>
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Daily revenue and order volume for the selected period
            </p>
          </div>
          {trendQuery.data ? (
            <span className="text-xs text-(--text-muted) tabular-nums">
              {trendItems.reduce((sum, item) => sum + item.totalOrders, 0)}{" "}
              orders
            </span>
          ) : null}
        </div>

        {trendQuery.isLoading ? (
          <LoadingState
            className="flex items-center justify-center py-12 text-sm text-(--text-muted)"
            ariaLabel="Loading sales trend"
          >
            Loading sales trend…
          </LoadingState>
        ) : trendQuery.error ? (
          <ErrorState
            className="flex flex-col items-center gap-3 py-10 text-center"
            messageClassName="text-sm text-(--text-muted)"
            buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-xs font-medium text-white hover:bg-(--primary-hover)"
            message={getErrorMessage(
              trendQuery.error,
              "Could not load sales trend."
            )}
            onRetry={() => void trendQuery.refetch()}
          />
        ) : !hasTrendData ? (
          <EmptyState
            className="py-12 text-center"
            title="No sales activity"
            titleClassName="text-sm font-semibold text-(--text-primary)"
            description="There are no orders in the selected period."
            descriptionClassName="mt-1 text-xs text-(--text-muted)"
          />
        ) : chartColors ? (
          <SalesTrendCharts items={trendItems} colors={chartColors} />
        ) : (
          <LoadingState
            className="flex items-center justify-center py-12 text-sm text-(--text-muted)"
            ariaLabel="Preparing sales chart"
          >
            Preparing chart…
          </LoadingState>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section
          className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4"
          aria-label="Order pipeline"
        >
          <h2 className="text-sm font-semibold text-(--text-primary)">
            Order Pipeline
          </h2>
          <p className="mt-0.5 text-xs text-(--text-muted)">
            Every status count in the selected period
          </p>

          {summaryQuery.isLoading ? (
            <LoadingState
              className="flex items-center justify-center py-8 text-xs text-(--text-muted)"
              ariaLabel="Loading order pipeline"
            >
              Loading…
            </LoadingState>
          ) : summary ? (
            <ul className="mt-3 divide-y divide-(--border-light)">
              {PIPELINE_STATUSES.map((status) => (
                <li
                  key={status.key}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <StatusBadge
                    variant={status.variant}
                    label={status.label}
                    className="px-2! py-0.5! text-[11px]!"
                  />
                  <span className="text-sm font-semibold text-(--text-primary) tabular-nums">
                    {summary.statusCounts[status.key]}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-(--text-muted)">
              Pipeline data unavailable.
            </p>
          )}
        </section>

        <section
          className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4"
          aria-label="Payment breakdown"
        >
          <h2 className="text-sm font-semibold text-(--text-primary)">
            Payment Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-(--text-muted)">
            Payment method mix and collected revenue
          </p>

          {summaryQuery.isLoading ? (
            <LoadingState
              className="flex items-center justify-center py-8 text-xs text-(--text-muted)"
              ariaLabel="Loading payment breakdown"
            >
              Loading…
            </LoadingState>
          ) : summary ? (
            <div className="mt-3 space-y-4">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-(--text-muted) uppercase">
                  Orders by method
                </p>
                <dl className="mt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <dt className="text-xs text-(--text-muted)">COD</dt>
                    <dd className="text-sm font-semibold text-(--text-primary) tabular-nums">
                      {summary.paymentBreakdown.codOrders}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-xs text-(--text-muted)">Digital</dt>
                    <dd className="text-sm font-semibold text-(--text-primary) tabular-nums">
                      {summary.paymentBreakdown.digitalOrders}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="border-t border-(--border-light) pt-3">
                <p className="text-[11px] font-semibold tracking-wide text-(--text-muted) uppercase">
                  Revenue by payment status
                </p>
                <dl className="mt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <dt className="text-xs text-(--text-muted)">Paid</dt>
                    <dd className="text-sm font-semibold text-(--status-delivered-text) tabular-nums">
                      {formatTaka(summary.paymentBreakdown.paidRevenue)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-xs text-(--text-muted)">Unpaid</dt>
                    <dd className="text-sm font-semibold text-(--status-pending-text) tabular-nums">
                      {formatTaka(summary.paymentBreakdown.unpaidRevenue)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-(--text-muted)">
              Payment data unavailable.
            </p>
          )}
        </section>
      </div>

      <section
        className="overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"
        aria-label="Top selling products"
      >
        <div className="border-b border-(--border-light) px-4 py-3">
          <h2 className="text-sm font-semibold text-(--text-primary)">
            Top Selling Products
          </h2>
          <p className="mt-0.5 text-xs text-(--text-muted)">
            Ranked by revenue in the selected period
          </p>
        </div>

        {topProductsQuery.isLoading ? (
          <LoadingState
            className="flex items-center justify-center py-12 text-sm text-(--text-muted)"
            ariaLabel="Loading top products"
          >
            Loading top products…
          </LoadingState>
        ) : topProductsQuery.error ? (
          <ErrorState
            className="flex flex-col items-center gap-3 py-10 text-center"
            messageClassName="text-sm text-(--text-muted)"
            buttonClassName="h-8 rounded-md bg-(--primary) px-3 text-xs font-medium text-white hover:bg-(--primary-hover)"
            message={getErrorMessage(
              topProductsQuery.error,
              "Could not load top products."
            )}
            onRetry={() => void topProductsQuery.refetch()}
          />
        ) : topProducts.length === 0 ? (
          <EmptyState
            className="py-12 text-center"
            title="No products sold"
            titleClassName="text-sm font-semibold text-(--text-primary)"
            description="Product sales will appear here once orders are placed."
            descriptionClassName="mt-1 text-xs text-(--text-muted)"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-(--border-light) bg-(--bg-table-header) text-[11px] uppercase tracking-wide text-(--text-muted)">
                  <th className="px-4 py-2 font-semibold">#</th>
                  <th className="px-4 py-2 font-semibold">Product</th>
                  <th className="px-4 py-2 text-right font-semibold">
                    Units Sold
                  </th>
                  <th className="px-4 py-2 text-right font-semibold">
                    Revenue
                  </th>
                  <th className="px-4 py-2 text-right font-semibold">
                    Current Stock
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--border-light)">
                {topProducts.map((product, index) => (
                  <tr
                    key={product.productId}
                    className="transition-colors hover:bg-(--bg-surface-hover)"
                  >
                    <td className="px-4 py-2.5 text-(--text-muted) tabular-nums">
                      {index + 1}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-(--text-primary)">
                        {product.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-(--text-muted)">
                        {product.slug}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-(--text-primary) tabular-nums">
                      {product.quantitySold}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-(--text-primary) tabular-nums">
                      {formatTaka(product.revenue)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-(--text-primary) tabular-nums">
                      {product.stockQuantity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
