import type { OrderStatus } from '../types/order-status.types'

export type OrderStatusTab = {
  status: OrderStatus
  label: string
}

// Orden en que se muestran las tabs: sigue el recorrido normal de un pedido.
export const ORDER_STATUS_TABS: readonly OrderStatusTab[] = [
  { status: 'IN_PROGRESS', label: 'En curso' },
  { status: 'READY', label: 'Listos' },
  { status: 'OUT_FOR_DELIVERY', label: 'En reparto' },
  { status: 'DELIVERED', label: 'Entregados' },
  { status: 'CANCELLED', label: 'Cancelados' },
]
