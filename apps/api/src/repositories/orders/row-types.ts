import type {
  deletionStatus,
  orderStatus,
  paymentChannel,
  paymentStatus,
  paymentTiming,
} from '../../db/schema'

export type OrderStatusRow = (typeof orderStatus.enumValues)[number]
export type PaymentTimingRow = (typeof paymentTiming.enumValues)[number]
export type PaymentChannelRow = (typeof paymentChannel.enumValues)[number]
export type PaymentStatusRow = (typeof paymentStatus.enumValues)[number]
export type DeletionStatusRow = (typeof deletionStatus.enumValues)[number]
