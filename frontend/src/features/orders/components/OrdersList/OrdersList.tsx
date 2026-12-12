import OrderCard from '../OrderCard/OrderCard'
import type { OrderStatus } from '../../types/order-status.types'
import type { Order } from '../../types/order.types'
import styles from './OrdersList.module.css'

type Props = {
  orders: Order[]
  emptyMessage: string
  onStatusChange?: (orderId: Order['id'], nextStatus: OrderStatus) => void
  updatingOrderId?: Order['id'] | null
}

export default function OrdersList({ orders, emptyMessage, onStatusChange, updatingOrderId }: Props) {
  if (orders.length === 0) {
    return <p className={styles.empty} role="status">{emptyMessage}</p>
  }

  return (
    <ul className={styles.list}>
      {orders.map((order) => (
        <li key={order.id}>
          <OrderCard
            order={order}
            onStatusChange={onStatusChange}
            isUpdating={order.id === updatingOrderId}
          />
        </li>
      ))}
    </ul>
  )
}
