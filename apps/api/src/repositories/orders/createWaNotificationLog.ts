import type { Database } from '../../db/client'
import { blank } from '../../db/repository-helpers'
import { waNotificationLogs } from '../../db/schema'
import type { WaNotificationLogInput } from './types'

/** Persists a WhatsApp delivery attempt log to `wa_notification_logs`. */
export async function createWaNotificationLog({
  db,
  input,
}: {
  db: Database
  input: WaNotificationLogInput
}): Promise<{ id: string; status: string; createdAt: string }> {
  const inserted = await db
    .insert(waNotificationLogs)
    .values({
      organizationId: input.organizationId,
      outletId: input.outletId,
      orderId: input.orderId,
      recipientPhone: input.recipientPhone,
      messageBody: input.messageBody,
      status: input.status,
      providerMessageId: blank(input.providerMessageId),
      providerResponse: input.providerResponse ?? null,
      errorMessage: blank(input.errorMessage),
      sentByUserId: blank(input.sentByUserId),
    })
    .returning({
      id: waNotificationLogs.id,
      status: waNotificationLogs.status,
      createdAt: waNotificationLogs.createdAt,
    })

  const row = inserted[0]!
  return {
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  }
}
