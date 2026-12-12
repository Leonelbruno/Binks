import { api } from '../../../shared/services/api'
import type { OrderStatus } from '../types/order-status.types'
import type { Order } from '../types/order.types'

export function getOrders(businessId: number, signal?: AbortSignal): Promise<Order[]> {
  return api.get<Order[]>(`/api/businesses/${businessId}/orders`, { signal })
}

export function updateOrderStatus(
  businessId: number,
  orderId: number,
  status: OrderStatus,
): Promise<Order> {
  return api.patch<Order>(`/api/businesses/${businessId}/orders/${orderId}/status`, { status })
}
