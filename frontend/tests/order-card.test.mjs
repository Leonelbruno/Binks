import assert from 'node:assert/strict'
import test from 'node:test'
import { Children, createElement, isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const order = {
  id: 7,
  orderNumber: 101,
  source: 'WHATSAPP',
  status: 'IN_PROGRESS',
  fulfillmentType: 'PICKUP',
  totalCents: 1850000,
  createdAt: '2026-12-10T20:05:00.000Z',
  items: [
    { variantId: 1, quantity: 2, productName: 'Pollo', variantName: 'Entero' },
    { variantId: 2, quantity: 1, variantName: 'Mediana' },
    { variantId: 3, quantity: 1 },
  ],
}

function findButtons(element) {
  if (!isValidElement(element)) return []
  if (element.type === 'button') return [element]
  return Children.toArray(element.props.children).flatMap(findButtons)
}

test('OrderCard', async (suite) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  suite.after(() => server.close())
  const { default: OrderCard } = await server.ssrLoadModule('/src/features/orders/components/OrderCard/OrderCard.tsx')

  await suite.test('muestra los datos del pedido y los ítems con nombres opcionales', () => {
    const markup = renderToStaticMarkup(createElement(OrderCard, { order }))
    assert.match(markup, /<article[^>]*aria-label="Pedido #101"/)
    assert.match(markup, /En curso/)
    assert.match(markup, /WhatsApp/)
    assert.match(markup, /Retiro/)
    assert.match(markup, /<time dateTime="2026-12-10T20:05:00.000Z">[^<]+<\/time>/)
    assert.match(markup, /2 × Pollo · Entero/)
    assert.match(markup, /1 × Mediana/)
    assert.match(markup, /1 × Variante #3/)
    assert.match(markup, /\$ 18\.500,00/)
  })

  const transitions = [
    ['IN_PROGRESS', 'PICKUP', ['Marcar como listo', 'Cancelar pedido'], ['READY', 'CANCELLED']],
    ['IN_PROGRESS', 'DELIVERY', ['Marcar como listo', 'Cancelar pedido'], ['READY', 'CANCELLED']],
    ['READY', 'PICKUP', ['Marcar como entregado', 'Cancelar pedido'], ['DELIVERED', 'CANCELLED']],
    ['READY', 'DELIVERY', ['Enviar a reparto', 'Cancelar pedido'], ['OUT_FOR_DELIVERY', 'CANCELLED']],
    ['OUT_FOR_DELIVERY', 'DELIVERY', ['Marcar como entregado'], ['DELIVERED']],
    ['OUT_FOR_DELIVERY', 'PICKUP', ['Marcar como entregado'], ['DELIVERED']],
    ['DELIVERED', 'PICKUP', [], []],
    ['DELIVERED', 'DELIVERY', [], []],
    ['CANCELLED', 'DELIVERY', [], []],
    ['CANCELLED', 'PICKUP', [], []],
  ]

  for (const [status, fulfillmentType, labels, nextStatuses] of transitions) {
    await suite.test(`${status} / ${fulfillmentType} muestra y emite las acciones válidas`, () => {
      const calls = []
      const buttons = findButtons(OrderCard({
        order: { ...order, status, fulfillmentType },
        onStatusChange: (...args) => calls.push(args),
      }))

      assert.deepEqual(buttons.map(({ props }) => props.children), labels)
      for (const { props } of buttons) {
        assert.equal(props.type, 'button')
        assert.equal(props.disabled, false)
        props.onClick()
      }
      assert.deepEqual(calls, nextStatuses.map((nextStatus) => [order.id, nextStatus]))
    })
  }

  await suite.test('deshabilita las acciones durante la actualización o sin callback', () => {
    const idleMarkup = renderToStaticMarkup(createElement(OrderCard, { order }))
    const updatingMarkup = renderToStaticMarkup(createElement(OrderCard, {
      order,
      isUpdating: true,
      onStatusChange() {},
    }))

    assert.match(updatingMarkup, /aria-busy="true"/)
    for (const markup of [idleMarkup, updatingMarkup]) {
      assert.equal([...markup.matchAll(/<button\b[^>]*\bdisabled=""/g)].length, 2)
    }
  })
})
