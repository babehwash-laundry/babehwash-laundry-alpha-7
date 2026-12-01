import { CameraOffIcon, QrCodeIcon } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { extractOrderNumber } from '@/components/public/order-tracking-api'

type BarcodeDetectorResult = { rawValue?: string }

type BarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<BarcodeDetectorResult[]>
}

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorInstance

export type QrScannerSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onDetected: (orderNumber: string) => void
}

/**
 * Camera QR scanner modal/sheet with a deterministic manual order-number fallback.
 */
export function QrScannerSheet({ open, onOpenChange, onDetected }: QrScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'unavailable'>(
    'idle',
  )
  const [cameraMessage, setCameraMessage] = useState<string | null>(null)
  const [manualCode, setManualCode] = useState('')
  const [manualError, setManualError] = useState<string | null>(null)

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCameraState('idle')
      setCameraMessage(null)
      setManualError(null)
    }
    onOpenChange(nextOpen)
  }

  useEffect(() => {
    if (!open) return

    let cancelled = false
    let stream: MediaStream | null = null
    let scanTimer: number | null = null

    async function startScanner() {
      await Promise.resolve()
      if (cancelled) return

      if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraState('unavailable')
        setCameraMessage(
          'Perangkat atau peramban tidak mendukung akses kamera. Ketik nomor order secara manual.',
        )
        return
      }

      const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
        .BarcodeDetector

      if (!Detector) {
        setCameraState('unavailable')
        setCameraMessage(
          'Pemindai QR otomatis belum didukung di peramban ini. Masukkan nomor order pada kolom di bawah.',
        )
        return
      }

      setCameraState('starting')
      setCameraMessage(null)

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        const videoEl = videoRef.current
        if (!videoEl) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        videoEl.srcObject = stream
        await videoEl.play()

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        setCameraState('active')
        const detector = new Detector({ formats: ['qr_code'] })

        const scanLoop = async () => {
          if (cancelled || !videoRef.current) return
          try {
            if (videoRef.current.readyState >= 2) {
              const detectedList = await detector.detect(videoRef.current)
              for (const item of detectedList) {
                if (!item.rawValue) continue
                const parsed = extractOrderNumber(item.rawValue)
                if (parsed) {
                  stream?.getTracks().forEach((track) => track.stop())
                  handleDialogOpenChange(false)
                  onDetected(parsed)
                  return
                }
              }
            }
          } catch {
            // Ignore transient frame decode errors and continue scanning.
          }
          if (!cancelled) {
            scanTimer = window.setTimeout(() => {
              void scanLoop()
            }, 220)
          }
        }

        scanTimer = window.setTimeout(() => {
          void scanLoop()
        }, 220)
      } catch {
        if (!cancelled) {
          setCameraState('unavailable')
          setCameraMessage(
            'Izin kamera ditolak atau kamera sedang dipakai aplikasi lain. Ketik nomor order secara manual.',
          )
        }
      }
    }

    void startScanner()

    return () => {
      cancelled = true
      if (scanTimer !== null) {
        window.clearTimeout(scanTimer)
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onDetected])

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const extracted = extractOrderNumber(manualCode)
    if (!extracted) {
      setManualError('Masukkan nomor order atau tempel tautan lacak yang valid.')
      return
    }
    setManualError(null)
    setManualCode('')
    handleDialogOpenChange(false)
    onDetected(extracted)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title="Pindai QR struk"
      description="Arahkan kamera ke kode QR pada struk atau label cucian."
      className="max-w-110 max-sm:mt-auto max-sm:mb-0 max-sm:rounded-t-2xl max-sm:rounded-b-none"
      footer={
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full"
          onClick={() => handleDialogOpenChange(false)}
        >
          Tutup pemindai
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="relative aspect-4/3 w-full overflow-hidden rounded-xl border border-border bg-muted">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={cameraState === 'active' ? 'size-full object-cover' : 'hidden'}
          />
          {cameraState === 'active' ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-primary/90 shadow-[0_0_0_9999px_rgba(14,15,12,0.35)]"
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-2.5 p-5 text-center">
              <div className="flex size-11 items-center justify-center rounded-full bg-card text-muted-foreground shadow-xs">
                {cameraState === 'unavailable' ? (
                  <CameraOffIcon className="size-5" aria-hidden="true" />
                ) : (
                  <QrCodeIcon className="size-5" aria-hidden="true" />
                )}
              </div>
              <p className="text-sm leading-relaxed font-medium text-muted-foreground">
                {cameraMessage ?? 'Menyiapkan kamera pemindai…'}
              </p>
            </div>
          )}
        </div>

        <form noValidate onSubmit={handleManualSubmit} className="space-y-3">
          <FormField
            label="Atau masukkan nomor order"
            htmlFor="qr-manual-order"
            error={manualError ?? undefined}
          >
            <Input
              id="qr-manual-order"
              name="orderNumber"
              value={manualCode}
              autoComplete="off"
              placeholder="Contoh: BW-MAIN-20261201-0001"
              className="h-11 text-base"
              onChange={(event) => {
                setManualCode(event.target.value)
                if (manualError) setManualError(null)
              }}
            />
          </FormField>
          <Button type="submit" className="h-11 w-full">
            Buka status pesanan
          </Button>
        </form>
      </div>
    </Dialog>
  )
}
