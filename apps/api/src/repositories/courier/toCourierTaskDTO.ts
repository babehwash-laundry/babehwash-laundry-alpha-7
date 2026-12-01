import type { courierTasks } from '../../db/schema'

export type CourierTaskDTO = {
  id: string
  orderId: string
  outletId: string
  taskType: 'pickup' | 'delivery'
  status: 'pending' | 'assigned' | 'on_the_way' | 'done' | 'failed' | 'cancelled'
  courierUserId: string | null
  address: string | null
  note: string | null
  hasProof: boolean
  scheduledAt: string | null
  completedAt: string | null
  createdAt: string
}

export type CourierTaskStatus = CourierTaskDTO['status']

export function toCourierTaskDTO(row: typeof courierTasks.$inferSelect): CourierTaskDTO {
  return {
    id: row.id,
    orderId: row.orderId,
    outletId: row.outletId,
    taskType: row.taskType,
    status: row.status,
    courierUserId: row.courierUserId,
    address: row.address,
    note: row.note,
    hasProof: Boolean(row.proofObjectKey),
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }
}
