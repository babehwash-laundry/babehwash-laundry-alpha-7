import { apiBlobCall, apiCall, resolveOrganizationEndpoint } from '@/services/http'
import { outletHeaders } from '@/stores/outlet'
import { looseRecordDTOSchema, laundryCall, pageOf, type LaundryListQuery } from './client'
import { z } from 'zod/v4-mini'
import type { CourierTaskDTO } from '@babehwash-laundry-alpha-7/shared/laundry'

export const CourierTaskPageDTOSchema = pageOf(looseRecordDTOSchema)

export type CourierTaskListQuery = LaundryListQuery & {
  status?: CourierTaskDTO['status']
  taskType?: 'pickup' | 'delivery'
  courierUserId?: string
}

export const getCourierTaskList = (query: CourierTaskListQuery = {}) =>
  laundryCall({ path: '/courier/tasks', query, schema: CourierTaskPageDTOSchema })

export type CreateCourierTaskBodyDTO = {
  orderId: string
  taskType: 'pickup' | 'delivery'
  courierUserId?: string | null
  address?: string | null
  note?: string | null
  scheduledAt?: string | null
}

export const createCourierTask = (body: CreateCourierTaskBodyDTO) =>
  laundryCall({ path: '/courier/tasks', method: 'POST', body, schema: looseRecordDTOSchema })

export const updateCourierTaskStatus = (
  taskId: string,
  body: { status: CourierTaskDTO['status']; note?: string | null },
) =>
  laundryCall({
    path: `/courier/tasks/${taskId}/status`,
    method: 'PATCH',
    body,
    schema: looseRecordDTOSchema,
  })

export const CourierProofResponseDTOSchema = z.optional(z.unknown())

export async function uploadCourierProof(taskId: string, file: File) {
  const body = new FormData()
  body.set('file', file)
  return await apiCall({
    url: resolveOrganizationEndpoint({ path: `/courier/tasks/${taskId}/proof` }),
    schema: looseRecordDTOSchema,
    init: { method: 'PUT', headers: outletHeaders(), body },
  })
}

export async function getCourierProofBlob(taskId: string) {
  return await apiBlobCall({
    url: resolveOrganizationEndpoint({ path: `/courier/tasks/${taskId}/proof` }),
    init: { headers: outletHeaders() },
  })
}
