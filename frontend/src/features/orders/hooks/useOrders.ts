import { useEffect, useState } from 'react'
import { getOrders } from '../services/orders.service'
import type { Order } from '../types/order.types'

export type OrdersState =
  | { status: 'loading' }
  | { status: 'success'; orders: Order[] }
  | { status: 'error' }

export function useOrders(businessId: number) {
  const [state, setState] = useState<OrdersState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getOrders(businessId, controller.signal).then(
      (orders) => {
        if (!controller.signal.aborted) setState({ status: 'success', orders })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )

    return () => controller.abort()
  }, [businessId, attempt])

  function retry() {
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }

  return { state, retry }
}
