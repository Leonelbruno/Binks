import { formatPrice } from '../../../../shared/utils/formatPrice'
import type { OrderStatus } from '../../types/order-status.types'
import type { FulfillmentType, Order, OrderSource } from '../../types/order.types'
import styles from './OrderCard.module.css'

type Props = {
  order: Order
  onStatusChange?: (orderId: Order['id'], nextStatus: OrderStatus) => void
  isUpdating?: boolean
}

const statusLabels: Record<OrderStatus, string> = {
  IN_PROGRESS: 'En curso',
  READY: 'Listo',
  OUT_FOR_DELIVERY: 'En reparto',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
}

const sourceLabels: Record<OrderSource, string> = {
  LOCAL: 'Local',
  WHATSAPP: 'WhatsApp',
  PEDIDOS_YA: 'PedidosYa',
}

const fulfillmentLabels: Record<FulfillmentType, string> = {
  PICKUP: 'Retiro',
  DELIVERY: 'Envío',
}

const actionLabels = {
  READY: 'Marcar como listo',
  OUT_FOR_DELIVERY: 'Enviar a reparto',
  DELIVERED: 'Marcar como entregado',
  CANCELLED: 'Cancelar pedido',
} satisfies Partial<Record<OrderStatus, string>>

type ActionStatus = keyof typeof actionLabels

const readyActions: Record<FulfillmentType, readonly ActionStatus[]> = {
  PICKUP: ['DELIVERED', 'CANCELLED'],
  DELIVERY: ['OUT_FOR_DELIVERY', 'CANCELLED'],
}

function getActions({ status, fulfillmentType }: Order): readonly ActionStatus[] {
  switch (status) {
    case 'IN_PROGRESS':
      return ['READY', 'CANCELLED']
    case 'READY':
      return readyActions[fulfillmentType]
    case 'OUT_FOR_DELIVERY':
      return ['DELIVERED']
    case 'DELIVERED':
    case 'CANCELLED':
      return []
  }
}

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

export default function OrderCard({ order, onStatusChange, isUpdating = false }: Props) {
  const actions = getActions(order)
  const title = `Pedido #${order.orderNumber}`

  return (
    <article className={styles.card} aria-label={title} aria-busy={isUpdating}>
      <header className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        <span className={styles.status} data-status={order.status}>
          {statusLabels[order.status]}
        </span>
      </header>

      <p className={styles.details}>
        <span>{sourceLabels[order.source]}</span>
        <span>{fulfillmentLabels[order.fulfillmentType]}</span>
        <time dateTime={order.createdAt}>{dateFormatter.format(new Date(order.createdAt))}</time>
      </p>

      <ul className={styles.items} aria-label="Productos del pedido">
        {order.items.map(({ variantId, quantity, productName, variantName }, index) => (
          <li key={`${variantId}-${index}`}>
            {quantity} × {productName || variantName || `Variante #${variantId}`}
            {productName && variantName && ` · ${variantName}`}
          </li>
        ))}
      </ul>

      <p className={styles.total}>
        <span>Total</span>
        <strong>$ {formatPrice(order.totalCents)}</strong>
      </p>

      {actions.length > 0 && (
        <div className={styles.actions} role="group" aria-label={`Acciones para ${title}`}>
          {actions.map((nextStatus) => (
            <button
              key={nextStatus}
              type="button"
              className={nextStatus === 'CANCELLED' ? styles.cancel : styles.advance}
              disabled={isUpdating || !onStatusChange}
              onClick={() => onStatusChange?.(order.id, nextStatus)}
            >
              {actionLabels[nextStatus]}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}
