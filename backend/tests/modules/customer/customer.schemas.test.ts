import { describe, expect, it } from "vitest";
import {
  createCustomerSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from "../../../src/modules/customer/customer.schemas.js";

describe("customer schemas", () => {
  it.each([
    ["+54 (291) 411-1111", "2914111111"],
    [" 0291-4111111 ", "02914111111"],
    ["5492914111111", "5492914111111"],
    ["00542914111111", "00542914111111"],
  ])("normaliza %s como %s", (phone, expected) => {
    expect(createCustomerSchema.parse({ name: " Juan ", phone })).toEqual({
      name: "Juan", phone: expected,
    });
    expect(updateCustomerSchema.parse({ phone })).toEqual({ phone: expected });
    expect(listCustomersQuerySchema.parse({ phone })).toEqual({ phone: expected });
  });

  it.each(["12345", "1234567890123456", "+55 2914111111", "291abc4111111", "+54", 2914111111])(
    "rechaza el telefono invalido %s",
    (phone) => {
      expect(createCustomerSchema.safeParse({ name: "Juan", phone }).success).toBe(false);
      expect(updateCustomerSchema.safeParse({ phone }).success).toBe(false);
      expect(listCustomersQuerySchema.safeParse({ phone }).success).toBe(false);
    },
  );

  it("valida campos de creacion y actualizacion parcial", () => {
    const phone = "2914111111";
    for (const name of ["", "  ", "a".repeat(101)]) {
      expect(createCustomerSchema.safeParse({ name, phone }).success).toBe(false);
    }
    expect(createCustomerSchema.safeParse({ name: "Juan" }).success).toBe(false);
    expect(createCustomerSchema.safeParse({ name: "Juan", phone, businessId: 1 }).success).toBe(false);
    expect(updateCustomerSchema.safeParse({}).success).toBe(false);
    expect(updateCustomerSchema.safeParse({ address: " " }).success).toBe(false);
    expect(updateCustomerSchema.safeParse({ address: "a".repeat(501) }).success).toBe(false);
    expect(updateCustomerSchema.safeParse({ addressNotes: "a".repeat(501) }).success).toBe(false);
    expect(updateCustomerSchema.parse({ address: null, addressNotes: null })).toEqual({
      address: null, addressNotes: null,
    });
  });

  it("permite combinar prefijo y nombre y normaliza el prefijo", () => {
    expect(listCustomersQuerySchema.parse({
      phonePrefix: "+54 (0291)", name: " Perez ", limit: "100",
    })).toEqual({ phonePrefix: "0291", name: "Perez", limit: 100 });
    expect(listCustomersQuerySchema.parse({ phonePrefix: "0" })).toEqual({ phonePrefix: "0" });
  });

  it.each(["name", "address", "addressNotes"])(
    "rechaza caracteres nulos en %s al crear o actualizar",
    (field) => {
      const value = "Juan\u0000Perez";
      const created = createCustomerSchema.safeParse({
        name: "Juan", phone: "2914111111", [field]: value,
      });
      const updated = updateCustomerSchema.safeParse({ [field]: value });
      for (const result of [created, updated]) {
        expect(result.success).toBe(false);
        expect(result.error?.issues).toEqual(
          expect.arrayContaining([expect.objectContaining({ path: [field] })]),
        );
      }
    },
  );

  it("rechaza caracteres nulos en el filtro de nombre", () => {
    const result = listCustomersQuerySchema.safeParse({ name: "Juan\u0000Perez" });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: ["name"] })]),
    );
  });

  it.each([
    { phone: "2914111111", phonePrefix: "29" },
    { phone: "2914111111", name: "Juan" },
    { phonePrefix: "" }, { phonePrefix: "+54" }, { name: " " },
    { limit: "0" }, { limit: "101" }, { limit: "1.5" },
    { limit: ["2", "3"] }, { unknown: "value" },
  ])("rechaza filtros invalidos %j", (query) => {
    expect(listCustomersQuerySchema.safeParse(query).success).toBe(false);
  });
});
