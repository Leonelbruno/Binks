import { useState } from 'react'
import OrderStatusTabs from '../components/OrderStatusTabs/OrderStatusTabs'
import OrdersList from '../components/OrdersList/OrdersList'
import { ORDER_STATUS_TABS } from '../config/orderStatusTabs'
import { MOCK_ORDERS } from '../mocks/orders.mock'
import type { OrderStatus } from '../types/order-status.types'
import type { Order } from '../types/order.types'
import styles from './OrdersPage.module.css'

// Cuenta cuántos pedidos hay en cada estado, para mostrar el número en cada tab.
function countByStatus(orders: Order[]) {
  const counts: Partial<Record<OrderStatus, number>> = {}
  for (const tab of ORDER_STATUS_TABS) {
    counts[tab.status] = orders.filter((order) => order.status === tab.status).length
  }
  return counts
}

function OrdersPage() {
  // Provisorio: los pedidos salen de datos de prueba y el tab elegido vive acá.
  // Las tareas de API y "Mantener el filtro o tab seleccionado" reemplazan estas dos líneas.
  const orders = MOCK_ORDERS
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>('IN_PROGRESS')

  const visibleOrders = orders.filter((order) => order.status === selectedStatus)
  const selectedLabel = ORDER_STATUS_TABS.find((tab) => tab.status === selectedStatus)?.label ?? ''

  return (
    <section className={styles.page} aria-labelledby="orders-title">
      <header className={styles.header}>
        <h1 id="orders-title">Pedidos</h1>
        <p className={styles.subtitle}>Seguí cada pedido desde que entra hasta que se entrega.</p>
      </header>

      <OrderStatusTabs
        selectedStatus={selectedStatus}
        onSelectStatus={setSelectedStatus}
        counts={countByStatus(orders)}
      />

      <OrdersList
        orders={visibleOrders}
        emptyMessage={`No hay pedidos ${selectedLabel.toLowerCase()}.`}
      />
    </section>
  )
}

export default OrdersPage
