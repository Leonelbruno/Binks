import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('formulario frontend de Clientes', async (suite) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  suite.after(() => server.close())

  const [{ default: CustomersPage }, { default: CustomerForm }, formState, validation] = await Promise.all([
    server.ssrLoadModule('/src/features/customers/pages/CustomersPage.tsx'),
    server.ssrLoadModule('/src/features/customers/components/CustomerForm/CustomerForm.tsx'),
    server.ssrLoadModule('/src/features/customers/hooks/useCustomerForm.ts'),
    server.ssrLoadModule('/src/features/customers/utils/validateCustomerForm.ts'),
  ])

  await suite.test('CustomersPage muestra el formulario inicial vacío con campos del cliente', () => {
    const markup = renderToStaticMarkup(createElement(CustomersPage))
    assert.match(markup, /<h1>Clientes<\/h1>/)
    assert.match(markup, /<input id="customer-name"[^>]*name="name"[^>]*value=""/)
    assert.match(markup, /<input id="customer-phone"[^>]*name="phone"[^>]*value=""/)
    assert.match(markup, /<input id="customer-address"[^>]*name="address"[^>]*value=""/)
    assert.match(markup, /<textarea id="customer-address-notes" name="addressNotes"><\/textarea>/)
    assert.match(markup, /Restablecer/)
    assert.match(markup, /Guardar cliente/)
  })

  await suite.test('los valores iniciales opcionales se reflejan sin perder texto', () => {
    const markup = renderToStaticMarkup(createElement(CustomerForm, {
      initialValues: { name: 'Ana Pérez', phone: '1123456789', address: 'Av. Siempre Viva 123', addressNotes: 'Portón azul' },
    }))
    assert.match(markup, /value="Ana Pérez"/)
    assert.match(markup, /value="1123456789"/)
    assert.match(markup, /value="Av\. Siempre Viva 123"/)
    assert.match(markup, /<textarea[^>]*>Portón azul<\/textarea>/)
  })

  await suite.test('cambiar un campo conserva los demás datos y limpia solo su error', () => {
    const initial = formState.createCustomerFormState({
      name: 'Ana', phone: '', address: 'Calle 1', addressNotes: 'Timbre B',
    })
    const invalid = formState.customerFormReducer(initial, {
      type: 'validate', errors: { phone: 'Teléfono inválido', name: 'Nombre inválido' },
    })
    const updated = formState.customerFormReducer(invalid, { type: 'change', field: 'phone', value: '1123456789' })

    assert.deepEqual(updated.values, {
      name: 'Ana', phone: '1123456789', address: 'Calle 1', addressNotes: 'Timbre B',
    })
    assert.deepEqual(updated.errors, { name: 'Nombre inválido' })
  })

  await suite.test('validaciones requeridas aceptan opcionales vacíos y rechazan nombre o teléfono inválidos', () => {
    assert.deepEqual(validation.validateCustomerForm({ name: ' Ana ', phone: '123456', address: '', addressNotes: '' }), {})
    assert.deepEqual(validation.validateCustomerForm({ name: '   ', phone: '12a', address: ' ', addressNotes: '' }), {
      name: 'Ingresá el nombre del cliente.',
      phone: 'El teléfono debe tener entre 6 y 15 dígitos.',
      address: 'La dirección no puede contener solo espacios.',
    })
  })

  await suite.test('el submit valida sin descartar valores y solo entrega datos válidos', () => {
    const event = { prevented: false, preventDefault() { this.prevented = true } }
    const values = { name: '', phone: '123', address: '', addressNotes: 'Llamar al llegar' }
    let errors = {}
    let submitted

    validation.submitCustomerForm(event, values, (nextErrors) => { errors = nextErrors }, (nextValues) => { submitted = nextValues })
    assert.equal(event.prevented, true)
    assert.deepEqual(errors, {
      name: 'Ingresá el nombre del cliente.',
      phone: 'El teléfono debe tener entre 6 y 15 dígitos.',
    })
    assert.equal(submitted, undefined)
    assert.equal(values.addressNotes, 'Llamar al llegar')

    const valid = { name: 'Ana', phone: '123456', address: '', addressNotes: '' }
    validation.submitCustomerForm(event, valid, () => {}, (nextValues) => { submitted = nextValues })
    assert.strictEqual(submitted, valid)
  })

  await suite.test('restablecer vuelve a los valores iniciales y elimina errores', () => {
    const initialValues = { name: 'Ana', phone: '123456', address: '', addressNotes: '' }
    const changed = formState.customerFormReducer(
      formState.createCustomerFormState(initialValues),
      { type: 'change', field: 'name', value: 'Otro nombre' },
    )
    const invalid = formState.customerFormReducer(changed, {
      type: 'validate', errors: { phone: 'Teléfono inválido' },
    })
    const reset = formState.customerFormReducer(invalid, { type: 'reset', values: initialValues })

    assert.deepEqual(reset, { values: initialValues, errors: {} })
    assert.notStrictEqual(reset.values, initialValues)
  })
})
