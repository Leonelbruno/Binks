import { ORDER_STATUS_TABS } from '../../config/orderStatusTabs'
import type { OrderStatus } from '../../types/order-status.types'
import styles from './OrderStatusTabs.module.css'

type Props = {
  selectedStatus: OrderStatus
  onSelectStatus: (status: OrderStatus) => void
  // Cantidad de pedidos por estado. Si falta un estado, no se muestra el número.
  counts?: Partial<Record<OrderStatus, number>>
}

// Solo muestra las tabs y avisa cuál se tocó: el estado elegido lo guarda quien lo usa.
export default function OrderStatusTabs({ selectedStatus, onSelectStatus, counts }: Props) {
  return (
    <div className={styles.tabs} role="group" aria-label="Filtrar pedidos por estado">
      {ORDER_STATUS_TABS.map(({ status, label }) => {
        const isSelected = status === selectedStatus
        const count = counts?.[status]

        return (
          <button
            key={status}
            type="button"
            className={isSelected ? `${styles.tab} ${styles.selected}` : styles.tab}
            aria-pressed={isSelected}
            onClick={() => onSelectStatus(status)}
          >
            {label}
            {count !== undefined && <span className={styles.count}>{count}</span>}
          </button>
        )
      })}
    </div>
  )
}
