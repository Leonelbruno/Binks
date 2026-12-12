import { useContext } from 'react'
import { OrdersFilterContext } from '../contexts/ordersFilterContext'

export function useOrdersFilter() {
  const context = useContext(OrdersFilterContext)
  if (!context) throw new Error('useOrdersFilter debe usarse dentro de OrdersFilterProvider')
  return context
}
