import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { createServer } from 'vite'

const routes = [
  ['/caja', 'Caja'],
  ['/pedidos', 'Pedidos'],
  ['/repartidores', 'Repartidores'],
  ['/clientes', 'Clientes'],
  ['/productos', 'Productos'],
  ['/facturacion', 'Facturación'],
  ['/configuracion', 'Configuración'],
]

test('AppLayout mantiene una navegación compartida para las rutas de la aplicación', async (suite) => {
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

  const { appRoutes } = await server.ssrLoadModule('/src/app/routes.tsx')
  const navItems = (await server.ssrLoadModule('/src/layouts/AppLayout/navItems.ts')).navItems

  await suite.test('cada ruta registrada renderiza su sección y marca un único enlace activo', async (t) => {
    assert.deepEqual(navItems.map(({ label }) => label), routes.map(([, label]) => label))
    const registeredPaths = appRoutes[0].children
      .map(({ path }) => path)
      .filter((path) => path && path !== '*')
    assert.deepEqual(navItems.map(({ path }) => path.slice(1)), registeredPaths)

    for (const [path, label] of routes) {
      await t.test(`${path} renderiza ${label}`, () => {
        const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
        try {
          const markup = renderToStaticMarkup(createElement(RouterProvider, { router }))
          const anchors = [...markup.matchAll(/<a\b[^>]*>/g)].map(([anchor]) => anchor)
          const activeAnchors = anchors.filter((anchor) => anchor.includes('aria-current="page"'))
          const activeAnchor = activeAnchors[0]
          const activeLinkIndex = activeAnchor ? markup.indexOf(activeAnchor) : -1
          const activeLinkEnd = activeLinkIndex >= 0 ? markup.indexOf('</a>', activeLinkIndex) + 4 : -1
          const activeLink = activeLinkIndex >= 0 && activeLinkEnd >= 0
            ? markup.slice(activeLinkIndex, activeLinkEnd)
            : ''

          assert.equal([...markup.matchAll(/<nav\b[^>]*aria-label="Principal"/g)].length, 1)
          assert.equal([...markup.matchAll(/>Binks<\/span>/g)].length, 1)
          assert.equal(activeAnchors.length, 1)
          assert.ok(activeAnchor?.includes(`href="${path}"`))
          assert.ok(activeLink.includes(label))
          assert.match(markup, new RegExp(`<h1[^>]*>${label}<\\/h1>`))
        } finally {
          router.dispose()
        }
      })
    }
  })

  await suite.test('la ruta padre de AppLayout se mantiene al navegar entre secciones', async () => {
    const router = createMemoryRouter(appRoutes, { initialEntries: ['/pedidos'] })
    try {
      const rootRoute = router.state.matches[0].route
      const providerElement = rootRoute.element
      const layoutElement = providerElement.props.children
      assert.equal(providerElement.type.name, 'OrdersFilterProvider')
      assert.equal(layoutElement.type.name, 'AppLayout')

      await router.navigate('/clientes')
      assert.equal(router.state.matches[0].route.id, rootRoute.id)
      assert.strictEqual(router.state.matches[0].route.element, providerElement)
      const customersMarkup = renderToStaticMarkup(createElement(RouterProvider, { router }))
      assert.match(customersMarkup, /<h1>Clientes<\/h1>/)
      assert.match(customersMarkup, /<a aria-current="page"[^>]*href="\/clientes"/)

      await router.navigate('/pedidos')
      assert.equal(router.state.matches[0].route.id, rootRoute.id)
      assert.strictEqual(router.state.matches[0].route.element, providerElement)
      const ordersMarkup = renderToStaticMarkup(createElement(RouterProvider, { router }))
      assert.match(ordersMarkup, /<h1 id="orders-title">Pedidos<\/h1>/)
      assert.match(ordersMarkup, /<a aria-current="page"[^>]*href="\/pedidos"/)
      assert.equal(appRoutes.length, 1)
      assert.ok(appRoutes[0].children.some((route) => route.index))
      assert.ok(appRoutes[0].children.some((route) => route.path === '*'))
    } finally {
      router.dispose()
    }
  })
})
