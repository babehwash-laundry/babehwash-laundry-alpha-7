import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { OrdersList } from './orders-list'
import {
  ExtendedDeletionRequestPageSchema,
  ExtendedOrderDetailSchema,
  ExtendedOrderPageSchema,
  extractOrderSummary,
  formatOrderDateTime,
  getRemainingAmount,
  type ExtendedOrderListItem,
} from './orders-types'

describe('orders helpers and schemas', () => {
  it('extracts KPI summary safely from /orders/summary payload', () => {
    const metrics = extractOrderSummary({
      totalOrders: 18,
      totalRevenue: 1_250_000,
      paidRevenue: 900_000,
      unpaidAmount: 350_000,
      statusCounts: {
        received: 2,
        in_production: 4,
        ready: 1,
        ready_for_pickup: 2,
        ready_for_delivery: 1,
        out_for_delivery: 1,
        completed: 5,
        cancelled: 2,
      },
      paymentStatusCounts: {
        unpaid: 3,
        partial: 2,
        paid: 13,
      },
    })

    expect(metrics).toEqual({
      totalOrders: 18,
      totalRevenue: 1_250_000,
      paidRevenue: 900_000,
      unpaidAmount: 350_000,
      unpaidOrdersCount: 5,
      activeOrdersCount: 11,
      completedOrdersCount: 5,
    })
  })

  it('computes remaining payable balance and clamps cancelled orders to 0', () => {
    expect(getRemainingAmount({ total: 50_000, paidAmount: 20_000, status: 'received' })).toBe(
      30_000,
    )
    expect(
      getRemainingAmount({
        total: 50_000,
        totalAmount: 55_000,
        paidAmount: 60_000,
        status: 'completed',
      }),
    ).toBe(0)
    expect(getRemainingAmount({ total: 50_000, paidAmount: 0, status: 'cancelled' })).toBe(0)
  })

  it('formats ISO timestamps in Asia/Jakarta without failing on empty input', () => {
    expect(formatOrderDateTime(null)).toBe('-')
    expect(formatOrderDateTime('2026-12-01T08:30:00.000Z')).toContain('15.30')
  })

  it('parses extended order list, order detail, and deletion request payloads', () => {
    const orderPage = ExtendedOrderPageSchema.parse({
      items: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          outletId: '22222222-2222-4222-8222-222222222222',
          customerId: '33333333-3333-4333-8333-333333333333',
          customerName: 'Siti Aminah',
          orderNumber: 'BW-OUT1-20261201-001',
          code: 'BW-OUT1-20261201-001',
          status: 'ready_for_pickup',
          paymentTiming: 'down_payment',
          paymentStatus: 'partial',
          total: 45_000,
          totalAmount: 45_000,
          paidAmount: 20_000,
          storageRack: 'A-04',
          createdAt: '2026-12-01T07:00:00.000Z',
        },
      ],
      limit: 10,
      offset: 0,
      total: 1,
    })

    expect(orderPage.items[0]?.status).toBe('ready_for_pickup')
    expect(orderPage.items[0]?.paidAmount).toBe(20_000)

    const orderDetail = ExtendedOrderDetailSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      outletId: '22222222-2222-4222-8222-222222222222',
      customerId: '33333333-3333-4333-8333-333333333333',
      customerName: 'Siti Aminah',
      code: 'BW-OUT1-20261201-001',
      status: 'ready_for_delivery',
      paymentTiming: 'pay_on_pickup',
      paymentStatus: 'unpaid',
      total: 45_000,
      paidAmount: 0,
      createdAt: '2026-12-01T07:00:00.000Z',
      lines: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          serviceId: '55555555-5555-4555-8555-555555555555',
          serviceName: 'Cuci Komplit',
          serviceUnit: 'kg',
          quantity: 3,
          unitPrice: 15_000,
          subtotal: 45_000,
          items: [
            {
              id: '66666666-6666-4666-8666-666666666666',
              name: 'Jaket Denim',
              quantity: 1,
              hasPhoto: true,
            },
          ],
        },
      ],
    })

    expect(orderDetail.lines[0]?.items[0]?.id).toBe('66666666-6666-4666-8666-666666666666')
    expect(orderDetail.lines[0]?.items[0]?.hasPhoto).toBe(true)

    const deletionPage = ExtendedDeletionRequestPageSchema.parse({
      items: [
        {
          id: '77777777-7777-4777-8777-777777777777',
          orderId: '11111111-1111-4111-8111-111111111111',
          orderNumber: 'BW-OUT1-20261201-001',
          orderTotalAmount: 45_000,
          customerName: 'Siti Aminah',
          requestedBy: '88888888-8888-4888-8888-888888888888',
          requestedByName: 'Kasir Satu',
          reason: 'Salah input berat layanan',
          status: 'pending',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
      limit: 10,
      offset: 0,
      total: 1,
    })

    expect(deletionPage.items[0]?.orderNumber).toBe('BW-OUT1-20261201-001')
    expect(deletionPage.items[0]?.requestedByName).toBe('Kasir Satu')
  })
})

