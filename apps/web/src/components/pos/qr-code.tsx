import { useMemo } from 'react'
import { cn } from '@/lib/utils'

/**
 * Pure TypeScript QR Code Model 2 (Byte mode, ECC Level M) generator.
 * Supports payloads up to ~180 UTF-8 bytes (Versions 1..10) with zero external dependencies.
 */

type EccSpec = {
  totalCodewords: number
  ecCodewordsPerBlock: number
  blocksGroup1: number
  dataCodewordsGroup1: number
  blocksGroup2: number
  dataCodewordsGroup2: number
}

// Level M capacity & RS block specs for Versions 1..10 (ISO/IEC 18004 Table 9)
const VERSION_SPECS: readonly EccSpec[] = [
  {
    totalCodewords: 26,
    ecCodewordsPerBlock: 10,
    blocksGroup1: 1,
    dataCodewordsGroup1: 16,
    blocksGroup2: 0,
    dataCodewordsGroup2: 0,
  }, // v1
  {
    totalCodewords: 44,
    ecCodewordsPerBlock: 16,
    blocksGroup1: 1,
    dataCodewordsGroup1: 28,
    blocksGroup2: 0,
    dataCodewordsGroup2: 0,
  }, // v2
  {
    totalCodewords: 70,
    ecCodewordsPerBlock: 26,
    blocksGroup1: 1,
    dataCodewordsGroup1: 44,
    blocksGroup2: 0,
    dataCodewordsGroup2: 0,
  }, // v3
  {
    totalCodewords: 100,
    ecCodewordsPerBlock: 18,
    blocksGroup1: 2,
    dataCodewordsGroup1: 32,
    blocksGroup2: 0,
    dataCodewordsGroup2: 0,
  }, // v4
  {
    totalCodewords: 134,
    ecCodewordsPerBlock: 24,
    blocksGroup1: 2,
    dataCodewordsGroup1: 43,
    blocksGroup2: 0,
    dataCodewordsGroup2: 0,
  }, // v5
  {
    totalCodewords: 172,
    ecCodewordsPerBlock: 16,
    blocksGroup1: 4,
    dataCodewordsGroup1: 27,
    blocksGroup2: 0,
    dataCodewordsGroup2: 0,
  }, // v6
  {
    totalCodewords: 196,
    ecCodewordsPerBlock: 18,
    blocksGroup1: 4,
    dataCodewordsGroup1: 31,
    blocksGroup2: 0,
    dataCodewordsGroup2: 0,
  }, // v7
  {
    totalCodewords: 242,
    ecCodewordsPerBlock: 22,
    blocksGroup1: 2,
    dataCodewordsGroup1: 38,
    blocksGroup2: 2,
    dataCodewordsGroup2: 39,
  }, // v8
  {
    totalCodewords: 292,
    ecCodewordsPerBlock: 22,
    blocksGroup1: 3,
    dataCodewordsGroup1: 36,
    blocksGroup2: 2,
    dataCodewordsGroup2: 37,
  }, // v9
  {
    totalCodewords: 346,
    ecCodewordsPerBlock: 26,
    blocksGroup1: 4,
    dataCodewordsGroup1: 43,
    blocksGroup2: 1,
    dataCodewordsGroup2: 44,
  }, // v10
]

const ALIGNMENT_CENTERS: readonly (readonly number[])[] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
]

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let val = 1
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = val
    GF_LOG[val] = i
    val <<= 1
    if (val & 0x100) val ^= 0x11d
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[i]!
    for (let j = 0; j < poly.length; j += 1) {
      const coef = poly[j]!
      next[j] = (next[j] ?? 0) ^ coef
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(coef, factor)
    }
    poly = next
  }
  return poly
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount)
  const buffer = new Uint8Array(data.length + ecCount)
  buffer.set(data, 0)
  for (let i = 0; i < data.length; i += 1) {
    const coef = buffer[i]!
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        buffer[i + j] = (buffer[i + j] ?? 0) ^ gfMul(gen[j]!, coef)
      }
    }
  }
  return buffer.slice(data.length)
}

function pickVersion(byteLength: number): number {
  for (let idx = 0; idx < VERSION_SPECS.length; idx += 1) {
    const spec = VERSION_SPECS[idx]!
    const version = idx + 1
    const totalData =
      spec.blocksGroup1 * spec.dataCodewordsGroup1 + spec.blocksGroup2 * spec.dataCodewordsGroup2
    const charCountBits = version >= 10 ? 16 : 8
    const headerBits = 4 + charCountBits
    const availableBytes = Math.floor((totalData * 8 - headerBits) / 8)
    if (byteLength <= availableBytes) return version
  }
  return 10
}

function buildCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const spec = VERSION_SPECS[version - 1]!
  const totalData =
    spec.blocksGroup1 * spec.dataCodewordsGroup1 + spec.blocksGroup2 * spec.dataCodewordsGroup2
  const charCountBits = version >= 10 ? 16 : 8
  const maxBytes = Math.floor((totalData * 8 - 4 - charCountBits) / 8)
  const payload = bytes.slice(0, maxBytes)

  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1)
    }
  }

  // Byte mode indicator (0100)
  pushBits(0b0100, 4)
  pushBits(payload.length, charCountBits)
  for (const byte of payload) {
    pushBits(byte, 8)
  }
  // Terminator (up to 4 zeros)
  const remainingBits = totalData * 8 - bits.length
  const terminatorLen = Math.min(4, Math.max(0, remainingBits))
  pushBits(0, terminatorLen)
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0)

  const dataBytes = new Uint8Array(totalData)
  for (let i = 0; i < bits.length / 8; i += 1) {
    let b = 0
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | bits[i * 8 + j]!
    }
    dataBytes[i] = b
  }

  // Pad codewords 0xEC, 0x11
  const pads = [0xec, 0x11]
  for (let i = bits.length / 8, p = 0; i < totalData; i += 1, p += 1) {
    dataBytes[i] = pads[p % 2]!
  }

  // Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (let i = 0; i < spec.blocksGroup1; i += 1) {
    const block = dataBytes.slice(offset, offset + spec.dataCodewordsGroup1)
    offset += spec.dataCodewordsGroup1
    dataBlocks.push(block)
    ecBlocks.push(rsEncode(block, spec.ecCodewordsPerBlock))
  }
  for (let i = 0; i < spec.blocksGroup2; i += 1) {
    const block = dataBytes.slice(offset, offset + spec.dataCodewordsGroup2)
    offset += spec.dataCodewordsGroup2
    dataBlocks.push(block)
    ecBlocks.push(rsEncode(block, spec.ecCodewordsPerBlock))
  }

  const out: number[] = []
  const maxDataLen = Math.max(spec.dataCodewordsGroup1, spec.dataCodewordsGroup2)
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) out.push(block[i]!)
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i += 1) {
    for (const ec of ecBlocks) {
      if (i < ec.length) out.push(ec[i]!)
    }
  }
  return new Uint8Array(out)
}

function bchFormatBits(maskPattern: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | (maskPattern & 0b111)
  let rem = data << 10
  const gen = 0x537
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >> i) & 1) {
      rem ^= gen << (i - 10)
    }
  }
  return ((data << 10) | rem) ^ 0x5412
}

function bchVersionBits(version: number): number {
  let rem = version << 12
  const gen = 0x1f25
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >> i) & 1) {
      rem ^= gen << (i - 12)
    }
  }
  return (version << 12) | rem
}

function maskCondition(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0
    case 1:
      return row % 2 === 0
    case 2:
      return col % 3 === 0
    case 3:
      return (row + col) % 3 === 0
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0
  }
}

function penaltyScore(grid: boolean[][]): number {
  const size = grid.length
  let score = 0

  // Rule 1: 5+ consecutive same-color modules
  for (let r = 0; r < size; r += 1) {
    let runRow = 1
    let runCol = 1
    for (let c = 1; c < size; c += 1) {
      if (grid[r]![c] === grid[r]![c - 1]) {
        runRow += 1
      } else {
        if (runRow >= 5) score += 3 + (runRow - 5)
        runRow = 1
      }
      if (grid[c]![r] === grid[c - 1]![r]) {
        runCol += 1
      } else {
        if (runCol >= 5) score += 3 + (runCol - 5)
        runCol = 1
      }
    }
    if (runRow >= 5) score += 3 + (runRow - 5)
    if (runCol >= 5) score += 3 + (runCol - 5)
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const val = grid[r]![c]
      if (val === grid[r]![c + 1] && val === grid[r + 1]![c] && val === grid[r + 1]![c + 1]) {
        score += 3
      }
    }
  }

  // Rule 4: dark ratio
  let dark = 0
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (grid[r]![c]) dark += 1
    }
  }
  const pct = (dark * 100) / (size * size)
  const k = Math.floor(Math.abs(pct - 50) / 5)
  score += k * 10

  return score
}

