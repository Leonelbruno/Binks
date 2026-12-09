
import type { Request, Response } from "express";

import type { OrderService } from "./order.service.js";
import {
    createOrderSchema,
    listOrdersQuerySchema,
    orderBusinessParamsSchema,
    orderParamsSchema,
    updateOrderStatusSchema,
} from "./order.schemas.js";

export function createOrderController(service: OrderService) {
    async function create(
        req: Request,
        res: Response,
    ): Promise<void> {
        const { businessId } =
            orderBusinessParamsSchema.parse(req.params);

        const input = createOrderSchema.parse(req.body);

        const order = await service.create(
            businessId,
            input,
        );

        res.status(201).json({
            data: order,
        });
    }

    async function list(
        req: Request,
        res: Response,
    ): Promise<void> {
        const { businessId } =
            orderBusinessParamsSchema.parse(req.params);

        const filters = listOrdersQuerySchema.parse(
            req.query,
        );

        const orders = await service.list(
            businessId,
            filters,
        );

        res.status(200).json({
            data: orders,
        });
    }

    async function updateStatus(
        req: Request,
        res: Response,
    ): Promise<void> {
        const { businessId, orderId } =
            orderParamsSchema.parse(req.params);

        const { status } = updateOrderStatusSchema.parse(
            req.body,
        );

        const order = await service.updateStatus(
            businessId,
            orderId,
            status,
        );

        res.status(200).json({
            data: order,
        });
    }

    return {
        create,
        list,
        updateStatus,
    };
}

export type OrderController = ReturnType<
    typeof createOrderController
>;