describe('OrdersList markup', () => {
  const sampleItem: ExtendedOrderListItem = {
    id: '11111111-1111-4111-8111-111111111111',
    outletId: '22222222-2222-4222-8222-222222222222',
    customerId: '33333333-3333-4333-8333-333333333333',
    customerName: 'Budi Santoso',
    customerWhatsapp: '081234567890',
    orderNumber: 'BW-OUT1-20261201-002',
    code: 'BW-OUT1-20261201-002',
    status: 'in_production',
    paymentTiming: 'down_payment',
    paymentStatus: 'partial',
    subtotal: 60_000,
    discount: 0,
    taxAmount: 0,
    serviceFee: 0,
    total: 60_000,
    totalAmount: 60_000,
    paidAmount: 25_000,
    storageRack: 'B-02',
    needsPickup: false,
    needsDelivery: false,
    createdAt: '2026-12-01T08:00:00.000Z',
  }

  it('renders mobile card, desktop row, and Pelunasan CTA for partial orders', () => {
    const html = renderToStaticMarkup(
      <OrdersList
        items={[sampleItem]}
        total={1}
        page={1}
        pageSize={10}
        isLoading={false}
        isError={false}
        search=""
        paymentFilter="all"
        statusFilter="all"
        dateRange={{ from: '', to: '' }}
        hasActiveFilters={false}
        onSearchChange={vi.fn()}
        onPaymentFilterChange={vi.fn()}
        onStatusFilterChange={vi.fn()}
        onDateRangeChange={vi.fn()}
        onResetFilters={vi.fn()}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onRetry={vi.fn()}
        onOpenOrder={vi.fn()}
      />,
    )

    expect(html).toContain('BW-OUT1-20261201-002')
    expect(html).toContain('Budi Santoso')
    expect(html).toContain('Pelunasan')
    expect(html).toContain('Sisa Rp 35.000')
    expect(html).toContain('Rak B-02')
  })

  it('renders empty state when no orders match', () => {
    const html = renderToStaticMarkup(
      <OrdersList
        items={[]}
        total={0}
        page={1}
        pageSize={10}
        isLoading={false}
        isError={false}
        search="tidakada"
        paymentFilter="all"
        statusFilter="all"
        dateRange={{ from: '', to: '' }}
        hasActiveFilters
        onSearchChange={vi.fn()}
        onPaymentFilterChange={vi.fn()}
        onStatusFilterChange={vi.fn()}
        onDateRangeChange={vi.fn()}
        onResetFilters={vi.fn()}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onRetry={vi.fn()}
        onOpenOrder={vi.fn()}
      />,
    )

    expect(html).toContain('Tidak ada transaksi yang cocok')
    expect(html).toContain('Tampilkan semua transaksi')
  })
})
