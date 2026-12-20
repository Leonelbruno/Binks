import type { Request, Response } from "express";
import {
  businessParamsSchema,
  customerParamsSchema,
  createCustomerSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from "./customer.schemas.js";
import type { CustomerService } from "./customer.service.js";

export function createCustomerController(service: CustomerService) {
  async function list(req: Request, res: Response): Promise<void> {
    const { businessId } = businessParamsSchema.parse(req.params);
    const filters = listCustomersQuerySchema.parse(req.query);
    const customers = await service.list(businessId, filters);
    res.json({ data: customers });
  }

  async function getById(req: Request, res: Response): Promise<void> {
    const { businessId, customerId } = customerParamsSchema.parse(req.params);
    const customer = await service.getById(businessId, customerId);
    res.json({ data: customer });
  }

  async function create(req: Request, res: Response): Promise<void> {
    const { businessId } = businessParamsSchema.parse(req.params);
    const input = createCustomerSchema.parse(req.body);
    const customer = await service.create(businessId, input);
    res.status(201).json({ data: customer });
  }

  async function update(req: Request, res: Response): Promise<void> {
    const { businessId, customerId } = customerParamsSchema.parse(req.params);
    const input = updateCustomerSchema.parse(req.body);
    const customer = await service.update(businessId, customerId, input);
    res.json({ data: customer });
  }

  return { list, getById, create, update };
}

export type CustomerController = ReturnType<typeof createCustomerController>;
