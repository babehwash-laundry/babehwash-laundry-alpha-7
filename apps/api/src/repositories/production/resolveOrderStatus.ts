export type ProductionOrderStatus =
  | 'received'
  | 'in_production'
  | 'ready'
  | 'ready_for_pickup'
  | 'ready_for_delivery'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled'

export type StepProgress = { isRequired: boolean; isDone: boolean }

const PRODUCTION_PHASE_STATUS_LIST: ProductionOrderStatus[] = [
  'received',
  'in_production',
  'ready',
  'ready_for_pickup',
  'ready_for_delivery',
]

/**
 * Computes the order status after a checklist change.
 * Only statuses within the workshop phase are ever changed; later/terminal statuses are kept.
 */
export function resolveOrderStatusAfterSteps({
  currentStatus,
  stepList,
  hasDeliveryTask,
}: {
  currentStatus: ProductionOrderStatus
  stepList: StepProgress[]
  hasDeliveryTask: boolean
}): ProductionOrderStatus {
  if (!PRODUCTION_PHASE_STATUS_LIST.includes(currentStatus)) return currentStatus

  const requiredList = stepList.filter((step) => step.isRequired)
  const allRequiredDone = requiredList.length > 0 && requiredList.every((step) => step.isDone)
  if (allRequiredDone) return hasDeliveryTask ? 'ready_for_delivery' : 'ready_for_pickup'

  return stepList.some((step) => step.isDone) ? 'in_production' : 'received'
}
