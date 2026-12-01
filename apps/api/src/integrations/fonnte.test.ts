import { describe, expect, it, vi } from 'vitest'
import {
  buildOrderTrackingLink,
  formatOrderReceiptMessage,
  normalizeIndonesianPhone,
  resolveFonnteToken,
  sendFonnteMessage,
} from './fonnte'

describe('integrations/fonnte', () => {
  describe('normalizeIndonesianPhone', () => {
    it('normalizes common Indonesian phone formats into 628... format', () => {
      expect(normalizeIndonesianPhone('081234567890')).toBe('6281234567890')
      expect(normalizeIndonesianPhone('0812-3456-7890')).toBe('6281234567890')
      expect(normalizeIndonesianPhone('+62 812 3456 7890')).toBe('6281234567890')
      expect(normalizeIndonesianPhone('6281234567890')).toBe('6281234567890')
      expect(normalizeIndonesianPhone('62081234567890')).toBe('6281234567890')
      expect(normalizeIndonesianPhone('81234567890')).toBe('6281234567890')
      expect(normalizeIndonesianPhone('(0813) 7788-9900')).toBe('6281377889900')
    })

    it('rejects empty, non-numeric, or too-short phone inputs', () => {
      expect(normalizeIndonesianPhone('')).toBeNull()
      expect(normalizeIndonesianPhone('   ')).toBeNull()
      expect(normalizeIndonesianPhone('0812abc3456')).toBeNull()
      expect(normalizeIndonesianPhone('08123')).toBeNull()
      expect(normalizeIndonesianPhone('+14155552671')).toBeNull()
    })
  })

  describe('resolveFonnteToken', () => {
    it('prefers per-outlet token override over global fallback token', () => {
      expect(resolveFonnteToken(' outlet-token ', 'global-token')).toBe('outlet-token')
      expect(resolveFonnteToken('', ' global-token ')).toBe('global-token')
      expect(resolveFonnteToken(null, 'global-token')).toBe('global-token')
      expect(resolveFonnteToken(undefined, undefined)).toBeNull()
    })
  })

  describe('formatOrderReceiptMessage', () => {
    it('formats a complete Indonesian WhatsApp receipt with tracking link', () => {
      const receipt = formatOrderReceiptMessage({
        outletName: 'BabehWash Kemang',
        outletAddress: 'Jl. Kemang Raya No. 12',
        outletPhone: '081299988877',
        orderNumber: 'BW-KMG-20261201-001',
        customerName: 'Budi Santoso',
        items: [
          {
            serviceName: 'Cuci Komplit Reguler',
            quantity: 3.5,
            unit: 'kg',
            subtotal: 28000,
            fragranceName: 'Sakura',
          },
          {
            serviceName: 'Dry Clean Jas',
            quantity: 1,
            unit: 'pcs',
            subtotal: 35000,
            notes: 'Hati-hati kancing',
          },
        ],
        subtotalAmount: 63000,
        discountAmount: 5000,
        totalAmount: 58000,
        paidAmount: 30000,
        paymentStatus: 'partial',
        publicAppUrl: 'https://babehwash.example.com/',
      })

      expect(receipt).toContain('*BabehWash Kemang*')
      expect(receipt).toContain('No. Order: *BW-KMG-20261201-001*')
      expect(receipt).toContain('Pelanggan: Budi Santoso')
      expect(receipt).toContain('Cuci Komplit Reguler (3.5 kg) [Parfum: Sakura] — Rp 28.000')
      expect(receipt).toContain('Dry Clean Jas (1 pcs) — Rp 35.000')
      expect(receipt).toContain('Catatan: Hati-hati kancing')
      expect(receipt).toContain('Subtotal: Rp 63.000')
      expect(receipt).toContain('Diskon: -Rp 5.000')
      expect(receipt).toContain('*Total: Rp 58.000*')
      expect(receipt).toContain('Dibayar: Rp 30.000')
      expect(receipt).toContain('Sisa Tagihan: Rp 28.000')
      expect(receipt).toContain('Status Pembayaran: *DP / Sebagian*')
      expect(receipt).toContain('https://babehwash.example.com/track/BW-KMG-20261201-001')
    })

    it('falls back to relative /track/<orderNumber> when publicAppUrl is absent', () => {
      expect(buildOrderTrackingLink('BW-001')).toBe('/track/BW-001')

      const receipt = formatOrderReceiptMessage({
        outletName: 'BabehWash Pusat',
        orderNumber: 'BW-001',
        customerName: 'Siti',
        items: [{ serviceName: 'Cuci Lipat', quantity: 2, unit: 'kg', subtotal: 14000 }],
        totalAmount: 14000,
        paymentStatus: 'paid',
      })

      expect(receipt).toContain('Status Pembayaran: *Lunas*')
      expect(receipt).toContain('/track/BW-001')
    })
  })

  describe('sendFonnteMessage', () => {
    it('sends normalized Indonesian target and returns structured success result', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: true,
            id: ['msg-12345'],
            detail: 'success! message in queue',
            target: ['6281234567890'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

      const result = await sendFonnteMessage({
        token: 'outlet-secret-token',
        fallbackToken: 'global-fallback-token',
        target: '0812-3456-7890',
        message: 'Halo Budi, cucian Anda sedang diproses.',
        fetchImpl: fetchMock,
      })

      expect(result).toEqual({
        ok: true,
        target: '6281234567890',
        statusCode: 200,
        messageId: 'msg-12345',
        detail: 'success! message in queue',
        raw: {
          status: true,
          id: ['msg-12345'],
          detail: 'success! message in queue',
          target: ['6281234567890'],
        },
      })

      expect(fetchMock).toHaveBeenCalledTimes(1)
      const [url, init] = fetchMock.mock.calls[0]!
      expect(url).toBe('https://api.fonnte.com/send')
      expect(init?.method).toBe('POST')
      expect(init?.headers).toEqual({
        Authorization: 'outlet-secret-token',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      })
      expect(JSON.parse(String(init?.body))).toEqual({
        target: '6281234567890',
        message: 'Halo Budi, cucian Anda sedang diproses.',
        countryCode: '62',
      })
    })

    it('uses global fallback token when per-outlet token is omitted', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ status: true, id: 'msg-999' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )

      const result = await sendFonnteMessage({
        token: null,
        fallbackToken: 'global-fallback-token',
        target: '+62 813 1122 3344',
        message: 'Pesanan siap diambil.',
        fetchImpl: fetchMock,
      })

      expect(result.ok).toBe(true)
      const [, init] = fetchMock.mock.calls[0]!
      expect((init?.headers as Record<string, string> | undefined)?.Authorization).toBe(
        'global-fallback-token',
      )
    })

    it('returns invalid_token error when Fonnte rejects the token', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ status: false, reason: 'invalid token' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ status: false, detail: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
        )

      const first = await sendFonnteMessage({
        token: 'bad-token',
        target: '081234567890',
        message: 'Test',
        fetchImpl: fetchMock,
      })
      expect(first).toMatchObject({
        ok: false,
        target: '6281234567890',
        statusCode: 200,
        errorCode: 'invalid_token',
        errorMessage: 'invalid token',
      })

      const second = await sendFonnteMessage({
        token: 'bad-token-2',
        target: '081234567890',
        message: 'Test',
        fetchImpl: fetchMock,
      })
      expect(second).toMatchObject({
        ok: false,
        statusCode: 401,
        errorCode: 'invalid_token',
      })
    })

    it('returns network_error when fetch fails', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'))

      const result = await sendFonnteMessage({
        token: 'valid-token',
        target: '081234567890',
        message: 'Test network failure',
        fetchImpl: fetchMock,
      })

      expect(result).toEqual({
        ok: false,
        target: '6281234567890',
        statusCode: null,
        errorCode: 'network_error',
        errorMessage: 'fetch failed',
      })
    })

    it('returns timeout error when request exceeds timeoutMs', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockImplementation((_url, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted')
            err.name = 'AbortError'
            reject(err)
          })
        })
      })

      const result = await sendFonnteMessage({
        token: 'valid-token',
        target: '081234567890',
        message: 'Test timeout',
        timeoutMs: 15,
        fetchImpl: fetchMock,
      })

      expect(result).toMatchObject({
        ok: false,
        target: '6281234567890',
        statusCode: null,
        errorCode: 'timeout',
      })
    })

    it('validates token, target, and message before calling fetch', async () => {
      const fetchMock = vi.fn<typeof fetch>()

      const missingToken = await sendFonnteMessage({
        token: '',
        target: '081234567890',
        message: 'Halo',
        fetchImpl: fetchMock,
      })
      expect(missingToken.ok).toBe(false)
      if (!missingToken.ok) expect(missingToken.errorCode).toBe('missing_token')

      const invalidTarget = await sendFonnteMessage({
        token: 'valid-token',
        target: 'not-a-phone',
        message: 'Halo',
        fetchImpl: fetchMock,
      })
      expect(invalidTarget.ok).toBe(false)
      if (!invalidTarget.ok) expect(invalidTarget.errorCode).toBe('invalid_target')

      const emptyMsg = await sendFonnteMessage({
        token: 'valid-token',
        target: '081234567890',
        message: '   ',
        fetchImpl: fetchMock,
      })
      expect(emptyMsg.ok).toBe(false)
      if (!emptyMsg.ok) expect(emptyMsg.errorCode).toBe('empty_message')

      expect(fetchMock).not.toHaveBeenCalled()
    })
  })
})
