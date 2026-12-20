import { ConflictError, NotFoundError, ValidationError } from "../../shared/errors/AppError.js";

import type { BusinessRepository } from "../business/business.repository.js";
import type { CustomerRepository } from "../customer/customer.repository.js";
import type { ProductVariantRepository } from "../product-variant/product-variant.repository.js";

import type {
  NewOrder,
  Order,
  OrderRepository,
  OrderStatus,
} from "./order.repository.js";

import type { CreateOrderInput } from "./order.schemas.js";

type Dependencies = {
  businesses: BusinessRepository;
  customers: CustomerRepository;
  variants: ProductVariantRepository;
  orders: OrderRepository;
};

const allowedTransitions: Record<OrderStatus, readonly OrderStatus[]> = {
  IN_PROGRESS: ["READY", "CANCELLED"],
  READY: ["DELIVERED", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export function createOrderService({
  businesses,
  customers,
  variants,
  orders,
}: Dependencies) {
  async function create(
    businessId: number,
    input: CreateOrderInput,
  ): Promise<Order> {
    const business = await businesses.findById(businessId);

    if (!business) {
      throw new NotFoundError("Negocio no encontrado");
    }

    const fulfillmentType = input.fulfillmentType ?? "PICKUP";
    const customerId = input.customerId ?? null;
    const customer = customerId === null ? null : await customers.findById(businessId, customerId);
    if (customerId !== null && !customer) {
      throw new NotFoundError("Cliente no encontrado");
    }

    const customerName = customer ? customer.name : input.customerName ?? null;
    const customerPhone = customer ? customer.phone : input.customerPhone ?? null;
    const deliveryAddress = input.deliveryAddress !== undefined
      ? input.deliveryAddress : customer?.address ?? null;
    const deliveryNotes = input.deliveryNotes !== undefined
      ? input.deliveryNotes : customer?.addressNotes ?? null;

    if (fulfillmentType === "DELIVERY") {
      const details = [];
      if (!customerName?.trim()) details.push({ path: "customerName", message: "El nombre es obligatorio" });
      if (!customerPhone) details.push({ path: "customerPhone", message: "El telefono es obligatorio" });
      if (!deliveryAddress?.trim()) details.push({ path: "deliveryAddress", message: "La direccion es obligatoria" });
      if (details.length > 0) {
        throw new ValidationError("Datos de entrega incompletos", details);
      }
    }

    const variantIds = input.items.map((item) => item.variantId);

    const foundVariants = await variants.findOrderableByIds(
      businessId,
      variantIds,
    );

    const variantsById = new Map(
      foundVariants.map((variant) => [variant.id, variant]),
    );

    for (const item of input.items) {
      const variant = variantsById.get(item.variantId);

      if (!variant) {
        throw new NotFoundError(`Variante no encontrada: ${item.variantId}`);
      }

      if (!variant.active) {
        throw new ConflictError(
          `La variante ${item.variantId} no está disponible para la venta`,
        );
      }
    }

    const orderItems: NewOrder["items"] = input.items.map((item) => {
      const variant = variantsById.get(item.variantId)!;

      return {
        variantId: variant.id,
        productName: variant.productName,
        variantName: variant.variantName,
        quantity: item.quantity,
        unitPriceCents: variant.priceCents,
      };
    });

    const newOrder: NewOrder = {
      source: "LOCAL",
      status: "IN_PROGRESS",
      fulfillmentType,
      customerId,
      customerName,
      customerPhone,
      deliveryAddress,
      deliveryNotes,
      items: orderItems,
    };

    return orders.create(businessId, newOrder);
  }

  async function list(
    businessId: number,
    filters: { status?: OrderStatus } = {},
  ): Promise<Order[]> {
    const business = await businesses.findById(businessId);

    if (!business) {
      throw new NotFoundError("Negocio no encontrado");
    }

    return orders.list(businessId, filters);
  }

  async function updateStatus(
    businessId: number,
    orderId: number,
    newStatus: OrderStatus,
  ): Promise<Order> {
    const business = await businesses.findById(businessId);

    if (!business) {
      throw new NotFoundError("Negocio no encontrado");
    }

    const order = await orders.findById(businessId, orderId);

    if (!order) {
      throw new NotFoundError("Pedido no encontrado");
    }

    const allowed = order.status === "READY" && order.fulfillmentType === "DELIVERY"
      ? ["OUT_FOR_DELIVERY", "CANCELLED"]
      : allowedTransitions[order.status];

    if (!allowed.includes(newStatus)) {
      throw new ConflictError(
        `No se puede cambiar el estado de ${order.status} a ${newStatus}`,
      );
    }

    const updatedOrder = await orders.updateStatus(
      businessId,
      orderId,
      order.status,
      newStatus,
    );

    if (!updatedOrder) {
      throw new ConflictError(
        "El pedido cambió de estado mientras se actualizaba",
      );
    }

    return updatedOrder;
  }

  return {
    create,
    list,
    updateStatus,
  };
}

export type OrderService = ReturnType<typeof createOrderService>;
