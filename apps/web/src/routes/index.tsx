import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { QrCodeIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { extractOrderNumber } from '@/components/public/order-tracking-api'
import { PublicPageShell } from '@/components/public/public-shell'
import { QrScannerSheet } from '@/components/public/qr-scanner-sheet'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

const SERVICE_HIGHLIGHTS = [
  {
    title: 'Tahap produksi tercatat',
    description: 'Pantau proses dari sortir, cuci, setrika, hingga siap di rak penyimpanan.',
  },
  {
    title: 'Nota dan tautan via WhatsApp',
    description: 'Pelanggan menerima rincian biaya, status pembayaran, dan tautan lacak.',
  },
  {
    title: 'Jadwal antar-jemput jelas',
    description: 'Status penjemputan dan pengantaran kurir diperbarui langsung oleh outlet.',
  },
] as const

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'BabehWash Laundry - Lacak Status Cucian' },
      {
        name: 'description',
        content: 'Lacak status cucian BabehWash Laundry lewat nomor order atau kode QR struk.',
      },
    ],
  }),
  component: PublicLandingPage,
})

function PublicLandingPage() {
  const navigate = useNavigate()
  const [orderNumber, setOrderNumber] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)

  function goToTracking(targetOrderNumber: string) {
    void navigate({
      to: '/track/$orderNumber',
      params: { orderNumber: targetOrderNumber },
    })
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const extracted = extractOrderNumber(orderNumber)
    if (!extracted) {
      setFieldError('Masukkan nomor order dari struk atau label cucian.')
      return
    }
    setFieldError(null)
    goToTracking(extracted)
  }

  return (
    <PublicPageShell currentRoute="home">
      <div className="space-y-7">
        <section aria-labelledby="landing-hero-title" className="space-y-4">
          <div className="space-y-2">
            <h1
              id="landing-hero-title"
              className="font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl"
            >
              Pantau cucian Anda langsung dari struk.
            </h1>
            <p className="text-base leading-6 text-muted-foreground">
              Masukkan nomor order atau pindai kode QR untuk melihat tahap pencucian hingga cucian
              siap diambil.
            </p>
          </div>

          <Card className="p-5 shadow-xs">
            <form noValidate onSubmit={handleSearchSubmit} className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
                  Lacak Laundry
                </h2>
                <p className="text-sm leading-5 text-muted-foreground">
                  Gunakan kode order pada nota WhatsApp atau struk kasir.
                </p>
              </div>

              <FormField
                label="Nomor order"
                htmlFor="landing-order-number"
                error={fieldError ?? undefined}
              >
                <Input
                  id="landing-order-number"
                  name="orderNumber"
                  value={orderNumber}
                  autoComplete="off"
                  placeholder="Contoh: BW-MAIN-20261201-0001"
                  className="h-11 text-base uppercase placeholder:normal-case"
                  onChange={(event) => {
                    setOrderNumber(event.target.value)
                    if (fieldError) setFieldError(null)
                  }}
                />
              </FormField>

              <div className="flex flex-col gap-3">
                <Button type="submit" className="h-11 w-full">
                  Lacak pesanan
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-full"
                  onClick={() => setScannerOpen(true)}
                >
                  <QrCodeIcon className="size-4" aria-hidden="true" />
                  Pindai QR struk
                </Button>
              </div>
            </form>
          </Card>
        </section>

        <section aria-labelledby="highlights-heading" className="space-y-3">
          <h2
            id="highlights-heading"
            className="font-display text-lg font-bold tracking-tight text-foreground"
          >
            Info status di setiap tahap
          </h2>
          <Card className="divide-y divide-border overflow-hidden">
            {SERVICE_HIGHLIGHTS.map((item) => (
              <div key={item.title} className="px-5 py-4">
                <h3 className="text-base leading-6 font-semibold text-foreground">{item.title}</h3>
                <p className="mt-0.5 text-sm leading-5 text-muted-foreground">{item.description}</p>
              </div>
            ))}
          </Card>
        </section>

        <section aria-labelledby="owner-portal-heading">
          <Card className="bg-secondary/45 p-5">
            <h2
              id="owner-portal-heading"
              className="font-display text-lg font-bold tracking-tight text-foreground"
            >
              Kelola operasional outlet Anda
            </h2>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">
              Daftarkan usaha laundry baru sebagai owner atau masuk dengan akun kasir, produksi, dan
              kurir.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <Link
                to="/register"
                className={cn(buttonVariants({ variant: 'secondary' }), 'h-11 w-full')}
              >
                Daftarkan outlet baru
              </Link>
              <Link
                to="/login"
                className={cn(buttonVariants({ variant: 'outline' }), 'h-11 w-full')}
              >
                Masuk ke akun staf
              </Link>
            </div>
          </Card>
        </section>
      </div>

      <QrScannerSheet open={scannerOpen} onOpenChange={setScannerOpen} onDetected={goToTracking} />
    </PublicPageShell>
  )
}
