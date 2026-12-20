import { Router } from "express";
import type { CustomerController } from "./customer.controller.js";

export function createCustomerRouter(controller: CustomerController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.list);
  router.get("/:customerId", controller.getById);
  router.post("/", controller.create);
  router.patch("/:customerId", controller.update);

  return router;
}
