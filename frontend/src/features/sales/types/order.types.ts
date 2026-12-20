import type { FulfillmentType, OrderSource } from '../../orders/types/order.types'
import type { OrderStatus } from '../../orders/types/order-status.types'

export type OrderItemRequest = {
  variantId: number
  quantity: number
}

export type CreateOrderRequest = {
  fulfillmentType?: FulfillmentType
  customerId?: number | null
  customerName?: string | null
  customerPhone?: string | null
  deliveryAddress?: string | null
  deliveryNotes?: string | null
  items: OrderItemRequest[]
}

export type OrderItemResponse = {
  id: number
  variantId: number
  quantity: number
  productName: string
  variantName: string
  unitPriceCents: number
  subtotalCents: number
}

export type OrderResponse = {
  id: number
  businessId: number
  orderNumber: number
  source: OrderSource
  status: OrderStatus
  fulfillmentType: FulfillmentType
  customerId: number | null
  customerName: string | null
  customerPhone: string | null
  deliveryAddress: string | null
  deliveryNotes: string | null
  totalCents: number
  items: OrderItemResponse[]
  createdAt: string
  updatedAt: string
}
