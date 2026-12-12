import assert from 'node:assert/strict'
import test from 'node:test'
import { Children, createElement, isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createServer } from 'vite'
import { MOCK_ORDERS } from './fixtures/orders.mock.mjs'

function findButtons(element) {
  if (!isValidElement(element)) return []
  if (element.type === 'button') return [element]
  return Children.toArray(element.props.children).flatMap(findButtons)
}

test('flujo frontend de Pedidos', async (suite) => {
  const originalBusinessId = process.env.VITE_BUSINESS_ID
  const originalApiUrl = process.env.VITE_API_URL
  process.env.VITE_BUSINESS_ID = '42'
  process.env.VITE_API_URL = 'https://api.example.test'
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  suite.after(async () => {
    await server.close()
    if (originalBusinessId === undefined) delete process.env.VITE_BUSINESS_ID
    else process.env.VITE_BUSINESS_ID = originalBusinessId
    if (originalApiUrl === undefined) delete process.env.VITE_API_URL
    else process.env.VITE_API_URL = originalApiUrl
  })

  const [{ default: OrdersPage, OrdersPageContent }, { default: OrderStatusTabs }, { default: OrdersList }, { ORDER_STATUS_TABS }, { default: FeedbackMessage }] = await Promise.all([
    server.ssrLoadModule('/src/features/orders/pages/OrdersPage.tsx'),
    server.ssrLoadModule('/src/features/orders/components/OrderStatusTabs/OrderStatusTabs.tsx'),
    server.ssrLoadModule('/src/features/orders/components/OrdersList/OrdersList.tsx'),
    server.ssrLoadModule('/src/features/orders/config/orderStatusTabs.ts'),
    server.ssrLoadModule('/src/shared/components/FeedbackMessage/FeedbackMessage.tsx'),
  ])
  const { default: OrderCard } = await server.ssrLoadModule('/src/features/orders/components/OrderCard/OrderCard.tsx')

  const { default: AppLayout } = await server.ssrLoadModule('/src/layouts/AppLayout/AppLayout.tsx')
  const { OrdersFilterProvider } = await server.ssrLoadModule('/src/features/orders/providers/OrdersFilterProvider.tsx')

  await suite.test('OrdersPage muestra carga accesible antes de recibir los pedidos', () => {
    const markup = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/pedidos'] }, createElement(
      Routes,
      null,
      createElement(Route, { path: '/', element: createElement(OrdersFilterProvider, null, createElement(AppLayout)) },
        createElement(Route, { path: 'pedidos', element: createElement(OrdersPage) }),
      ),
    )))

    assert.match(markup, /<h1 id="orders-title">Pedidos<\/h1>/)
    assert.match(markup, /Seguí cada pedido desde que entra hasta que se entrega/)
    assert.match(markup, /role="status"[^>]*aria-live="polite"/)
    assert.match(markup, /Cargando pedidos…/)
    assert.doesNotMatch(markup, /Filtrar pedidos por estado/)
  })

  await suite.test('FeedbackMessage diferencia carga y error, y conecta la acción de retry', () => {
    const loadingMarkup = renderToStaticMarkup(createElement(FeedbackMessage, null, 'Cargando pedidos…'))
    assert.match(loadingMarkup, /role="status"/)
    assert.match(loadingMarkup, /Cargando pedidos…/)
    assert.doesNotMatch(loadingMarkup, /Reintentar/)

    let retries = 0
    const errorElement = FeedbackMessage({
      error: true,
      onRetry: () => { retries += 1 },
      children: 'No se pudieron cargar los pedidos. Intentá nuevamente.',
    })
    const retryButton = findButtons(errorElement)[0]
    const errorMarkup = renderToStaticMarkup(errorElement)
    assert.match(errorMarkup, /role="alert"/)
    assert.match(errorMarkup, /No se pudieron cargar los pedidos/)
    assert.equal(retryButton.props.children, 'Reintentar')
    retryButton.props.onClick()
    assert.equal(retries, 1)
  })

  await suite.test('OrdersPageContent muestra resultados exitosos, error reintentable y lista vacía como estados distintos', async () => {
    const sharedProps = {
      selectedOrderStatus: 'READY',
      setSelectedOrderStatus() {},
      retry() {},
    }

    const successMarkup = renderToStaticMarkup(createElement(OrdersPageContent, {
      ...sharedProps,
      state: { status: 'success', orders: MOCK_ORDERS },
    }))
    assert.match(successMarkup, /aria-pressed="true">Listos/)
    assert.match(successMarkup, /Pedido #99/)
    assert.doesNotMatch(successMarkup, /Pedido #101/)

    const updatedOrders = MOCK_ORDERS.map((order) => order.id === 1 ? { ...order, status: 'READY' } : order)
    const currentTabMarkup = renderToStaticMarkup(createElement(OrdersPageContent, {
      ...sharedProps,
      selectedOrderStatus: 'IN_PROGRESS',
      state: { status: 'success', orders: updatedOrders },
    }))
    assert.match(currentTabMarkup, /aria-pressed="true">En curso/)
    assert.match(currentTabMarkup, /Pedido #102/)
    assert.doesNotMatch(currentTabMarkup, /Pedido #101/)

    const refreshFailureMarkup = renderToStaticMarkup(createElement(OrdersPageContent, {
      ...sharedProps,
      selectedOrderStatus: 'IN_PROGRESS',
      state: { status: 'success', orders: MOCK_ORDERS, refreshError: true },
    }))
    assert.match(refreshFailureMarkup, /El estado del pedido se actualizó, pero no se pudo actualizar la lista/)
    assert.match(refreshFailureMarkup, /Pedido #101/)
    assert.match(refreshFailureMarkup, /aria-pressed="true">En curso/)

    const updateFailureMarkup = renderToStaticMarkup(createElement(OrdersPageContent, {
      ...sharedProps,
      state: { status: 'success', orders: MOCK_ORDERS },
      statusChangeError: true,
    }))
    assert.match(updateFailureMarkup, /No se pudo actualizar el estado del pedido/)
    assert.match(updateFailureMarkup, /Pedido #99/)

    const errorMarkup = renderToStaticMarkup(createElement(OrdersPageContent, {
      ...sharedProps,
      retry() {},
      state: { status: 'error' },
    }))
    assert.match(errorMarkup, /role="alert"/)
    assert.match(errorMarkup, /No se pudieron cargar los pedidos/)
    assert.match(errorMarkup, /Reintentar/)
    assert.doesNotMatch(errorMarkup, /Pedido #/)

    const emptyMarkup = renderToStaticMarkup(createElement(OrdersPageContent, {
      ...sharedProps,
      selectedOrderStatus: 'CANCELLED',
      state: { status: 'success', orders: MOCK_ORDERS },
    }))
    assert.match(emptyMarkup, /role="status">No hay pedidos cancelados\.<\/p>/)
    assert.doesNotMatch(emptyMarkup, /Cargando pedidos/)

  })

  await suite.test('OrderStatusTabs muestra estados, selección y cantidades y emite la selección', () => {
    const calls = []
    const tabs = OrderStatusTabs({
      selectedStatus: 'READY',
      onSelectStatus: (status) => calls.push(status),
      counts: { IN_PROGRESS: 2, READY: 1, OUT_FOR_DELIVERY: 0, DELIVERED: 4, CANCELLED: 0 },
    })
    const buttons = findButtons(tabs)

    assert.deepEqual(buttons.map(({ props }) => props.children[0]), ORDER_STATUS_TABS.map(({ label }) => label))
    assert.deepEqual(buttons.map(({ props }) => props['aria-pressed']), [false, true, false, false, false])
    assert.deepEqual(buttons.map(({ props }) => props.children[1].props.children), [2, 1, 0, 4, 0])
    buttons[2].props.onClick()
    assert.deepEqual(calls, ['OUT_FOR_DELIVERY'])
  })

  await suite.test('OrderStatusTabs omite cantidades no recibidas y mantiene una etiqueta accesible', () => {
    const markup = renderToStaticMarkup(createElement(OrderStatusTabs, {
      selectedStatus: 'IN_PROGRESS',
      onSelectStatus() {},
    }))

    assert.match(markup, /role="group" aria-label="Filtrar pedidos por estado"/)
    assert.equal([...markup.matchAll(/aria-pressed="true"/g)].length, 1)
    assert.doesNotMatch(markup, /class="[^"]*count/)
  })

  await suite.test('OrdersList muestra pedidos y montos, o un mensaje accesible cuando está vacía', async (t) => {
    await t.test('lista los pedidos recibidos', () => {
      const onStatusChange = () => {}
      const list = OrdersList({
        orders: MOCK_ORDERS.slice(0, 2),
        emptyMessage: 'No hay pedidos.',
        onStatusChange,
        updatingOrderId: 1,
      })
      const cards = Children.toArray(list.props.children).map((item) => Children.only(item.props.children))
      assert.equal(cards[0].type, OrderCard)
      assert.equal(cards[0].props.onStatusChange, onStatusChange)
      assert.equal(cards[0].props.isUpdating, true)
      assert.equal(cards[1].props.isUpdating, false)

      const markup = renderToStaticMarkup(createElement(OrdersList, {
        orders: MOCK_ORDERS.slice(0, 2),
        emptyMessage: 'No hay pedidos.',
      }))

      assert.match(markup, /<ul/)
      assert.match(markup, /aria-label="Pedido #101"/)
      assert.match(markup, /aria-label="Pedido #102"/)
      assert.match(markup, /\$ 18\.500,00/)
      assert.doesNotMatch(markup, /No hay pedidos\./)
    })

    await t.test('informa de forma accesible que no hay pedidos', () => {
      const markup = renderToStaticMarkup(createElement(OrdersList, {
        orders: [],
        emptyMessage: 'No hay pedidos cancelados.',
      }))

      assert.match(markup, /<p[^>]*role="status">No hay pedidos cancelados\.<\/p>/)
      assert.doesNotMatch(markup, /<ul/)
    })
  })

})
