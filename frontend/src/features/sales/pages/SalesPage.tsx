import { useReducer, useRef, useState } from 'react'
import { apiUrl } from '../../../shared/config/api'
import { businessId } from '../../../shared/config/business'
import { ApiError } from '../../../shared/services/api'
import FeedbackMessage from '../../../shared/components/FeedbackMessage/FeedbackMessage'
import CatalogBrowser from '../components/CatalogBrowser/CatalogBrowser'
import CurrentOrderPanel from '../components/CurrentOrderPanel/CurrentOrderPanel'
import OrderCustomerSection from '../components/OrderCustomerSection/OrderCustomerSection'
import { confirmOrderOnce, useOrderCustomer } from '../hooks/useOrderCustomer'
import { dispatchOrderAction, orderReducer } from '../hooks/useCurrentOrder'
import { useOrderNavigationGuard } from '../hooks/useOrderNavigationGuard'
import { useCatalog } from '../hooks/useCatalog'
import type { CartItem } from '../types/cart.types'
import styles from './SalesPage.module.css'

function BusinessCatalog({ id, onAddVariant }: { id: number; onAddVariant?: (item: CartItem) => void }) {
  const { state, retry } = useCatalog(id)

  if (state.status === 'loading') {
    return <FeedbackMessage>Cargando catálogo…</FeedbackMessage>
  }
  if (state.status === 'error') {
    const status = state.error instanceof ApiError ? state.error.status : undefined
    const canRetry = status === undefined || status === 0 || status === 408 || status === 429 || status >= 500
    const message = status === 404
      ? 'No se encontró el negocio configurado. Revisá la configuración con el administrador.'
      : status === 400
        ? 'La configuración del negocio no es válida. Revisala con el administrador.'
        : status === 401 || status === 403
          ? 'No tenés permiso para consultar este catálogo.'
          : 'No se pudo cargar el catálogo. Intentá nuevamente.'
    return <FeedbackMessage error onRetry={canRetry ? retry : undefined}>{message}</FeedbackMessage>
  }
  return <CatalogBrowser catalog={state.catalog} onAddVariant={onAddVariant} />
}

export default function SalesPage() {
  const [items, dispatch] = useReducer(orderReducer, [])
  const [isConfirming, setIsConfirming] = useState(false)
  const confirming = useRef(false)
  const orderCustomer = useOrderCustomer(businessId)
  const [orderVersion, setOrderVersion] = useState(0)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const navigationBlocked = useOrderNavigationGuard(
    isConfirming || orderCustomer.isRegistering || orderCustomer.state.registrationOpen,
    () => confirming.current || orderCustomer.isRegistrationPending() || orderCustomer.isRegistrationOpen(),
  )

  const addVariantToOrder = (item: CartItem) => {
    dispatchOrderAction(confirming, dispatch, { type: 'add', item })
  }

  const handleIncrease = (variantId: number) => {
    dispatchOrderAction(confirming, dispatch, { type: 'increase', variantId })
  }

  const handleDecrease = (variantId: number) => {
    dispatchOrderAction(confirming, dispatch, { type: 'decrease', variantId })
  }

  const handleRemove = (variantId: number) => {
    dispatchOrderAction(confirming, dispatch, { type: 'remove', variantId })
  }

  const resetOrder = () => {
    dispatch({ type: 'clear' })
    orderCustomer.reset()
    setOrderVersion((value) => value + 1)
  }

  const handleClear = () => {
    if (confirming.current || orderCustomer.isRegistrationPending() || orderCustomer.isRegistrationOpen()) return
    resetOrder()
  }

  const handleConfirm = async () => {
    if (items.length === 0 || confirming.current || orderCustomer.isRegistrationPending() || orderCustomer.isRegistrationOpen() || businessId === null || apiUrl === null) {
      return
    }

    setFeedback(null)
    await confirmOrderOnce(confirming, businessId, orderCustomer.state, items, {
      onPending: setIsConfirming,
      onSuccess: (orderNumber) => {
        resetOrder()
        setFeedback({ type: 'success', message: orderNumber
          ? `Pedido ${orderNumber} registrado correctamente.`
          : 'Pedido registrado correctamente.' })
      },
      onError: (error) => setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No se pudo registrar el pedido.',
      }),
    })
  }

  return (
    <section aria-labelledby="sales-title">
      <h1 id="sales-title">Caja</h1>
      {navigationBlocked && (
        <FeedbackMessage error>Terminá la operación o cancelá el registro antes de salir de Caja.</FeedbackMessage>
      )}
      <div className={styles.layout}>
        <div className={styles.catalog} inert={isConfirming} aria-busy={isConfirming}>
          {businessId === null || apiUrl === null
            ? <FeedbackMessage error>El catálogo no está disponible porque falta completar una configuración de conexión válida.</FeedbackMessage>
            : <BusinessCatalog key={businessId} id={businessId} onAddVariant={isConfirming ? undefined : addVariantToOrder} />}
        </div>

        <div className={styles.order}>
          {businessId !== null && apiUrl !== null && (
            <OrderCustomerSection key={orderVersion} orderCustomer={orderCustomer} disabled={isConfirming} />
          )}
          <CurrentOrderPanel
            items={items}
            onIncrease={handleIncrease}
            onDecrease={handleDecrease}
            onRemove={handleRemove}
            onClear={handleClear}
            onConfirm={handleConfirm}
            isConfirming={isConfirming || orderCustomer.isRegistering}
            registrationOpen={orderCustomer.state.registrationOpen}
          />
        </div>
      </div>

      {feedback && (
        <div role={feedback.type === 'error' ? 'alert' : 'status'} aria-live="polite" aria-atomic="true">
          {feedback.message}
        </div>
      )}
    </section>
  )
}
