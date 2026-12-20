import { ConflictError, NotFoundError } from "../../shared/errors/AppError.js";
import type { BusinessRepository } from "../business/business.repository.js";
import type { Customer, CustomerRepository } from "./customer.repository.js";
import type {
  CreateCustomerInput,
  ListCustomersQuery,
  UpdateCustomerInput,
} from "./customer.schemas.js";

type Dependencies = {
  businesses: BusinessRepository;
  customers: CustomerRepository;
};

function isDuplicatePhoneError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, constraint } = error as { code?: string; constraint?: string };
  return code === "23505" && constraint === "customer_business_id_phone_key";
}

export function createCustomerService({ businesses, customers }: Dependencies) {
  async function assertBusinessExists(businessId: number): Promise<void> {
    const business = await businesses.findById(businessId);
    if (!business) {
      throw new NotFoundError("Negocio no encontrado");
    }
  }

  async function list(
    businessId: number,
    { phone, phonePrefix, name, limit = 20 }: ListCustomersQuery = {},
  ): Promise<Customer[]> {
    await assertBusinessExists(businessId);
    if (phone !== undefined) {
      const customer = await customers.findByPhone(businessId, phone);
      return customer ? [customer] : [];
    }
    return customers.search(businessId, { phonePrefix, name, limit });
  }

  async function getById(businessId: number, customerId: number): Promise<Customer> {
    await assertBusinessExists(businessId);
    const customer = await customers.findById(businessId, customerId);
    if (!customer) {
      throw new NotFoundError("Cliente no encontrado");
    }
    return customer;
  }

  async function create(businessId: number, input: CreateCustomerInput): Promise<Customer> {
    await assertBusinessExists(businessId);
    try {
      return await customers.create(businessId, input);
    } catch (error) {
      if (isDuplicatePhoneError(error)) {
        throw new ConflictError("Ya existe un cliente con ese telefono en este negocio");
      }
      throw error;
    }
  }

  async function update(
    businessId: number,
    customerId: number,
    input: UpdateCustomerInput,
  ): Promise<Customer> {
    await assertBusinessExists(businessId);
    try {
      const customer = await customers.update(businessId, customerId, input);
      if (!customer) {
        throw new NotFoundError("Cliente no encontrado");
      }
      return customer;
    } catch (error) {
      if (isDuplicatePhoneError(error)) {
        throw new ConflictError("Ya existe un cliente con ese telefono en este negocio");
      }
      throw error;
    }
  }

  return { list, getById, create, update };
}

export type CustomerService = ReturnType<typeof createCustomerService>;
