import { describe, expect, it, vi } from "vitest";
import type { BusinessRepository } from "../../../src/modules/business/business.repository.js";
import type { CustomerRepository } from "../../../src/modules/customer/customer.repository.js";
import { createCustomerService } from "../../../src/modules/customer/customer.service.js";

const now = new Date();
const business = { id: 1, name: "Binks", slug: "binks", active: true, createdAt: now, updatedAt: now };
const customer = {
  id: 7, businessId: 1, name: "Juan", phone: "2914111111",
  address: null, addressNotes: null, createdAt: now, updatedAt: now,
};
const input = { name: customer.name, phone: customer.phone };

function setup() {
  const businesses = { findById: vi.fn<BusinessRepository["findById"]>().mockResolvedValue(business) };
  const customers = {
    create: vi.fn<CustomerRepository["create"]>().mockResolvedValue(customer),
    findById: vi.fn<CustomerRepository["findById"]>().mockResolvedValue(customer),
    findByPhone: vi.fn<CustomerRepository["findByPhone"]>().mockResolvedValue(customer),
    search: vi.fn<CustomerRepository["search"]>().mockResolvedValue([customer]),
    update: vi.fn<CustomerRepository["update"]>().mockResolvedValue(customer),
  };
  return { businesses, customers, service: createCustomerService({ businesses, customers }) };
}

describe("customer service", () => {
  it("utiliza la busqueda exacta y devuelve un array incluso sin coincidencias", async () => {
    const { customers, service } = setup();
    expect(await service.list(1, { phone: customer.phone })).toEqual([customer]);
    expect(customers.findByPhone).toHaveBeenCalledWith(1, customer.phone);
    expect(customers.search).not.toHaveBeenCalled();
    customers.findByPhone.mockResolvedValueOnce(null);
    expect(await service.list(1, { phone: "2914999999" })).toEqual([]);
  });

  it("aplica los filtros y el limite predeterminado", async () => {
    const { customers, service } = setup();
    await service.list(1, { phonePrefix: "29", name: "Juan" });
    expect(customers.search).toHaveBeenCalledWith(1, { phonePrefix: "29", name: "Juan", limit: 20 });
    await service.list(1, { limit: 100 });
    expect(customers.search).toHaveBeenLastCalledWith(1, { phonePrefix: undefined, name: undefined, limit: 100 });
  });

  it("verifica la existencia del negocio antes de consultar o escribir clientes", async () => {
    const { businesses, customers, service } = setup();
    businesses.findById.mockResolvedValue(null);
    const operations = [
      service.list(2), service.getById(2, 7), service.create(2, input),
      service.update(2, 7, { name: "Otro" }),
    ];
    for (const operation of operations) {
      await expect(operation).rejects.toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
    }
    for (const method of Object.values(customers)) {
      expect(method).not.toHaveBeenCalled();
    }
  });

  it("devuelve 404 cuando no encuentra al cliente dentro del negocio", async () => {
    const { customers, service } = setup();
    customers.findById.mockResolvedValue(null);
    customers.update.mockResolvedValue(null);
    await expect(service.getById(1, 8)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.update(1, 8, { address: null })).rejects.toMatchObject({ statusCode: 404 });
    expect(customers.findById).toHaveBeenCalledWith(1, 8);
    expect(customers.update).toHaveBeenCalledWith(1, 8, { address: null });
  });

  it("traduce solamente la violacion de unicidad del telefono a CONFLICT", async () => {
    const { customers, service } = setup();
    const duplicate = { code: "23505", constraint: "customer_business_id_phone_key" };
    customers.create.mockRejectedValueOnce(duplicate);
    customers.update.mockRejectedValueOnce(duplicate);
    await expect(service.create(1, input)).rejects.toMatchObject({ statusCode: 409, code: "CONFLICT" });
    await expect(service.update(1, 7, input)).rejects.toMatchObject({ statusCode: 409, code: "CONFLICT" });

    const otherErrors = [
      { code: "23505", constraint: "customer_pkey" },
      { code: "23514", constraint: "customer_phone_format" },
      new Error("Base no disponible"),
    ];
    for (const error of otherErrors) {
      customers.create.mockRejectedValueOnce(error);
      customers.update.mockRejectedValueOnce(error);
      await expect(service.create(1, input)).rejects.toBe(error);
      await expect(service.update(1, 7, input)).rejects.toBe(error);
    }
  });
});
