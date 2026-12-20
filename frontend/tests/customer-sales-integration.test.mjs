import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

const customer = {
  id: 15, businessId: 42, name: 'Juan Pérez', phone: '02914111111',
  address: 'Alsina 123', addressNotes: 'Timbre', createdAt: '', updatedAt: '',
}
const items = [{ variantId: 7, quantity: 2, unitPriceCents: 100 }]

test('integración de clientes y Caja', async (suite) => {
  const originalUrl = process.env.VITE_API_URL
  const originalFetch = globalThis.fetch
  process.env.VITE_API_URL = 'https://api.example.test/'
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  suite.after(async () => {
    if (originalUrl === undefined) delete process.env.VITE_API_URL
    else process.env.VITE_API_URL = originalUrl
    globalThis.fetch = originalFetch
    await server.close()
  })
  const { searchCustomers, createCustomer } = await server.ssrLoadModule('/src/features/customers/services/customer.service.ts')
  const { initialOrderCustomer, orderCustomerReducer, buildOrderRequest, confirmOrderOnce,
    searchOrderCustomers, clearOrderCustomerSearch, registerOrderCustomerOnce } =
    await server.ssrLoadModule('/src/features/sales/hooks/useOrderCustomer.ts')
  const { orderNavigationBlocker, protectOrderUnload } =
    await server.ssrLoadModule('/src/features/sales/hooks/useOrderNavigationGuard.ts')
  const { dispatchOrderAction, orderReducer } = await server.ssrLoadModule('/src/features/sales/hooks/useCurrentOrder.ts')

  await suite.test('registro abierto bloquea POST, cancelar conserva datos manuales y habilita confirmar', async () => {
    let state = orderCustomerReducer(initialOrderCustomer(), { type: 'change', field: 'address', value: 'Mitre 456' })
    state = orderCustomerReducer(state, { type: 'openRegistration' })
    const lock = { current: false }
    let calls = 0
    globalThis.fetch = async () => {
      calls++
      return Response.json({ data: { orderNumber: 120 } }, { status: 201 })
    }
    const callbacks = { onPending() {}, onSuccess() {}, onError(error) { throw error } }
    await confirmOrderOnce(lock, 42, state, items, callbacks)
    assert.equal(calls, 0)
    assert.equal(state.registrationOpen, true)
    state = orderCustomerReducer(state, { type: 'cancelRegistration' })
    assert.equal(state.registrationOpen, false)
    assert.equal(state.values.address, 'Mitre 456')
    await confirmOrderOnce(lock, 42, state, items, callbacks)
    assert.equal(calls, 1)
  })

  await suite.test('router bloquea navegación y Atrás durante confirmación, libera tras finalizar', async () => {
    const lock = { current: false }
    const router = createMemoryRouter([
      { path: '/caja' }, { path: '/pedidos' }, { path: '/clientes' },
    ], { initialEntries: ['/pedidos', '/caja'], initialIndex: 1 })
    try {
      router.getBlocker('order', orderNavigationBlocker(() => lock.current))
      let finish
      globalThis.fetch = () => new Promise((resolve) => { finish = resolve })
      const pending = confirmOrderOnce(lock, 42, initialOrderCustomer(), items, {
        onPending() {}, onSuccess() {}, onError() {},
      })
      await router.navigate('/clientes')
      assert.equal(router.state.location.pathname, '/caja')
      assert.equal(router.state.blockers.get('order').state, 'blocked')
      router.state.blockers.get('order').reset()
      await router.navigate(-1)
      assert.equal(router.state.location.pathname, '/caja')
      assert.equal(router.state.blockers.get('order').state, 'blocked')
      router.state.blockers.get('order').reset()
      const unload = { prevented: false, returnValue: undefined, preventDefault() { this.prevented = true } }
      protectOrderUnload(() => lock.current, unload)
      assert.equal(unload.prevented, true)
      assert.equal(unload.returnValue, '')
      finish(Response.json({ error: { code: 'VALIDATION_ERROR', message: 'Revisá los datos' } }, { status: 400 }))
      await pending
      assert.equal(lock.current, false)
      const unlocked = { prevented: false, preventDefault() { this.prevented = true } }
      protectOrderUnload(() => lock.current, unlocked)
      assert.equal(unlocked.prevented, false)
      await router.navigate('/clientes')
      assert.equal(router.state.location.pathname, '/clientes')
    } finally {
      router.dispose()
    }
  })

  await suite.test('búsquedas desordenadas y selección invalidan respuestas pendientes', async () => {
    const controller = { current: null }
    const pending = []
    const updates = []
    const update = (state) => updates.push(state)
    globalThis.fetch = (url, options) => new Promise((resolve) => pending.push({ resolve, signal: options.signal }))
    const first = searchOrderCustomers(42, { name: 'Juan' }, controller, update)
    const second = searchOrderCustomers(42, { name: 'Ana' }, controller, update)
    assert.equal(pending[0].signal.aborted, true)
    const ana = { ...customer, id: 16, name: 'Ana' }
    pending[1].resolve(Response.json({ data: [ana] }))
    await second
    pending[0].resolve(Response.json({ data: [customer] }))
    await first
    assert.deepEqual(updates.at(-1), { status: 'success', customers: [ana] })
    const third = searchOrderCustomers(42, { name: 'Otro' }, controller, update)
    clearOrderCustomerSearch(controller, update)
    const selected = orderCustomerReducer(initialOrderCustomer(), { type: 'select', customer: ana })
    pending[2].resolve(Response.json({ data: [customer] }))
    await third
    assert.equal(pending[2].signal.aborted, true)
    assert.deepEqual(updates.at(-1), { status: 'idle' })
    assert.equal(selected.customer.id, 16)
  })

  await suite.test('registro pendiente evita duplicados, 409 mantiene registro y éxito selecciona cliente', async () => {
    let state = orderCustomerReducer(initialOrderCustomer(), { type: 'openRegistration' })
    const lock = { current: false }
    const draft = { name: 'Juan Pérez', phone: '02914111111', address: 'Alsina 123', addressNotes: 'Timbre' }
    const originalDraft = { ...draft }
    let calls = 0
    let finish
    let error
    const callbacks = {
      onPending() {},
      onError: (message) => { error = message },
      onSuccess: (registered) => { state = orderCustomerReducer(state, { type: 'select', customer: registered }) },
    }
    const router = createMemoryRouter([{ path: '/caja' }, { path: '/clientes' }], { initialEntries: ['/caja'] })
    suite.after(() => router.dispose())
    router.getBlocker('registration', orderNavigationBlocker(() => lock.current || state.registrationOpen))
    globalThis.fetch = (url, options) => {
      calls++
      assert.deepEqual(JSON.parse(options.body), draft)
      return new Promise((resolve) => { finish = resolve })
    }
    const first = registerOrderCustomerOnce(lock, 42, draft, callbacks)
    assert.equal(await registerOrderCustomerOnce(lock, 42, draft, callbacks), false)
    assert.equal(calls, 1)
    await router.navigate('/clientes')
    assert.equal(router.state.location.pathname, '/caja')
    assert.equal(router.state.blockers.get('registration').state, 'blocked')
    router.state.blockers.get('registration').reset()
    finish(Response.json({ error: { code: 'CONFLICT', message: 'Teléfono duplicado' } }, { status: 409 }))
    assert.equal(await first, false)
    assert.equal(error, 'Teléfono duplicado')
    assert.equal(state.registrationOpen, true)
    assert.deepEqual(draft, originalDraft)
    await router.navigate('/clientes')
    assert.equal(router.state.location.pathname, '/caja')
    router.state.blockers.get('registration').reset()
    const retry = registerOrderCustomerOnce(lock, 42, draft, callbacks)
    finish(Response.json({ data: customer }, { status: 201 }))
    assert.equal(await retry, true)
    assert.equal(state.registrationOpen, false)
    assert.equal(state.customer.id, customer.id)
    assert.equal(state.values.address, customer.address)
    await router.navigate('/clientes')
    assert.equal(router.state.location.pathname, '/clientes')
  })

  await suite.test('400 y 404 conservan el carrito y bloquean todas las mutaciones mientras se confirma', async () => {
    const product = { variantId: 7, quantity: 2, productName: 'Pollo', variantName: 'Entero', unitPriceCents: 100 }
    let cart = [product]
    const lock = { current: false }
    const state = orderCustomerReducer(initialOrderCustomer(), { type: 'select', customer })
    const dispatch = (action) => { cart = orderReducer(cart, action) }
    for (const status of [400, 404]) {
      let finish
      let error
      globalThis.fetch = () => new Promise((resolve) => { finish = resolve })
      const pending = confirmOrderOnce(lock, 42, state, cart, {
        onPending() {}, onSuccess() { assert.fail('No debe limpiar el pedido') }, onError(received) { error = received },
      })
      for (const action of [
        { type: 'add', item: product }, { type: 'increase', variantId: 7 },
        { type: 'decrease', variantId: 7 }, { type: 'remove', variantId: 7 }, { type: 'clear' },
      ]) dispatchOrderAction(lock, dispatch, action)
      assert.deepEqual(cart, [product])
      finish(Response.json({ error: { code: status === 400 ? 'VALIDATION_ERROR' : 'NOT_FOUND', message: 'Error' } }, { status }))
      await pending
      assert.equal(error.status, status)
      assert.deepEqual(cart, [product])
      assert.equal(state.customer.id, 15)
    }
    dispatchOrderAction(lock, dispatch, { type: 'increase', variantId: 7 })
    assert.equal(cart[0].quantity, 3)
  })

  await suite.test('búsqueda codifica nombre, teléfono exacto y prefijo', async () => {
    for (const filters of [{ name: 'Juan Pérez & hijos' }, { phone: '+54 (0291) 411-1111' }, { phonePrefix: '0291', limit: 10 }]) {
      const controller = new AbortController()
      globalThis.fetch = async (url, options) => {
        const parsed = new URL(url)
        assert.equal(parsed.pathname, '/api/businesses/42/customers')
        assert.deepEqual(Object.fromEntries(parsed.searchParams), Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, String(value)])))
        assert.equal(options.signal, controller.signal)
        return Response.json({ data: [customer] })
      }
      assert.deepEqual(await searchCustomers(42, filters, controller.signal), [customer])
    }
    globalThis.fetch = async () => Response.json({ data: [] })
    assert.deepEqual(await searchCustomers(42, { name: 'Ausente' }), [])
  })

  await suite.test('registro usa POST, devuelve cliente y conserva errores HTTP', async () => {
    const input = { name: customer.name, phone: customer.phone, address: customer.address }
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://api.example.test/api/businesses/42/customers')
      assert.equal(options.method, 'POST')
      assert.deepEqual(JSON.parse(options.body), input)
      return Response.json({ data: customer }, { status: 201 })
    }
    const registered = await createCustomer(42, input)
    const state = orderCustomerReducer(initialOrderCustomer(), { type: 'select', customer: registered })
    assert.equal(state.customer.id, 15)
    assert.equal(state.values.address, 'Alsina 123')
    globalThis.fetch = async () => Response.json({ error: { code: 'CONFLICT', message: 'Teléfono duplicado' } }, { status: 409 })
    await assert.rejects(createCustomer(42, input), { status: 409, code: 'CONFLICT' })
  })

  await suite.test('PICKUP conserva compatibilidad, selección y cambios de modalidad', () => {
    let state = initialOrderCustomer()
    assert.deepEqual(buildOrderRequest(state, items), { items: [{ variantId: 7, quantity: 2 }] })
    state = orderCustomerReducer(state, { type: 'select', customer })
    assert.deepEqual(buildOrderRequest(state, items), { customerId: 15, items: [{ variantId: 7, quantity: 2 }] })
    state = orderCustomerReducer(state, { type: 'fulfillment', value: 'DELIVERY' })
    assert.deepEqual(buildOrderRequest(state, items), {
      fulfillmentType: 'DELIVERY', customerId: 15, items: [{ variantId: 7, quantity: 2 }],
    })
    state = orderCustomerReducer(state, { type: 'change', field: 'address', value: 'Mitre 456' })
    state = orderCustomerReducer(state, { type: 'change', field: 'addressNotes', value: '' })
    state = orderCustomerReducer(state, { type: 'fulfillment', value: 'PICKUP' })
    state = orderCustomerReducer(state, { type: 'fulfillment', value: 'DELIVERY' })
    assert.deepEqual(buildOrderRequest(state, items), {
      fulfillmentType: 'DELIVERY', customerId: 15, deliveryAddress: 'Mitre 456', deliveryNotes: null,
      items: [{ variantId: 7, quantity: 2 }],
    })
    assert.equal(customer.address, 'Alsina 123')
    state = orderCustomerReducer(state, { type: 'select', customer: { ...customer, id: 16, address: null, addressNotes: null } })
    assert.equal(state.values.address, '')
    assert.equal(state.values.addressNotes, '')
    assert.throws(() => buildOrderRequest(state, items), /dirección/)
  })

  await suite.test('DELIVERY manual valida los obligatorios y normaliza teléfono', () => {
    let state = orderCustomerReducer(initialOrderCustomer(), { type: 'fulfillment', value: 'DELIVERY' })
    assert.throws(() => buildOrderRequest(state, items), /nombre/)
    for (const [field, value] of Object.entries({ name: ' Ana ', phone: '+54 (0291) 411-1111', address: ' Alsina 123 ' })) {
      state = orderCustomerReducer(state, { type: 'change', field, value })
    }
    assert.deepEqual(buildOrderRequest(state, items), {
      fulfillmentType: 'DELIVERY', customerName: 'Ana', customerPhone: '02914111111',
      deliveryAddress: 'Alsina 123', deliveryNotes: null, items: [{ variantId: 7, quantity: 2 }],
    })
    state = orderCustomerReducer(state, { type: 'change', field: 'phone', value: '123' })
    assert.throws(() => buildOrderRequest(state, items), /teléfono/)
  })

  await suite.test('confirmación bloquea duplicados, conserva estado ante error y limpia tras éxito', async () => {
    let state = orderCustomerReducer(initialOrderCustomer(), { type: 'select', customer })
    let cart = items
    const lock = { current: false }
    let calls = 0
    let resolveResponse
    let success = 0
    let failure
    const pending = []
    const callbacks = {
      onPending: (value) => pending.push(value),
      onSuccess: (number) => {
        success = number
        state = orderCustomerReducer(state, { type: 'reset' })
        cart = []
      },
      onError: (error) => { failure = error },
    }
    globalThis.fetch = async (url, options) => {
      calls++
      assert.equal(url, 'https://api.example.test/api/businesses/42/orders')
      assert.deepEqual(JSON.parse(options.body), { customerId: 15, items: [{ variantId: 7, quantity: 2 }] })
      return new Promise((resolve) => { resolveResponse = resolve })
    }
    const first = confirmOrderOnce(lock, 42, state, cart, callbacks)
    await confirmOrderOnce(lock, 42, state, cart, callbacks)
    assert.equal(calls, 1)
    resolveResponse(Response.json({ error: { code: 'CONFLICT', message: 'Conflicto' } }, { status: 409 }))
    await first
    assert.equal(failure.code, 'CONFLICT')
    assert.equal(state.customer.id, 15)
    assert.equal(cart.length, 1)
    assert.equal(lock.current, false)
    const retry = confirmOrderOnce(lock, 42, state, cart, callbacks)
    resolveResponse(Response.json({ data: { orderNumber: 120 } }, { status: 201 }))
    await retry
    assert.equal(success, 120)
    assert.deepEqual(state, initialOrderCustomer())
    assert.deepEqual(cart, [])
    assert.deepEqual(pending, [true, false, true, false])
  })

  await suite.test('sección reutiliza selector y muestra datos efectivos del cliente', async () => {
    const { default: OrderCustomerSection } = await server.ssrLoadModule('/src/features/sales/components/OrderCustomerSection/OrderCustomerSection.tsx')
    const state = orderCustomerReducer(orderCustomerReducer(initialOrderCustomer(), { type: 'select', customer }), { type: 'fulfillment', value: 'DELIVERY' })
    const markup = renderToStaticMarkup(createElement(OrderCustomerSection, {
      orderCustomer: { state, searchState: { status: 'idle' } }, disabled: true,
    }))
    assert.match(markup, /Cliente y entrega/)
    assert.match(markup, /Juan Pérez/)
    assert.match(markup, /value="Alsina 123"/)
    assert.match(markup, /<fieldset[^>]*disabled=""/)
  })

  await suite.test('registro abierto oculta búsqueda y datos manuales, deshabilita confirmar y vaciar', async () => {
    const { default: OrderCustomerSection } = await server.ssrLoadModule('/src/features/sales/components/OrderCustomerSection/OrderCustomerSection.tsx')
    const { default: CurrentOrderPanel } = await server.ssrLoadModule('/src/features/sales/components/CurrentOrderPanel/CurrentOrderPanel.tsx')
    const state = orderCustomerReducer(orderCustomerReducer(initialOrderCustomer(), { type: 'fulfillment', value: 'DELIVERY' }), { type: 'openRegistration' })
    const registration = renderToStaticMarkup(createElement(OrderCustomerSection, {
      orderCustomer: { state, searchState: { status: 'idle' } },
    }))
    assert.match(registration, /Guardar cliente/)
    assert.match(registration, /Cancelar registro/)
    assert.doesNotMatch(registration, /order-manual-name|order-delivery-address|order-customer-query/)
    const panel = renderToStaticMarkup(createElement(CurrentOrderPanel, {
      items, registrationOpen: true,
      onIncrease() {}, onDecrease() {}, onRemove() {}, onClear() {}, onConfirm() {},
    }))
    assert.match(panel, /<button[^>]*disabled=""[^>]*>Confirmar pedido<\/button>/)
    assert.match(panel, /<button[^>]*disabled=""[^>]*>Vaciar pedido<\/button>/)
  })
})
