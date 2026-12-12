import type { OrderStatus } from './order-status.types'

export type OrdersOutletContext = {
  selectedOrderStatus: OrderStatus
  setSelectedOrderStatus: (status: OrderStatus) => void
}
