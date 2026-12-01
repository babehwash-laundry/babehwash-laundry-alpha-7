import { useSelector } from '@legendapp/state/react'
import { BarChart3Icon } from 'lucide-react'
import { useMemo } from 'react'
import { EChartsCanvas, type DashboardChartOption } from '@/components/charts/echarts-canvas'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { formatCurrency } from '@/lib/format'
import { uiStore } from '@/stores/ui'
import type { DailyChartPoint } from './dashboard-utils'

export type RevenueOrdersChartProps = {
  data: readonly DailyChartPoint[]
  isLoading: boolean
  isError: boolean
  onRetry: () => void
}

export function RevenueOrdersChart({ data, isLoading, isError, onRetry }: RevenueOrdersChartProps) {
  const theme = useSelector(uiStore.theme)
  const isDark = theme === 'dark'

  const hasAnyOrders = useMemo(() => data.some((point) => point.orderCount > 0), [data])

  const option = useMemo<DashboardChartOption>(() => {
    const labelColor = isDark ? '#b9bfb4' : '#454745'
    const splitLineColor = isDark ? 'rgba(185, 191, 180, 0.14)' : 'rgba(14, 15, 12, 0.08)'
    const barColor = isDark ? '#9fe870' : '#163300'
    const tooltipBg = isDark ? '#171c13' : '#ffffff'
    const tooltipBorder = isDark ? '#636c5d' : 'rgba(14, 15, 12, 0.14)'
    const tooltipText = isDark ? '#f5f7f2' : '#0e0f0c'

    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        textStyle: { color: tooltipText, fontSize: 13 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params]
          const first = list[0] as { dataIndex?: number } | undefined
          const idx = typeof first?.dataIndex === 'number' ? first.dataIndex : -1
          const point = idx >= 0 ? data[idx] : undefined
          if (!point) return ''
          return [
            `<strong>${point.label}</strong>`,
            `Omzet: ${formatCurrency(point.revenue)}`,
            `Pesanan: ${point.orderCount} order`,
          ].join('<br/>')
        },
      },
      grid: {
        top: 16,
        right: 12,
        bottom: 28,
        left: 12,
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: data.map((point) => point.label),
        axisLine: { lineStyle: { color: splitLineColor } },
        axisTick: { show: false },
        axisLabel: { color: labelColor, fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: splitLineColor } },
        axisLabel: {
          color: labelColor,
          fontSize: 12,
          formatter: (val: number) => {
            if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}jt`
            if (val >= 1_000) return `${Math.round(val / 1_000)}rb`
            return String(val)
          },
        },
      },
      series: [
        {
          name: 'Omzet Harian',
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: {
            color: barColor,
            borderRadius: [6, 6, 0, 0],
          },
          data: data.map((point) => point.revenue),
        },
      ],
    }
  }, [data, isDark])

  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader>
        <CardTitle>Omzet & Pesanan Harian</CardTitle>
        <CardDescription>Pergerakan omzet berdasarkan tanggal pesanan masuk.</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 pt-4">
        {isLoading ? (
          <Skeleton className="h-64 w-full rounded-2xl sm:h-72" />
        ) : isError ? (
          <ErrorState
            title="Grafik omzet gagal dimuat"
            description="Periksa sambungan lalu coba lagi."
            onRetry={onRetry}
          />
        ) : !hasAnyOrders ? (
          <EmptyState
            icon={BarChart3Icon}
            title="Belum ada pesanan di periode ini"
            description="Pesanan baru dari kasir akan langsung membentuk grafik harian di sini."
            className="h-64 border-dashed sm:h-72"
          />
        ) : (
          <EChartsCanvas
            option={option}
            ariaLabel="Grafik batang omzet dan pesanan harian"
            className="h-64 sm:h-72"
          />
        )}
      </CardContent>
    </Card>
  )
}
