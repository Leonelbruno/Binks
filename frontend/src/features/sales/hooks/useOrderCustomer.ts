import { useEffect, useReducer, useRef, useState } from 'react'
import { createCustomer, searchCustomers } from '../../customers/services/customer.service'
import type { Customer, CustomerSearch } from '../../customers/types/customer.types'
import type { CustomerFormValues } from '../../customers/types/customer-form.types'
import { EMPTY_CUSTOMER_FORM } from '../../customers/hooks/useCustomerForm'
import { validateCustomerForm } from '../../customers/utils/validateCustomerForm'
import type { FulfillmentType } from '../../orders/types/order.types'
import { ApiError } from '../../../shared/services/api'
import type { CreateOrderRequest, OrderItemRequest } from '../types/order.types'
import { createOrder } from '../services/order.service'

export async function confirmOrderOnce(
  lock: { current: boolean },
  businessId: number,
  state: OrderCustomerState,
  items: OrderItemRequest[],
  callbacks: {
    onPending: (pending: boolean) => void
    onSuccess: (orderNumber: number) => void
    onError: (error: unknown) => void
  },
) {
  if (lock.current || state.registrationOpen || items.length === 0) return
  lock.current = true
  callbacks.onPending(true)
  try {
    const created = await createOrder(businessId, buildOrderRequest(state, items))
    callbacks.onSuccess(created.orderNumber)
  } catch (error) {
    callbacks.onError(error)
  } finally {
    lock.current = false
    callbacks.onPending(false)
  }
}

type OrderCustomerState = {
  customer: Customer | null
  fulfillmentType: FulfillmentType
  values: CustomerFormValues
  registrationOpen: boolean
}

type Action =
  | { type: 'select'; customer: Customer | null }
  | { type: 'fulfillment'; value: FulfillmentType }
  | { type: 'change'; field: keyof CustomerFormValues; value: string }
  | { type: 'openRegistration' }
  | { type: 'cancelRegistration' }
  | { type: 'reset' }

export function initialOrderCustomer(): OrderCustomerState {
  return { customer: null, fulfillmentType: 'PICKUP', values: { ...EMPTY_CUSTOMER_FORM }, registrationOpen: false }
}

export function orderCustomerReducer(state: OrderCustomerState, action: Action): OrderCustomerState {
  switch (action.type) {
    case 'select':
      return {
        ...state,
        customer: action.customer,
        registrationOpen: false,
        values: action.customer ? {
          name: action.customer.name,
          phone: action.customer.phone,
          address: action.customer.address ?? '',
          addressNotes: action.customer.addressNotes ?? '',
        } : { ...EMPTY_CUSTOMER_FORM },
      }
    case 'fulfillment':
      return { ...state, fulfillmentType: action.value }
    case 'change':
      return { ...state, values: { ...state.values, [action.field]: action.value } }
    case 'openRegistration':
      return { ...state, registrationOpen: true }
    case 'cancelRegistration':
      return { ...state, registrationOpen: false }
    case 'reset':
      return initialOrderCustomer()
  }
}

export function buildOrderRequest(state: OrderCustomerState, items: OrderItemRequest[]): CreateOrderRequest {
  const payload: CreateOrderRequest = {
    items: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
  }
  if (state.customer) payload.customerId = state.customer.id
  if (state.fulfillmentType === 'PICKUP') return payload

  const values = {
    ...state.values,
    name: state.customer?.name ?? state.values.name,
    phone: (state.customer?.phone ?? state.values.phone).replace(/[\s()-]/g, '').replace(/^\+54/, ''),
  }
  const errors = validateCustomerForm(values, 'DELIVERY')
  const invalid = Object.values(errors)[0]
  if (invalid) throw new Error(invalid)
  if (values.name.trim().length > 100 || values.address.trim().length > 500 || values.addressNotes.trim().length > 500) {
    throw new Error('Revisá la longitud de los datos de entrega.')
  }
  if ([values.name, values.address, values.addressNotes].some((value) => value.includes('\u0000'))) {
    throw new Error('Los datos de entrega no pueden contener caracteres nulos.')
  }
  payload.fulfillmentType = 'DELIVERY'
  const address = values.address.trim()
  const notes = values.addressNotes.trim() || null
  if (!state.customer || address !== state.customer.address) payload.deliveryAddress = address
  if (!state.customer || notes !== state.customer.addressNotes) payload.deliveryNotes = notes
  if (!state.customer) {
    payload.customerName = values.name.trim()
    payload.customerPhone = values.phone
  }
  return payload
}

