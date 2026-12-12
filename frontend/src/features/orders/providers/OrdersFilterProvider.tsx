import { useState } from 'react'
import type { ReactNode } from 'react'
import { OrdersFilterContext } from '../contexts/ordersFilterContext'
import type { OrderStatus } from '../types/order-status.types'

export function OrdersFilterProvider({ children }: { children: ReactNode }) {
  const [selectedOrderStatus, setSelectedOrderStatus] = useState<OrderStatus>('IN_PROGRESS')

  return (
    <OrdersFilterContext.Provider value={{ selectedOrderStatus, setSelectedOrderStatus }}>
      {children}
    </OrdersFilterContext.Provider>
  )
}
