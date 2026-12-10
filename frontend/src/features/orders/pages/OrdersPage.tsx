import { useState } from 'react'
import OrderStatusTabs from '../components/OrderStatusTabs/OrderStatusTabs'
import type { OrderStatus } from '../types/order-status.types'

function OrdersPage() {
  // Estado provisorio para ver las tabs andando; la tarea "Mantener el filtro o tab seleccionado" lo reemplaza.
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>('IN_PROGRESS')

  return (
    <section>
      <h1>Pedidos</h1>
      <OrderStatusTabs selectedStatus={selectedStatus} onSelectStatus={setSelectedStatus} />
    </section>
  )
}

export default OrdersPage