type SearchState =
  | { status: 'idle' | 'loading' }
  | { status: 'success'; customers: Customer[] }
  | { status: 'error'; message: string }

export function clearOrderCustomerSearch(
  controllerRef: { current: AbortController | null },
  setSearchState: (state: SearchState) => void,
) {
  controllerRef.current?.abort()
  setSearchState({ status: 'idle' })
}

export async function searchOrderCustomers(
  businessId: number,
  filters: CustomerSearch,
  controllerRef: { current: AbortController | null },
  setSearchState: (state: SearchState) => void,
) {
  controllerRef.current?.abort()
  const controller = new AbortController()
  controllerRef.current = controller
  setSearchState({ status: 'loading' })
  try {
    const customers = await searchCustomers(businessId, filters, controller.signal)
    if (!controller.signal.aborted) setSearchState({ status: 'success', customers })
  } catch (error) {
    if (!controller.signal.aborted) setSearchState({
      status: 'error', message: error instanceof ApiError ? error.message : 'No se pudo buscar clientes.',
    })
  }
}

export async function registerOrderCustomerOnce(
  lock: { current: boolean },
  businessId: number,
  values: CustomerFormValues,
  callbacks: {
    onPending: (pending: boolean) => void
    onError: (message: string | null) => void
    onSuccess: (customer: Customer) => void
  },
) {
  if (lock.current) return false
  lock.current = true
  callbacks.onPending(true)
  callbacks.onError(null)
  try {
    const customer = await createCustomer(businessId, {
      name: values.name.trim(),
      phone: values.phone,
      address: values.address.trim() || null,
      addressNotes: values.addressNotes.trim() || null,
    })
    callbacks.onSuccess(customer)
    return true
  } catch (error) {
    callbacks.onError(error instanceof ApiError ? error.message : 'No se pudo registrar el cliente.')
    return false
  } finally {
    lock.current = false
    callbacks.onPending(false)
  }
}

export function useOrderCustomer(businessId: number | null) {
  const [state, dispatch] = useReducer(orderCustomerReducer, undefined, initialOrderCustomer)
  const [searchState, setSearchState] = useState<SearchState>({ status: 'idle' })
  const [isRegistering, setIsRegistering] = useState(false)
  const [registrationError, setRegistrationError] = useState<string | null>(null)
  const searchController = useRef<AbortController | null>(null)
  const registering = useRef(false)
  const registrationOpen = useRef(false)

  useEffect(() => () => searchController.current?.abort(), [])

  async function search(filters: CustomerSearch) {
    if (businessId === null || registrationOpen.current) return
    await searchOrderCustomers(businessId, filters, searchController, setSearchState)
  }

  function clearSearch() {
    clearOrderCustomerSearch(searchController, setSearchState)
  }

  function selectCustomer(customer: Customer | null) {
    if (registrationOpen.current) return
    clearSearch()
    setRegistrationError(null)
    dispatch({ type: 'select', customer })
  }

  function openRegistration() {
    clearSearch()
    registrationOpen.current = true
    setRegistrationError(null)
    dispatch({ type: 'openRegistration' })
  }

  function cancelRegistration() {
    if (registering.current) return
    registrationOpen.current = false
    setRegistrationError(null)
    dispatch({ type: 'cancelRegistration' })
  }

  async function register(values: CustomerFormValues): Promise<boolean> {
    if (businessId === null || !registrationOpen.current) return false
    return registerOrderCustomerOnce(registering, businessId, values, {
      onPending: setIsRegistering,
      onError: setRegistrationError,
      onSuccess: (customer) => {
        registrationOpen.current = false
        selectCustomer(customer)
      },
    })
  }

  function reset() {
    clearSearch()
    registrationOpen.current = false
    setRegistrationError(null)
    dispatch({ type: 'reset' })
  }

  return {
    state, dispatch, searchState, search, clearSearch, selectCustomer, register, isRegistering, registrationError, reset,
    openRegistration, cancelRegistration,
    isRegistrationOpen: () => registrationOpen.current,
    isRegistrationPending: () => registering.current,
  }
}
