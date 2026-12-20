export type Customer = {
  id: number
  businessId: number
  name: string
  phone: string
  address: string | null
  addressNotes: string | null
  createdAt: string
  updatedAt: string
}

export type CreateCustomerRequest = {
  name: string
  phone: string
  address?: string | null
  addressNotes?: string | null
}

export type CustomerSearch = {
  phone?: string
  phonePrefix?: string
  name?: string
  limit?: number
}
