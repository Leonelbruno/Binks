import { useMemo, useRef, useState } from 'react'
import { updateOrderStatus } from '../services/orders.service'
import type { OrderStatus } from '../types/order-status.types'

type UpdateStatus = (orderId: number, status: OrderStatus) => Promise<unknown>
type RefetchOrders = (force?: boolean) => Promise<unknown>

export type OrderStatusActionResult = 'updated' | 'update-error' | 'refresh-error' | 'duplicate'

export function createOrderStatusAction(update: UpdateStatus, refetch: RefetchOrders) {
  let isPending = false

  return async (orderId: number, status: OrderStatus): Promise<OrderStatusActionResult> => {
    if (isPending) return 'duplicate'
    isPending = true

    try {
      await update(orderId, status)
    } catch {
      isPending = false
      return 'update-error'
    }

    try {
      await refetch(true)
      return 'updated'
    } catch {
      return 'refresh-error'
    } finally {
      isPending = false
    }
  }
}

export function useOrderStatusChange(businessId: number, refetch: RefetchOrders) {
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null)
  const [statusChangeError, setStatusChangeError] = useState(false)
  const isPendingRef = useRef(false)
  const runStatusAction = useMemo(() => createOrderStatusAction(
    (orderId, status) => updateOrderStatus(businessId, orderId, status),
    refetch,
  ), [businessId, refetch])

  async function onStatusChange(orderId: number, status: OrderStatus) {
    if (isPendingRef.current) return
    isPendingRef.current = true
    setUpdatingOrderId(orderId)
    setStatusChangeError(false)

    const result = await runStatusAction(orderId, status)
    if (result === 'update-error') setStatusChangeError(true)
    setUpdatingOrderId(null)
    isPendingRef.current = false
  }

  return { onStatusChange, updatingOrderId, statusChangeError }
}
