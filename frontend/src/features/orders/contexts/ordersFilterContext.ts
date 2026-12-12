import { createContext } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { OrderStatus } from '../types/order-status.types'

export type OrdersFilterState = {
  selectedOrderStatus: OrderStatus
  setSelectedOrderStatus: Dispatch<SetStateAction<OrderStatus>>
}

export const OrdersFilterContext = createContext<OrdersFilterState | null>(null)
