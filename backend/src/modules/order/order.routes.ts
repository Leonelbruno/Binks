
import { Router } from "express";

import type { OrderController } from "./order.controller.js";

export function createOrderRouter(controller: OrderController) {
    const router = Router({
        mergeParams: true,
    });

    router.get("/", controller.list);
    router.post("/", controller.create);
    router.patch("/:orderId/status", controller.updateStatus);

    return router;
}
