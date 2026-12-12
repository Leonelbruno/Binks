import { useCallback, useEffect, useRef, useState } from 'react'
import { getOrders } from '../services/orders.service'
import type { Order } from '../types/order.types'

export type OrdersState =
  | { status: 'loading' }
  | { status: 'success'; orders: Order[]; refreshError?: boolean }
  | { status: 'error' }

export function useOrders(businessId: number) {
  const [state, setState] = useState<OrdersState>({ status: 'loading' })
  const stateRef = useRef(state)
  const requestRef = useRef<Promise<Order[]> | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const updateState = useCallback((nextState: OrdersState) => {
    stateRef.current = nextState
    setState(nextState)
  }, [])

  const refetch = useCallback((force = false) => {
    const currentController = controllerRef.current
    if (requestRef.current && currentController && !currentController.signal.aborted) {
      if (!force) return requestRef.current
      currentController.abort()
    }

    const hadOrders = stateRef.current.status === 'success'
    if (!hadOrders) {
      updateState({ status: 'loading' })
    }

    const controller = new AbortController()
    controllerRef.current = controller
    const request = getOrders(businessId, controller.signal).then((orders) => {
      if (!controller.signal.aborted) {
        const nextState: OrdersState = { status: 'success', orders }
        updateState(nextState)
      }
      return orders
    }, (error: unknown) => {
      if (!controller.signal.aborted) {
        const currentState = stateRef.current
        const nextState: OrdersState = hadOrders && currentState.status === 'success'
          ? { ...currentState, refreshError: true }
          : { status: 'error' }
        updateState(nextState)
      }
      throw error
    }).finally(() => {
      if (requestRef.current === request) {
        requestRef.current = null
        controllerRef.current = null
      }
    })
    requestRef.current = request
    return request
  }, [businessId, updateState])

  useEffect(() => {
    void refetch().catch(() => {})
    return () => controllerRef.current?.abort()
  }, [refetch])

  function retry() {
    void refetch().catch(() => {})
  }

  return { state, retry, refetch }
}
