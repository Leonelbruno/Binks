import { useState } from 'react'
import CustomerForm from '../../../customers/components/CustomerForm/CustomerForm'
import FulfillmentSelector from '../../../customers/components/FulfillmentSelector/FulfillmentSelector'
import FeedbackMessage from '../../../../shared/components/FeedbackMessage/FeedbackMessage'
import type { useOrderCustomer } from '../../hooks/useOrderCustomer'
import styles from './OrderCustomerSection.module.css'

type Props = {
  orderCustomer: ReturnType<typeof useOrderCustomer>
  disabled?: boolean
}

export default function OrderCustomerSection({ orderCustomer, disabled = false }: Props) {
  const { state, dispatch, searchState, search, clearSearch, selectCustomer, register, isRegistering, registrationError, openRegistration, cancelRegistration } = orderCustomer
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'name' | 'phone' | 'phonePrefix'>('name')
  const { customer, fulfillmentType, values, registrationOpen } = state

  function runSearch() {
    if (query.trim()) void search({ [filter]: query.trim() })
  }

  return (
    <section className={styles.section} aria-labelledby="order-customer-title">
      <h2 id="order-customer-title">Cliente y entrega</h2>
      <fieldset className={styles.fields} disabled={disabled || isRegistering}>
        <FulfillmentSelector value={fulfillmentType} onChange={(value) => dispatch({ type: 'fulfillment', value })} />
        {customer ? (
          <div className={styles.selected}>
            <strong>{customer.name}</strong>
            <span>{customer.phone}</span>
            <button type="button" onClick={() => { selectCustomer(null); setQuery('') }}>Cambiar cliente</button>
          </div>
        ) : registrationOpen ? (
          <>
            <CustomerForm onSubmit={(formValues) => { void register(formValues) }} fulfillmentType={fulfillmentType} />
            {registrationError && <FeedbackMessage error>{registrationError}</FeedbackMessage>}
            <button type="button" onClick={cancelRegistration}>Cancelar registro</button>
            <FeedbackMessage>Guardá el cliente o cancelá el registro para confirmar el pedido.</FeedbackMessage>
          </>
        ) : (
          <>
            <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); runSearch() }}>
              <label htmlFor="order-customer-filter">Buscar cliente por</label>
              <select id="order-customer-filter" value={filter} onChange={(event) => {
                setFilter(event.currentTarget.value as typeof filter)
                clearSearch()
              }}>
                <option value="name">Nombre</option>
                <option value="phone">Teléfono exacto</option>
                <option value="phonePrefix">Prefijo de teléfono</option>
              </select>
              <label htmlFor="order-customer-query">Búsqueda</label>
              <input id="order-customer-query" value={query} onChange={(event) => {
                setQuery(event.currentTarget.value)
                clearSearch()
              }} />
              <button type="submit" disabled={!query.trim()}>Buscar</button>
            </form>
            {searchState.status === 'loading' && <FeedbackMessage>Buscando clientes…</FeedbackMessage>}
            {searchState.status === 'error' && <FeedbackMessage error onRetry={runSearch}>{searchState.message}</FeedbackMessage>}
            {searchState.status === 'success' && (
              searchState.customers.length === 0 ? <FeedbackMessage>No se encontraron clientes.</FeedbackMessage> :
                <ul className={styles.results}>
                  {searchState.customers.map((result) => (
                    <li key={result.id}>
                      <button type="button" onClick={() => selectCustomer(result)}>
                        {result.name} · {result.phone}
                      </button>
                    </li>
                  ))}
                </ul>
            )}
            <button type="button" onClick={openRegistration}>Registrar cliente nuevo</button>
          </>
        )}
        {fulfillmentType === 'DELIVERY' && !registrationOpen && (
          <div className={styles.fields}>
            {!customer && (
              <>
                <label htmlFor="order-manual-name">Nombre para el pedido</label>
                <input id="order-manual-name" value={values.name} maxLength={100} required onChange={(event) => dispatch({ type: 'change', field: 'name', value: event.currentTarget.value })} />
                <label htmlFor="order-manual-phone">Teléfono para el pedido</label>
                <input id="order-manual-phone" type="tel" value={values.phone} required onChange={(event) => dispatch({ type: 'change', field: 'phone', value: event.currentTarget.value })} />
              </>
            )}
            <label htmlFor="order-delivery-address">Dirección de entrega</label>
            <input id="order-delivery-address" value={values.address} required maxLength={500} onChange={(event) => dispatch({ type: 'change', field: 'address', value: event.currentTarget.value })} />
            <label htmlFor="order-delivery-notes">Referencias de entrega (opcional)</label>
            <textarea id="order-delivery-notes" value={values.addressNotes} maxLength={500} onChange={(event) => dispatch({ type: 'change', field: 'addressNotes', value: event.currentTarget.value })} />
          </div>
        )}
      </fieldset>
      {isRegistering && <FeedbackMessage>Registrando cliente…</FeedbackMessage>}
    </section>
  )
}
