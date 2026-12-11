import type { OrderStatus } from './order-status.types'

export type OrderSource = 'LOCAL' | 'WHATSAPP' | 'PEDIDOS_YA'
export type FulfillmentType = 'PICKUP' | 'DELIVERY'

export type OrderItem = {
  variantId: number
  quantity: number
  productName?: string
  variantName?: string
}

// Lo que la pantalla de Pedidos necesita de cada pedido (mismos campos que devuelve el backend).
export type Order = {
  id: number
  orderNumber: number
  source: OrderSource
  status: OrderStatus
  fulfillmentType: FulfillmentType
  totalCents: number
  items: OrderItem[]
  createdAt: string
}