/** Encodes a UTF-8 string into a QR Code boolean matrix (true = dark module). */
export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text || 'BW')
  const version = pickVersion(bytes.length)
  const size = version * 4 + 17
  const codewords = buildCodewords(bytes, version)

  const baseGrid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const reserved: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))

  const setModule = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return
    baseGrid[r]![c] = dark
    reserved[r]![c] = true
  }

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = top + r
        const cc = left + c
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6
        const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4
        setModule(rr, cc, inOuter && (onBorder || inCenter))
      }
    }
  }

  placeFinder(0, 0)
  placeFinder(0, size - 7)
  placeFinder(size - 7, 0)

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version - 1] ?? []
  for (const rCenter of centers) {
    for (const cCenter of centers) {
      if (reserved[rCenter]?.[cCenter]) continue
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const isEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2
          const isCenter = dr === 0 && dc === 0
          setModule(rCenter + dr, cCenter + dc, isEdge || isCenter)
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0
    if (!reserved[6]![i]) setModule(6, i, dark)
    if (!reserved[i]![6]) setModule(i, 6, dark)
  }

  // Dark module
  setModule(size - 8, 8, true)

  // Reserve format info areas
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      reserved[8]![i] = true
      reserved[i]![8] = true
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8]![size - 1 - i] = true
    if (i < 7) reserved[size - 1 - i]![8] = true
  }

  // Version info for v >= 7
  if (version >= 7) {
    const vBits = bchVersionBits(version)
    for (let i = 0; i < 18; i += 1) {
      const dark = ((vBits >> i) & 1) === 1
      const r = Math.floor(i / 3)
      const c = size - 11 + (i % 3)
      setModule(r, c, dark)
      setModule(c, r, dark)
    }
  }

  // Place data bits in zigzag
  const bitStream: number[] = []
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b -= 1) {
      bitStream.push((cw >> b) & 1)
    }
  }

  let bitIdx = 0
  let upward = true
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc
        if (reserved[row]![c]) continue
        const bit = bitIdx < bitStream.length ? bitStream[bitIdx]! : 0
        bitIdx += 1
        baseGrid[row]![c] = bit === 1
      }
    }
    upward = !upward
  }

  // Try all 8 masks & pick lowest penalty
  let bestGrid = baseGrid
  let bestScore = Number.POSITIVE_INFINITY

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseGrid.map((row, r) =>
      row.map((val, c) => (reserved[r]![c] ? val : maskCondition(mask, r, c) ? !val : val)),
    )

    const fmt = bchFormatBits(mask)
    for (let i = 0; i < 15; i += 1) {
      const dark = ((fmt >> i) & 1) === 1
      // Horizontal
      if (i < 6) candidate[8]![i] = dark
      else if (i < 8) candidate[8]![i + 1] = dark
      else candidate[8]![size - 15 + i] = dark

      // Vertical
      if (i < 7) candidate[size - 1 - i]![8] = dark
      else if (i === 7) candidate[8]![8] = dark
      else if (i === 8) candidate[7]![8] = dark
      else candidate[14 - i]![8] = dark
    }

    const score = penaltyScore(candidate)
    if (score < bestScore) {
      bestScore = score
      bestGrid = candidate
    }
  }

  return bestGrid
}

/** Builds a clean SVG path string for all dark QR modules (with 2-module quiet zone). */
export function qrMatrixToSvgPath(matrix: boolean[][]): {
  viewBoxSize: number
  path: string
} {
  const n = matrix.length
  const quiet = 2
  const viewBoxSize = n + quiet * 2
  const parts: string[] = []
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r]![c]) {
        parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`)
      }
    }
  }
  return { viewBoxSize, path: parts.join('') }
}

/** Renders a self-contained SVG markup string (used for print fallback windows). */
export function qrCodeToSvgMarkup(value: string, pixelSize = 132): string {
  const matrix = encodeQrMatrix(value)
  const { viewBoxSize, path } = qrMatrixToSvgPath(matrix)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" shape-rendering="crispEdges"><rect width="${viewBoxSize}" height="${viewBoxSize}" fill="#ffffff"/><path d="${path}" fill="#000000"/></svg>`
}

export type QrCodeSvgProps = {
  value: string
  size?: number
  className?: string
  label?: string
}

export function QrCodeSvg({ value, size = 144, className, label }: QrCodeSvgProps) {
  const { viewBoxSize, path } = useMemo(() => {
    const matrix = encodeQrMatrix(value)
    return qrMatrixToSvgPath(matrix)
  }, [value])

  return (
    <svg
      role="img"
      aria-label={label ?? `Kode QR ${value}`}
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      shapeRendering="crispEdges"
      className={cn('rounded-xl border border-border bg-white p-1.5', className)}
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#ffffff" />
      <path d={path} fill="#0f172a" />
    </svg>
  )
}
