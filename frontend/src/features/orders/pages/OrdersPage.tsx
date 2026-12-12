import { useOutletContext } from 'react-router-dom'
import OrderStatusTabs from '../components/OrderStatusTabs/OrderStatusTabs'
import OrdersFeedback from '../components/OrdersFeedback/OrdersFeedback'
import OrdersList from '../components/OrdersList/OrdersList'
import { businessId } from '../config/business'
import { apiUrl } from '../../../shared/config/api'
import { ORDER_STATUS_TABS } from '../config/orderStatusTabs'
import { useOrders } from '../hooks/useOrders'
import { useOrderStatusChange } from '../hooks/useOrderStatusChange'
import type { OrdersState } from '../hooks/useOrders'
import type { OrderStatus } from '../types/order-status.types'
import type { OrdersOutletContext } from '../types/orders-outlet-context'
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

type OrdersPageContentProps = OrdersOutletContext & {
  state: OrdersState
  retry: (() => void) | null
  onStatusChange?: (orderId: number, status: OrderStatus) => void
  updatingOrderId?: number | null
  statusChangeError?: boolean
}

export function OrdersPageContent({
  state,
  retry,
  selectedOrderStatus,
  setSelectedOrderStatus,
  onStatusChange,
  updatingOrderId,
  statusChangeError = false,
}: OrdersPageContentProps) {
  const header = (
    <header className={styles.header}>
      <h1 id="orders-title">Pedidos</h1>
      <p className={styles.subtitle}>Seguí cada pedido desde que entra hasta que se entrega.</p>
    </header>
  )

  if (state.status === 'loading') {
    return (
      <section className={styles.page} aria-labelledby="orders-title">
        {header}
        <OrdersFeedback>Cargando pedidos…</OrdersFeedback>
      </section>
    )
  }

  if (state.status === 'error') {
    return (
      <section className={styles.page} aria-labelledby="orders-title">
        {header}
        <OrdersFeedback error onRetry={retry ?? undefined}>
          {retry
            ? 'No se pudieron cargar los pedidos. Intentá nuevamente.'
            : 'Los pedidos no están disponibles porque falta configurar la conexión.'}
        </OrdersFeedback>
      </section>
    )
  }

  const orders = state.orders

  const visibleOrders = orders.filter((order) => order.status === selectedOrderStatus)
  const selectedLabel = ORDER_STATUS_TABS.find((tab) => tab.status === selectedOrderStatus)?.label ?? ''

  return (
    <section className={styles.page} aria-labelledby="orders-title">
      {header}

      {statusChangeError && (
        <OrdersFeedback error>No se pudo actualizar el estado del pedido. La lista no se modificó.</OrdersFeedback>
      )}
      {state.refreshError && (
        <OrdersFeedback error onRetry={retry ?? undefined}>
          El estado del pedido se actualizó, pero no se pudo actualizar la lista. Intentá reintentar.
        </OrdersFeedback>
      )}

      <OrderStatusTabs
        selectedStatus={selectedOrderStatus}
        onSelectStatus={setSelectedOrderStatus}
        counts={countByStatus(orders)}
      />

      <OrdersList
        orders={visibleOrders}
        emptyMessage={`No hay pedidos ${selectedLabel.toLowerCase()}.`}
        onStatusChange={onStatusChange}
        updatingOrderId={updatingOrderId}
      />
    </section>
  )
}

function OrdersPage() {
  // La selección vive en AppLayout para conservarse al navegar por la aplicación.
  const { selectedOrderStatus, setSelectedOrderStatus } = useOutletContext<OrdersOutletContext>()

  if (businessId === null || apiUrl === null) {
    return <OrdersPageContent
      state={{ status: 'error' }}
      retry={null}
      selectedOrderStatus={selectedOrderStatus}
      setSelectedOrderStatus={setSelectedOrderStatus}
    />
  }

  return <OrdersData
    businessId={businessId}
    selectedOrderStatus={selectedOrderStatus}
    setSelectedOrderStatus={setSelectedOrderStatus}
  />
}

function OrdersData({ businessId, selectedOrderStatus, setSelectedOrderStatus }: OrdersOutletContext & { businessId: number }) {
  const { state, retry, refetch } = useOrders(businessId)
  const { onStatusChange, updatingOrderId, statusChangeError } = useOrderStatusChange(businessId, refetch)
  return <OrdersPageContent
    state={state}
    retry={retry}
    selectedOrderStatus={selectedOrderStatus}
    setSelectedOrderStatus={setSelectedOrderStatus}
    onStatusChange={onStatusChange}
    updatingOrderId={updatingOrderId}
    statusChangeError={statusChangeError}
  />
}

export default OrdersPage
