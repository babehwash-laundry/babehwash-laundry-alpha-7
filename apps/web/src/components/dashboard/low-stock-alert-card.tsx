import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, CheckCircle2Icon, PackageOpenIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/ui/states'
import { useLaundryInventoryList } from '@/hooks/api/useLaundryResources'

export function LowStockAlertCard({ canManageCoreData }: { canManageCoreData: boolean }) {
  const inventoryQuery = useLaundryInventoryList({ limit: 100 })

  const lowStockItems = useMemo(() => {
    const items = inventoryQuery.data?.items ?? []
    return items
      .filter((item) => item.stock <= item.minStock)
      .sort((a, b) => a.stock - a.minStock - (b.stock - b.minStock))
      .slice(0, 5)
  }, [inventoryQuery.data?.items])

  const totalItems = inventoryQuery.data?.items.length ?? 0

  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle>Peringatan Stok Bahan</CardTitle>
          <CardDescription>Bahan baku di bawah atau mendekati batas minimum.</CardDescription>
        </div>
        {canManageCoreData ? (
          <Button asChild variant="outline" size="sm" className="min-h-10 shrink-0">
            <Link to={'/app/core-data' as '/app'}>
              Data Inti
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </CardHeader>

      <CardContent className="flex-1 pt-4">
        {inventoryQuery.isPending ? (
          <div
            className="space-y-2.5"
            role="status"
            aria-label="Memuat stok bahan"
            aria-busy="true"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5"
              >
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32 rounded-lg" />
                  <Skeleton className="h-3.5 w-24 rounded-lg" />
                </div>
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
            ))}
          </div>
        ) : inventoryQuery.isError ? (
          <ErrorState
            title="Data stok gagal dimuat"
            description="Periksa sambungan lalu coba lagi."
            onRetry={() => void inventoryQuery.refetch()}
          />
        ) : totalItems === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-4 py-8 text-center">
            <PackageOpenIcon className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">Belum ada item inventaris</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Tambahkan deterjen, parfum, dan plastik di Data Inti.
            </p>
          </div>
        ) : lowStockItems.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-[#054d28]/20 bg-income-soft/60 px-4 py-4 text-[#163300] dark:border-income/30 dark:text-secondary-foreground">
            <CheckCircle2Icon className="size-5 shrink-0 text-income" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold">Semua stok bahan mencukupi</p>
              <p className="text-sm opacity-85">
                {totalItems} bahan terpantau aman di atas batas minimum.
              </p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {lowStockItems.map((item) => {
              const isEmpty = item.stock <= 0
              return (
                <li
                  key={item.id}
                  className="flex min-h-14 items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{item.name}</p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      Sisa {item.stock} {item.unit} (min {item.minStock} {item.unit})
                    </p>
                  </div>
                  <Badge variant={isEmpty ? 'expense' : 'due'} className="shrink-0">
                    {isEmpty ? 'Habis' : 'Menipis'}
                  </Badge>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
