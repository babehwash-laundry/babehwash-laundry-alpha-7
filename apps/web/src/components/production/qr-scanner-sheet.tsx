import { CameraOffIcon, LoaderCircleIcon, QrCodeIcon, RefreshCwIcon } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ResponsiveModal } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ApiClientRequestError } from '@/services/http'
import {
  extractProductionCode,
  fetchProductionOrderLookup,
  type ProductionOrderDTO,
} from './production-api'

type BarcodeDetectorResult = { rawValue?: string }

type BarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<BarcodeDetectorResult[]>
}

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorInstance

export type QrScannerSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onOrderLoaded: (order: ProductionOrderDTO) => void
}

/**
 * Workshop QR label scanner (`ResponsiveModal`: bottom sheet on phone, dialog on desktop)
 * using browser `BarcodeDetector` with manual order number / QR code lookup fallback.
 */
export function QrScannerSheet({ open, onOpenChange, onOrderLoaded }: QrScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const onOrderLoadedRef = useRef(onOrderLoaded)
  const onOpenChangeRef = useRef(onOpenChange)

  useEffect(() => {
    onOrderLoadedRef.current = onOrderLoaded
    onOpenChangeRef.current = onOpenChange
  }, [onOrderLoaded, onOpenChange])

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'unavailable'>(
    'idle',
  )
  const [cameraMessage, setCameraMessage] = useState<string | null>(null)
  const [scanAttempt, setScanAttempt] = useState(0)
  const [manualCode, setManualCode] = useState('')
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [isLookingUp, setIsLookingUp] = useState(false)

  const closeSheet = () => {
    setCameraState('idle')
    setCameraMessage(null)
    setLookupError(null)
    setIsLookingUp(false)
    onOpenChange(false)
  }

  const resolveCode = async (rawCode: string): Promise<boolean> => {
    const code = extractProductionCode(rawCode)
    if (!code) {
      setLookupError('Masukkan nomor order atau pindai QR label yang valid.')
      return false
    }

    setLookupError(null)
    setIsLookingUp(true)
    try {
      const order = await fetchProductionOrderLookup(code)
      setManualCode('')
      setIsLookingUp(false)
      onOrderLoadedRef.current(order)
      onOpenChangeRef.current(false)
      return true
    } catch (error) {
      setIsLookingUp(false)
      if (error instanceof ApiClientRequestError && error.status === 404) {
        setLookupError(`Pesanan "${code}" tidak ditemukan pada outlet aktif.`)
      } else {
        setLookupError(
          error instanceof Error ? error.message : 'Gagal memuat pesanan. Coba lagi sebentar.',
        )
      }
      return false
    }
  }

  useEffect(() => {
    if (!open) return

    let cancelled = false
    let stream: MediaStream | null = null
    let scanTimer: number | null = null
    let resolvingScan = false

    const stopTracks = () => {
      if (scanTimer !== null) {
        window.clearTimeout(scanTimer)
        scanTimer = null
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
        stream = null
      }
    }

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
          'Pemindai QR kamera belum didukung di peramban ini. Masukkan nomor order di bawah.',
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
          stopTracks()
          return
        }

        const videoEl = videoRef.current
        if (!videoEl) {
          stopTracks()
          return
        }

        videoEl.srcObject = stream
        await videoEl.play()

        if (cancelled) {
          stopTracks()
          return
        }

        setCameraState('active')
        const detector = new Detector({ formats: ['qr_code'] })

        const scanLoop = async () => {
          if (cancelled || resolvingScan || !videoRef.current) return
          try {
            if (videoRef.current.readyState >= 2) {
              const detectedList = await detector.detect(videoRef.current)
              for (const item of detectedList) {
                if (!item.rawValue) continue
                const parsed = extractProductionCode(item.rawValue)
                if (!parsed) continue

                resolvingScan = true
                stopTracks()
                setCameraState('idle')
                setManualCode(parsed)
                const ok = await resolveCode(parsed)
                if (!ok && !cancelled) {
                  setCameraState('unavailable')
                  setCameraMessage('Label QR terbaca, tetapi pesanan tidak ditemukan.')
                }
                return
              }
            }
          } catch {
            // Ignore transient frame decode failures while scanning.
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
            'Izin kamera ditolak atau kamera sedang dipakai. Ketik nomor order secara manual.',
          )
        }
      }
    }

    void startScanner()

    return () => {
      cancelled = true
      stopTracks()
    }
  }, [open, scanAttempt])

  const handleManualSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void resolveCode(manualCode)
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeSheet()
        else onOpenChange(true)
      }}
      title="Scan QR Label"
      description="Arahkan kamera ke label QR cucian atau ketik nomor order."
      footer={
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full sm:w-auto"
          onClick={closeSheet}
        >
          Tutup
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="relative aspect-4/3 w-full overflow-hidden rounded-2xl border border-border bg-muted">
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
                {isLookingUp ? (
                  <LoaderCircleIcon className="size-5 animate-spin" aria-hidden="true" />
                ) : cameraState === 'unavailable' ? (
                  <CameraOffIcon className="size-5" aria-hidden="true" />
                ) : (
                  <QrCodeIcon className="size-5" aria-hidden="true" />
                )}
              </div>
              <p className="max-w-xs text-sm leading-relaxed font-medium text-muted-foreground">
                {isLookingUp
                  ? 'Membuka data pesanan…'
                  : (cameraMessage ?? 'Menyiapkan kamera pemindai…')}
              </p>
              {cameraState === 'unavailable' && !isLookingUp ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={() => {
                    setLookupError(null)
                    setScanAttempt((prev) => prev + 1)
                  }}
                >
                  <RefreshCwIcon className="size-4" aria-hidden="true" />
                  Coba kamera lagi
                </Button>
              ) : null}
            </div>
          )}
        </div>

        <FormErrorAlert message={lookupError} />

        <form noValidate onSubmit={handleManualSubmit} className="space-y-3">
          <FormField label="Nomor order atau kode QR" htmlFor="workshop-manual-code">
            <Input
              id="workshop-manual-code"
              name="orderCode"
              value={manualCode}
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="Contoh: BW-MAIN-20261201-0001"
              className="h-11 text-base"
              disabled={isLookingUp}
              onChange={(event) => {
                setManualCode(event.target.value)
                if (lookupError) setLookupError(null)
              }}
            />
          </FormField>
          <Button type="submit" className="h-11 w-full" loading={isLookingUp}>
            {isLookingUp ? 'Mencari pesanan…' : 'Buka checklist pesanan'}
          </Button>
        </form>
      </div>
    </ResponsiveModal>
  )
}
