import { useCallback, useReducer } from 'react'
import type {
  CustomerFormAction,
  CustomerFormState,
  CustomerFormValues,
} from '../types/customer-form.types'

export const EMPTY_CUSTOMER_FORM: CustomerFormValues = {
  name: '',
  phone: '',
  address: '',
  addressNotes: '',
}

export function createCustomerFormState(values: CustomerFormValues = EMPTY_CUSTOMER_FORM): CustomerFormState {
  return { values: { ...values }, errors: {} }
}

export function customerFormReducer(state: CustomerFormState, action: CustomerFormAction): CustomerFormState {
  if (action.type === 'reset') return createCustomerFormState(action.values)
  if (action.type === 'validate') return { ...state, errors: action.errors }

  const errors = { ...state.errors }
  delete errors[action.field]
  return {
    values: { ...state.values, [action.field]: action.value },
    errors,
  }
}

export function useCustomerForm(initialValues: CustomerFormValues = EMPTY_CUSTOMER_FORM) {
  const [state, dispatch] = useReducer(customerFormReducer, initialValues, createCustomerFormState)
  const { name, phone, address, addressNotes } = initialValues

  return {
    state,
    changeField: useCallback(
      (field: keyof CustomerFormValues, value: string) => dispatch({ type: 'change', field, value }),
      [],
    ),
    setErrors: useCallback((errors: CustomerFormState['errors']) => dispatch({ type: 'validate', errors }), []),
    reset: useCallback(
      () => dispatch({ type: 'reset', values: { name, phone, address, addressNotes } }),
      [name, phone, address, addressNotes],
    ),
  }
}
