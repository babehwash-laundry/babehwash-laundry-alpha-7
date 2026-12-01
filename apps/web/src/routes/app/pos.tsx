import { createFileRoute } from '@tanstack/react-router'
import { PosWorkspace } from '@/components/pos/pos-workspace'

export const Route = createFileRoute('/app/pos')({
  head: () => ({
    meta: [{ title: 'Kasir POS - BabehWash Laundry' }],
  }),
  component: PosRoutePage,
})

function PosRoutePage() {
  return <PosWorkspace />
}
