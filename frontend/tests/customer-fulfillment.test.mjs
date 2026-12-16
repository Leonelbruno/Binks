import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('formulario de Clientes según modalidad Retiro / Delivery', async (suite) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  suite.after(() => server.close())

  const [{ default: FulfillmentSelector }, { default: CustomerForm }, validation] = await Promise.all([
    server.ssrLoadModule('/src/features/customers/components/FulfillmentSelector/FulfillmentSelector.tsx'),
    server.ssrLoadModule('/src/features/customers/components/CustomerForm/CustomerForm.tsx'),
    server.ssrLoadModule('/src/features/customers/utils/validateCustomerForm.ts'),
  ])

  await suite.test('el selector marca solo la opción elegida', () => {
    const markup = renderToStaticMarkup(createElement(FulfillmentSelector, { value: 'PICKUP', onChange: () => {} }))
    assert.match(markup, /aria-label="Modalidad de entrega"/)
    assert.match(markup, /aria-pressed="true"[^>]*>Retiro</)
    assert.match(markup, /aria-pressed="false"[^>]*>Delivery</)
  })

  await suite.test('Retiro oculta la dirección y Delivery la muestra como obligatoria', () => {
    const pickup = renderToStaticMarkup(createElement(CustomerForm, { fulfillmentType: 'PICKUP' }))
    assert.doesNotMatch(pickup, /customer-address/)
    assert.match(pickup, /customer-phone/)

    const delivery = renderToStaticMarkup(createElement(CustomerForm, { fulfillmentType: 'DELIVERY' }))
    assert.match(delivery, /<input id="customer-address"[^>]*required=""/)
    assert.doesNotMatch(delivery, /Dirección <span>\(opcional\)<\/span>/)
  })

  await suite.test('Delivery exige dirección; Retiro no la valida', () => {
    const withoutAddress = { name: 'Ana', phone: '123456', address: '', addressNotes: '' }
    assert.deepEqual(validation.validateCustomerForm(withoutAddress, 'DELIVERY'), {
      address: 'Ingresá la dirección de entrega.',
    })
    assert.deepEqual(validation.validateCustomerForm(withoutAddress, 'PICKUP'), {})
    assert.deepEqual(validation.validateCustomerForm({ ...withoutAddress, address: '   ' }, 'PICKUP'), {})
  })

  await suite.test('el submit devuelve los errores para poder enfocar el primero', () => {
    const event = { preventDefault() {} }
    const errors = validation.submitCustomerForm(
      event, { name: '', phone: '1', address: '', addressNotes: '' }, () => {}, undefined, 'DELIVERY',
    )
    assert.deepEqual(Object.keys(errors), ['name', 'phone', 'address'])
  })
})
