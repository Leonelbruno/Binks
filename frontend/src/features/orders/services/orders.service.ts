import { api } from '../../../shared/services/api'
import type { Order } from '../types/order.types'

export function getOrders(businessId: number, signal?: AbortSignal): Promise<Order[]> {
  return api.get<Order[]>(`/api/businesses/${businessId}/orders`, { signal })
}
