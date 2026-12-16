import type { FulfillmentType } from '../../orders/types/order.types'
import type { CustomerFormErrors, CustomerFormValues } from '../types/customer-form.types'

// Sin modalidad, la dirección es opcional (comportamiento original).
// Con Delivery, la dirección pasa a ser obligatoria. Con Retiro, no se pide ni se valida.
export function validateCustomerForm(
  values: CustomerFormValues,
  fulfillmentType?: FulfillmentType,
): CustomerFormErrors {
  const errors: CustomerFormErrors = {}

  if (!values.name.trim()) errors.name = 'Ingresá el nombre del cliente.'
  if (!/^[0-9]{6,15}$/.test(values.phone)) {
    errors.phone = 'El teléfono debe tener entre 6 y 15 dígitos.'
  }

  if (fulfillmentType === 'DELIVERY') {
    if (!values.address.trim()) errors.address = 'Ingresá la dirección de entrega.'
  } else if (fulfillmentType !== 'PICKUP') {
    if (values.address.trim() === '' && values.address !== '') {
      errors.address = 'La dirección no puede contener solo espacios.'
    }
  }

  return errors
}

// Devuelve los errores encontrados, para que el formulario pueda llevar el foco al primero.
export function submitCustomerForm(
  event: { preventDefault: () => void },
  values: CustomerFormValues,
  setErrors: (errors: CustomerFormErrors) => void,
  onSubmit?: (values: CustomerFormValues) => void,
  fulfillmentType?: FulfillmentType,
): CustomerFormErrors {
  event.preventDefault()
  const errors = validateCustomerForm(values, fulfillmentType)
  setErrors(errors)
  if (Object.keys(errors).length === 0) onSubmit?.(values)
  return errors
}
