import { formatPrice } from '../../../../shared/utils/formatPrice'
import type { Order } from '../../types/order.types'
import styles from './OrdersList.module.css'

type Props = {
  orders: Order[]
  emptyMessage: string
}

export default function OrdersList({ orders, emptyMessage }: Props) {
  if (orders.length === 0) {
    return <p className={styles.empty} role="status">{emptyMessage}</p>
  }

  return (
    <ul className={styles.list}>
      {orders.map((order) => (
        <li key={order.id}>
          {/* Resumen provisorio: se reemplaza por <OrderCard order={order} /> cuando esté esa tarea. */}
          <article className={styles.placeholder} aria-label={`Pedido ${order.orderNumber}`}>
            <strong>Pedido #{order.orderNumber}</strong>
            <span>$ {formatPrice(order.totalCents)}</span>
          </article>
        </li>
      ))}
    </ul>
  )
}
