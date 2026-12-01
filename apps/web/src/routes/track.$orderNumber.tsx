import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { fetchPublicTracking } from '@/components/public/order-tracking-api'
import { PublicPageShell } from '@/components/public/public-shell'
import { QrScannerSheet } from '@/components/public/qr-scanner-sheet'
import {
  TrackingNotFoundCard,
  TrackingResultView,
  TrackingTimelineSkeleton,
} from '@/components/public/tracking-timeline'
import { ErrorState } from '@/components/ui/states'
import { ApiClientRequestError } from '@/services/http'

export const Route = createFileRoute('/track/$orderNumber')({
  head: ({ params }) => ({
    meta: [
      { title: `Lacak ${params.orderNumber} - BabehWash Laundry` },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: PublicOrderTrackingPage,
})

function PublicOrderTrackingPage() {
  const { orderNumber } = Route.useParams()
  const navigate = useNavigate()
  const [scannerOpen, setScannerOpen] = useState(false)

  const trackingQuery = useQuery({
    queryKey: ['public-track', orderNumber],
    queryFn: () => fetchPublicTracking(orderNumber),
    retry: (failureCount, error) => {
      if (error instanceof ApiClientRequestError && error.status === 404) {
        return false
      }
      return failureCount < 1
    },
  })

  function handleDetectedOrder(nextOrderNumber: string) {
    void navigate({
      to: '/track/$orderNumber',
      params: { orderNumber: nextOrderNumber },
    })
  }

  let content
  if (trackingQuery.isPending) {
    content = <TrackingTimelineSkeleton />
  } else if (trackingQuery.error) {
    const isNotFound =
      trackingQuery.error instanceof ApiClientRequestError && trackingQuery.error.status === 404
    content = isNotFound ? (
      <TrackingNotFoundCard orderNumber={orderNumber} onOpenScanner={() => setScannerOpen(true)} />
    ) : (
      <ErrorState
        title="Status pesanan belum bisa dimuat"
        description={
          trackingQuery.error instanceof Error
            ? trackingQuery.error.message
            : 'Periksa sambungan internet lalu coba lagi.'
        }
        onRetry={() => void trackingQuery.refetch()}
      />
    )
  } else {
    content = (
      <TrackingResultView
        data={trackingQuery.data}
        isRefetching={trackingQuery.isRefetching}
        onRefresh={() => void trackingQuery.refetch()}
        onOpenScanner={() => setScannerOpen(true)}
      />
    )
  }

  return (
    <PublicPageShell currentRoute="track">
      {content}
      <QrScannerSheet
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDetected={handleDetectedOrder}
      />
    </PublicPageShell>
  )
}
