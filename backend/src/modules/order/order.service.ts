
import {
    ConflictError,
    NotFoundError,
} from "../../shared/errors/AppError.js";

import type { BusinessRepository } from "../business/business.repository.js";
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
    variants: ProductVariantRepository;
    orders: OrderRepository;
};

const allowedTransitions: Record<
    OrderStatus,
    readonly OrderStatus[]
> = {
    IN_PROGRESS: ["READY", "CANCELLED"],
    READY: ["OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
    OUT_FOR_DELIVERY: ["DELIVERED"],
    DELIVERED: [],
    CANCELLED: [],
};

export function createOrderService({
    businesses,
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

        const variantIds = input.items.map(
            (item) => item.variantId,
        );

        const foundVariants =
            await variants.findOrderableByIds(
                businessId,
                variantIds,
            );

        const variantsById = new Map(
            foundVariants.map((variant) => [
                variant.id,
                variant,
            ]),
        );

        for (const item of input.items) {
            const variant = variantsById.get(item.variantId);

            if (!variant) {
                throw new NotFoundError(
                    `Variante no encontrada: ${item.variantId}`,
                );
            }

            if (!variant.active) {
                throw new ConflictError(
                    `La variante ${item.variantId} no está disponible para la venta`,
                );
            }
        }

        const orderItems: NewOrder["items"] =
            input.items.map((item) => {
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

        const order = await orders.findById(
            businessId,
            orderId,
        );

        if (!order) {
            throw new NotFoundError("Pedido no encontrado");
        }

        const allowed = allowedTransitions[order.status];

        if (!allowed.includes(newStatus)) {
            throw new ConflictError(
                `No se puede cambiar el estado de ${order.status} a ${newStatus}`,
            );
        }

        const updatedOrder = await orders.updateStatus(
            businessId,
            orderId,
            newStatus,
        );

        if (!updatedOrder) {
            throw new NotFoundError("Pedido no encontrado");
        }

        return updatedOrder;
    }

    return {
        create,
        list,
        updateStatus,
    };
}

export type OrderService = ReturnType<
    typeof createOrderService
>;
