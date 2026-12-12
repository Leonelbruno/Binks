import FeedbackMessage from '../../../shared/components/FeedbackMessage/FeedbackMessage'
import { businessId } from '../../../shared/config/business'
import { apiUrl } from '../../../shared/config/api'
import OrderStatusTabs from '../components/OrderStatusTabs/OrderStatusTabs'
import OrdersList from '../components/OrdersList/OrdersList'
import { ORDER_STATUS_TABS } from '../config/orderStatusTabs'
import { useOrders } from '../hooks/useOrders'
import { useOrderStatusChange } from '../hooks/useOrderStatusChange'
import { useOrdersFilter } from '../hooks/useOrdersFilter'
import type { OrdersFilterState } from '../contexts/ordersFilterContext'
import type { OrdersState } from '../hooks/useOrders'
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

type OrdersPageContentProps = OrdersFilterState & {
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
        <FeedbackMessage className={styles.ordersFeedback} ariaLive="polite">Cargando pedidos…</FeedbackMessage>
      </section>
    )
  }

  if (state.status === 'error') {
    return (
      <section className={styles.page} aria-labelledby="orders-title">
        {header}
        <FeedbackMessage className={styles.ordersFeedback} ariaLive="polite" error onRetry={retry ?? undefined}>
          {retry
            ? 'No se pudieron cargar los pedidos. Intentá nuevamente.'
            : 'Los pedidos no están disponibles porque falta configurar la conexión.'}
        </FeedbackMessage>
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
        <FeedbackMessage className={styles.ordersFeedback} ariaLive="polite" error>
          No se pudo actualizar el estado del pedido. La lista no se modificó.
        </FeedbackMessage>
      )}
      {state.refreshError && (
        <FeedbackMessage className={styles.ordersFeedback} ariaLive="polite" error onRetry={retry ?? undefined}>
          El estado del pedido se actualizó, pero no se pudo actualizar la lista. Intentá reintentar.
        </FeedbackMessage>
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
  const { selectedOrderStatus, setSelectedOrderStatus } = useOrdersFilter()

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

function OrdersData({ businessId, selectedOrderStatus, setSelectedOrderStatus }: OrdersFilterState & { businessId: number }) {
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
