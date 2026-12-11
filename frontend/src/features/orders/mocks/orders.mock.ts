import type { Order } from '../types/order.types'

// Datos de prueba para armar la pantalla sin depender de la API.
// Hay pedidos en casi todos los estados; "Cancelados" queda vacío a propósito para ver el mensaje de lista vacía.
export const MOCK_ORDERS: Order[] = [
  {
    id: 1,
    orderNumber: 101,
    fulfillmentType: 'PICKUP',
    source: 'LOCAL',
    status: 'IN_PROGRESS',
    totalCents: 1850000,
    items: [
      { variantId: 1, quantity: 1, productName: 'Pollo', variantName: 'Entero' },
      { variantId: 7, quantity: 1, productName: 'Gaseosa', variantName: '1,5 L' },
    ],
    createdAt: '2026-12-10T20:05:00.000Z',
  },
  {
    id: 2,
    orderNumber: 102,
    fulfillmentType: 'PICKUP',
    source: 'WHATSAPP',
    status: 'IN_PROGRESS',
    totalCents: 960000,
    items: [{ variantId: 4, quantity: 12, productName: 'Empanadas', variantName: 'Carne' }],
    createdAt: '2026-12-10T20:12:00.000Z',
  },
  {
    id: 3,
    orderNumber: 99,
    fulfillmentType: 'DELIVERY',
    source: 'PEDIDOS_YA',
    status: 'READY',
    totalCents: 1240000,
    items: [{ variantId: 5, quantity: 2, productName: 'Milanesa', variantName: 'Napolitana' }],
    createdAt: '2026-12-10T19:48:00.000Z',
  },
  {
    id: 4,
    orderNumber: 98,
    fulfillmentType: 'DELIVERY',
    source: 'WHATSAPP',
    status: 'OUT_FOR_DELIVERY',
    totalCents: 2100000,
    items: [
      { variantId: 2, quantity: 1, productName: 'Pollo', variantName: '1/2' },
      { variantId: 6, quantity: 1, productName: 'Pizza', variantName: 'Muzzarella' },
    ],
    createdAt: '2026-12-10T19:30:00.000Z',
  },
  {
    id: 5,
    orderNumber: 95,
    fulfillmentType: 'PICKUP',
    source: 'LOCAL',
    status: 'DELIVERED',
    totalCents: 720000,
    items: [{ variantId: 3, quantity: 1, productName: 'Pollo', variantName: '1/4' }],
    createdAt: '2026-12-10T19:02:00.000Z',
  },
]
