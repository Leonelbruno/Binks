import { api } from '../../../shared/services/api'
import type { Customer, CustomerSearch, CreateCustomerRequest } from '../types/customer.types'

export function searchCustomers(businessId: number, filters: CustomerSearch, signal?: AbortSignal): Promise<Customer[]> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) params.set(key, String(value))
  }
  const query = params.toString()
  return api.get<Customer[]>(`/api/businesses/${businessId}/customers${query ? `?${query}` : ''}`, { signal })
}

export function createCustomer(businessId: number, input: CreateCustomerRequest): Promise<Customer> {
  return api.post<Customer>(`/api/businesses/${businessId}/customers`, input)
}
