import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

const orders = [{
  id: 41,
  orderNumber: 204,
  source: 'LOCAL',
  status: 'IN_PROGRESS',
  fulfillmentType: 'PICKUP',
  totalCents: 125000,
  items: [{ variantId: 8, quantity: 1, productName: 'Pollo', variantName: 'Entero' }],
  createdAt: '2026-12-12T12:00:00.000Z',
}]

test('getOrders carga pedidos y permite reintentos tras respuestas exitosas o fallidas', async (t) => {
  const originalUrl = process.env.VITE_API_URL
  const originalBusinessId = process.env.VITE_BUSINESS_ID
  const originalFetch = globalThis.fetch
  process.env.VITE_API_URL = 'https://api.example.test/'
  process.env.VITE_BUSINESS_ID = '42'
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })

  try {
    const { getOrders, updateOrderStatus } = await server.ssrLoadModule('/src/features/orders/services/orders.service.ts')
    const { ApiError } = await server.ssrLoadModule('/src/shared/services/api.ts')
    let requests = 0
    globalThis.fetch = async (url, options) => {
      requests += 1
      assert.equal(url, 'https://api.example.test/api/businesses/42/orders')
      assert.equal(options.method, 'GET')
      assert.ok(options.signal instanceof AbortSignal)

      if (requests === 1 || requests === 3) {
        return Response.json({ data: orders })
      }
      return Response.json({ error: { code: 'TEMPORARY_FAILURE', message: 'Internal detail' } }, { status: 503 })
    }

    await t.test('la primera solicitud devuelve los pedidos', async () => {
      assert.deepEqual(await getOrders(42, new AbortController().signal), orders)
      assert.equal(requests, 1)
    })

    await t.test('una nueva solicitud después del error puede devolver pedidos', async () => {
      await assert.rejects(getOrders(42, new AbortController().signal), (error) => error instanceof ApiError && error.status === 503)
      assert.deepEqual(await getOrders(42, new AbortController().signal), orders)
      assert.equal(requests, 3)
    })

    await t.test('el reintento puede volver a fallar y deja disponible otro intento', async () => {
      await assert.rejects(getOrders(42, new AbortController().signal), (error) => error instanceof ApiError && error.status === 503)
      await assert.rejects(getOrders(42, new AbortController().signal), (error) => error instanceof ApiError && error.status === 503)
      assert.equal(requests, 5)
    })

    await t.test('updateOrderStatus usa el PATCH existente y devuelve el pedido actualizado', async () => {
      const updatedOrder = { ...orders[0], status: 'READY' }
      globalThis.fetch = async (url, options) => {
        assert.equal(url, 'https://api.example.test/api/businesses/42/orders/41/status')
        assert.equal(options.method, 'PATCH')
        assert.deepEqual(JSON.parse(options.body), { status: 'READY' })
        return Response.json({ data: updatedOrder })
      }

      assert.deepEqual(await updateOrderStatus(42, 41, 'READY'), updatedOrder)
    })
  } finally {
    if (originalBusinessId === undefined) delete process.env.VITE_BUSINESS_ID
    else process.env.VITE_BUSINESS_ID = originalBusinessId
    if (originalUrl === undefined) delete process.env.VITE_API_URL
    else process.env.VITE_API_URL = originalUrl
    globalThis.fetch = originalFetch
    await server.close()
  }
})
