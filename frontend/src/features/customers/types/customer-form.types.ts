export type CustomerFormValues = {
  name: string
  phone: string
  address: string
  addressNotes: string
}

export type CustomerFormErrors = Partial<Record<keyof CustomerFormValues, string>>

export type CustomerFormState = {
  values: CustomerFormValues
  errors: CustomerFormErrors
}

export type CustomerFormAction =
  | { type: 'change'; field: keyof CustomerFormValues; value: string }
  | { type: 'validate'; errors: CustomerFormErrors }
  | { type: 'reset'; values: CustomerFormValues }
