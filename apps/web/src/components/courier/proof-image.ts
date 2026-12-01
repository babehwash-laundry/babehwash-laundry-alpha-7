const MAX_DIMENSION = 1600
const WEBP_QUALITY = 0.82

/**
 * Downscales and converts a captured camera image to WebP in the browser when canvas is available,
 * keeping mobile uploads compact while falling back to the original file if conversion fails.
 */
export async function prepareCourierProofFile(file: File): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file
  if (file.type === 'image/webp' && file.size <= 1_500_000) return file

  try {
    const bitmap = await loadImageElement(file)
    const ratio = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * ratio))
    const height = Math.max(1, Math.round(bitmap.height * ratio))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, width, height)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((out) => resolve(out), 'image/webp', WEBP_QUALITY),
    )
    if (!blob || blob.size === 0) return file
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'bukti-kurir'
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
  } catch {
    return file
  }
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Gagal membaca gambar'))
    }
    img.src = objectUrl
  })
}
