import { useState } from 'react'
import type { FulfillmentType } from '../../orders/types/order.types'
import CustomerForm from '../components/CustomerForm/CustomerForm'
import FulfillmentSelector from '../components/FulfillmentSelector/FulfillmentSelector'
import styles from './CustomersPage.module.css'

function CustomersPage() {
  // La modalidad vive acá por ahora; la tarea "Integrar Cliente → Caja → Pedido" la conecta con el pedido.
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('DELIVERY')

  return (
    <section className={styles.page}>
      <h1>Clientes</h1>
      <p className={styles.subtitle}>Elegí la modalidad y completá los datos del cliente.</p>
      <FulfillmentSelector value={fulfillmentType} onChange={setFulfillmentType} />
      <CustomerForm fulfillmentType={fulfillmentType} />
    </section>
  )
}

export default CustomersPage
