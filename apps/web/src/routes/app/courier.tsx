import { createFileRoute } from '@tanstack/react-router'
import { CourierBoard } from '@/components/courier/courier-board'

export const Route = createFileRoute('/app/courier')({
  head: () => ({
    meta: [{ title: 'Tugas Kurir · Babehwash Laundry Alpha 7' }],
  }),
  component: CourierPage,
})

function CourierPage() {
  return <CourierBoard />
}
