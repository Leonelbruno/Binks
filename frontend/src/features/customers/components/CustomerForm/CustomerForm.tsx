import type { FormEvent } from 'react'
import { useEffect } from 'react'
import type { FulfillmentType } from '../../../orders/types/order.types'
import { EMPTY_CUSTOMER_FORM, useCustomerForm } from '../../hooks/useCustomerForm'
import type { CustomerFormValues } from '../../types/customer-form.types'
import { submitCustomerForm } from '../../utils/validateCustomerForm'
import styles from './CustomerForm.module.css'

type Props = {
  initialValues?: CustomerFormValues
  onSubmit?: (values: CustomerFormValues) => void
  // Sin modalidad se ven todos los campos (dirección opcional).
  // Retiro oculta la dirección; Delivery la muestra y la vuelve obligatoria.
  fulfillmentType?: FulfillmentType
}

// Orden de los campos en pantalla: al enviar con errores, el foco va al primero inválido.
const FIELD_IDS = {
  name: 'customer-name',
  phone: 'customer-phone',
  address: 'customer-address',
  addressNotes: 'customer-address-notes',
} as const

export default function CustomerForm({ initialValues = EMPTY_CUSTOMER_FORM, onSubmit, fulfillmentType }: Props) {
  const { state, changeField, setErrors, reset } = useCustomerForm(initialValues)
  const showAddress = fulfillmentType !== 'PICKUP'
  const addressRequired = fulfillmentType === 'DELIVERY'

  useEffect(() => {
    reset()
  }, [initialValues.name, initialValues.phone, initialValues.address, initialValues.addressNotes, reset])

  // Al cambiar de modalidad, los errores anteriores dejan de aplicar.
  useEffect(() => {
    setErrors({})
  }, [fulfillmentType, setErrors])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget
    const foundErrors = submitCustomerForm(event, state.values, setErrors, onSubmit, fulfillmentType)
    const firstInvalid = (Object.keys(FIELD_IDS) as (keyof typeof FIELD_IDS)[]).find((field) => foundErrors[field])
    if (firstInvalid) form.querySelector<HTMLElement>(`#${FIELD_IDS[firstInvalid]}`)?.focus()
  }

  const handleReset = () => reset()
  const { values, errors } = state

  return (
    <form className={styles.form} onSubmit={handleSubmit} onReset={handleReset} noValidate>
      <div className={styles.field}>
        <label htmlFor="customer-name">Nombre</label>
        <input
          id="customer-name"
          name="name"
          autoComplete="name"
          required
          value={values.name}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'customer-name-error' : undefined}
          onChange={(event) => changeField('name', event.currentTarget.value)}
        />
        {errors.name && <p className={styles.error} id="customer-name-error">{errors.name}</p>}
      </div>

      <div className={styles.field}>
        <label htmlFor="customer-phone">Teléfono</label>
        <input
          id="customer-phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          required
          value={values.phone}
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={errors.phone ? 'customer-phone-error' : undefined}
          onChange={(event) => changeField('phone', event.currentTarget.value)}
        />
        {errors.phone && <p className={styles.error} id="customer-phone-error">{errors.phone}</p>}
      </div>

      {showAddress && (
        <>
          <div className={styles.field}>
            <label htmlFor="customer-address">Dirección {!addressRequired && <span>(opcional)</span>}</label>
            <input
              id="customer-address"
              name="address"
              autoComplete="street-address"
              required={addressRequired}
              value={values.address}
              aria-invalid={Boolean(errors.address)}
              aria-describedby={errors.address ? 'customer-address-error' : undefined}
              onChange={(event) => changeField('address', event.currentTarget.value)}
            />
            {errors.address && <p className={styles.error} id="customer-address-error">{errors.address}</p>}
          </div>

          <div className={styles.field}>
            <label htmlFor="customer-address-notes">Indicaciones de dirección <span>(opcional)</span></label>
            <textarea
              id="customer-address-notes"
              name="addressNotes"
              value={values.addressNotes}
              onChange={(event) => changeField('addressNotes', event.currentTarget.value)}
            />
          </div>
        </>
      )}

      <div className={styles.actions}>
        <button type="reset">Restablecer</button>
        <button type="submit">Guardar cliente</button>
      </div>
    </form>
  )
}
