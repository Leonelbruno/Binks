import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

test('flujo de cambio de estado y refetch', async (suite) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  suite.after(() => server.close())

  const { createOrderStatusAction } = await server.ssrLoadModule('/src/features/orders/hooks/useOrderStatusChange.ts')

  await suite.test('refetch ocurre después de un cambio exitoso', async () => {
    const calls = []
    const action = createOrderStatusAction(
      async (orderId, status) => { calls.push(['update', orderId, status]) },
      async (force) => { calls.push(['refetch', force]) },
    )

    assert.equal(await action(12, 'READY'), 'updated')
    assert.deepEqual(calls, [['update', 12, 'READY'], ['refetch', true]])
  })

  await suite.test('un error al actualizar no inicia refetch', async () => {
    let refetches = 0
    const action = createOrderStatusAction(
      async () => { throw new Error('fallo simulado') },
      async () => { refetches += 1 },
    )

    assert.equal(await action(12, 'READY'), 'update-error')
    assert.equal(refetches, 0)
  })

  await suite.test('un error de refetch queda diferenciado del resultado de la actualización', async () => {
    let updates = 0
    const action = createOrderStatusAction(
      async () => { updates += 1 },
      async () => { throw new Error('fallo simulado') },
    )

    assert.equal(await action(12, 'READY'), 'refresh-error')
    assert.equal(updates, 1)
  })

  await suite.test('acciones simultáneas no generan actualizaciones o refetch duplicados', async () => {
    let finishUpdate
    let updates = 0
    let refetches = 0
    const pendingUpdate = new Promise((resolve) => { finishUpdate = resolve })
    const action = createOrderStatusAction(
      async () => { updates += 1; await pendingUpdate },
      async () => { refetches += 1 },
    )

    const firstAction = action(12, 'READY')
    assert.equal(await action(12, 'CANCELLED'), 'duplicate')
    finishUpdate()
    assert.equal(await firstAction, 'updated')
    assert.equal(updates, 1)
    assert.equal(refetches, 1)
  })
})
