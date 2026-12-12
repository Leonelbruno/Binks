import type { CustomerFormErrors, CustomerFormValues } from '../types/customer-form.types'

export function validateCustomerForm(values: CustomerFormValues): CustomerFormErrors {
  const errors: CustomerFormErrors = {}

  if (!values.name.trim()) errors.name = 'Ingresá el nombre del cliente.'
  if (!/^[0-9]{6,15}$/.test(values.phone)) {
    errors.phone = 'El teléfono debe tener entre 6 y 15 dígitos.'
  }
  if (values.address.trim() === '' && values.address !== '') {
    errors.address = 'La dirección no puede contener solo espacios.'
  }

  return errors
}

export function submitCustomerForm(
  event: { preventDefault: () => void },
  values: CustomerFormValues,
  setErrors: (errors: CustomerFormErrors) => void,
  onSubmit?: (values: CustomerFormValues) => void,
) {
  event.preventDefault()
  const errors = validateCustomerForm(values)
  setErrors(errors)
  if (Object.keys(errors).length === 0) onSubmit?.(values)
}
