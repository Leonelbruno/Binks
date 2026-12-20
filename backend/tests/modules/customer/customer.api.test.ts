import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../../src/app.js";
import { closeDatabase, pool } from "../../../src/config/database.js";
import { runMigrations } from "../../../src/database/migrator.js";

const runId = `customer-api-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
const businessIds: number[] = [];

async function newBusiness(): Promise<number> {
  const slug = `${runId}-${businessIds.length}`;
  const { rows } = await pool.query<{ id: number }>(
    "INSERT INTO business (name, slug) VALUES ($1, $1) RETURNING id",
    [slug],
  );
  const id = rows[0]!.id;
  businessIds.push(id);
  return id;
}

function url(businessId: number | string, customerId?: number | string): string {
  const base = `/api/businesses/${businessId}/customers`;
  return customerId === undefined ? base : `${base}/${customerId}`;
}

async function createCustomer(businessId: number, name: string, phone: string) {
  const response = await request(app).post(url(businessId)).send({ name, phone });
  expect(response.status).toBe(201);
  return response.body.data as { id: number; name: string; phone: string };
}

describe("API de clientes", () => {
  beforeAll(async () => {
    await runMigrations(pool);
  });

  afterAll(async () => {
    try {
      if (businessIds.length > 0) {
        await pool.query("DELETE FROM customer WHERE business_id = ANY($1::int[])", [businessIds]);
        await pool.query("DELETE FROM business WHERE id = ANY($1::int[])", [businessIds]);
      }
    } finally {
      await closeDatabase();
    }
  });

  it("POST normaliza y guarda datos y GET obtiene el cliente", async () => {
    const business = await newBusiness();
    const created = await request(app).post(url(business)).send({
      name: " Juan Perez ", phone: "+54 (0291) 411-1111",
      address: " Alsina 123 ", addressNotes: " Timbre ",
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      businessId: business, name: "Juan Perez", phone: "02914111111",
      address: "Alsina 123", addressNotes: "Timbre",
      createdAt: expect.any(String), updatedAt: expect.any(String),
    });
    const found = await request(app).get(url(business, created.body.data.id));
    expect(found.status).toBe(200);
    expect(found.body).toEqual(created.body);
  });

  it("GET busca por telefono exacto normalizado, prefijo y nombre", async () => {
    const business = await newBusiness();
    const other = await newBusiness();
    const ana = await createCustomer(business, "Ana Perez", "2914111111");
    const zoe = await createCustomer(business, "Zoe Perez", "2914222222");
    await createCustomer(business, "Beto", "2914333333");
    await createCustomer(other, "Ana Perez", "2914111111");

    const exact = await request(app).get(url(business)).query({ phone: "+54 (291) 411-1111" });
    expect(exact.status).toBe(200);
    expect(exact.body.data.map((customer: { id: number }) => customer.id)).toEqual([ana.id]);
    const partial = await request(app).get(url(business)).query({ phonePrefix: "2914", name: "PEREZ" });
    expect(partial.status).toBe(200);
    expect(partial.body.data.map((customer: { id: number }) => customer.id)).toEqual([ana.id, zoe.id]);
    const limited = await request(app).get(url(business)).query({ name: "Perez", limit: 1 });
    expect(limited.status).toBe(200);
    expect(limited.body.data).toHaveLength(1);
    const missing = await request(app).get(url(business)).query({ phone: "2914999999" });
    expect(missing.status).toBe(200);
    expect(missing.body).toEqual({ data: [] });
  });

  it("GET lista con limite predeterminado de 20", async () => {
    const business = await newBusiness();
    expect((await request(app).get(url(business))).body).toEqual({ data: [] });
    for (let index = 0; index < 21; index++) {
      await createCustomer(business, `Cliente ${index}`, `29140000${String(index).padStart(2, "0")}`);
    }
    const response = await request(app).get(url(business));
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(20);
    const extended = await request(app).get(url(business)).query({ limit: 100 });
    expect(extended.status).toBe(200);
    expect(extended.body.data).toHaveLength(21);
  });

  it("POST y PATCH devuelven 409 por telefono duplicado normalizado", async () => {
    const business = await newBusiness();
    const other = await newBusiness();
    await createCustomer(business, "Ana", "2914111111");
    const zoe = await createCustomer(business, "Zoe", "2914222222");
    await createCustomer(other, "Ana", "2914111111");
    const duplicate = await request(app).post(url(business)).send({ name: "Otra", phone: "+54 291-4111111" });
    const update = await request(app).patch(url(business, zoe.id)).send({ phone: "(291) 4111111" });
    for (const response of [duplicate, update]) {
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("CONFLICT");
    }
  });

  it("PATCH actualiza solo los campos enviados y permite borrar opcionales", async () => {
    const business = await newBusiness();
    const customer = await createCustomer(business, "Juan", "2914111111");
    const updated = await request(app).patch(url(business, customer.id)).send({
      phone: "+54 (0291) 422-2222", address: "Mitre 456", addressNotes: "Porton",
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      name: "Juan", phone: "02914222222", address: "Mitre 456", addressNotes: "Porton",
    });
    const cleared = await request(app).patch(url(business, customer.id)).send({
      address: null, addressNotes: null,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data).toMatchObject({ name: "Juan", phone: "02914222222", address: null, addressNotes: null });
  });

  it("devuelve 404 para negocio inexistente y clientes de otro negocio", async () => {
    const business = await newBusiness();
    const other = await newBusiness();
    const customer = await createCustomer(other, "Juan", "2914111111");
    const responses = await Promise.all([
      request(app).get(url(2147483647)),
      request(app).get(url(business, customer.id)),
      request(app).patch(url(business, customer.id)).send({ name: "Otro" }),
      request(app).post(url(2147483647)).send({ name: "Juan", phone: "2914111111" }),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("NOT_FOUND");
    }
    const original = await request(app).get(url(other, customer.id));
    expect(original.body.data.name).toBe("Juan");
  });

  it("devuelve 400 para parametros, filtros y bodies invalidos", async () => {
    const business = await newBusiness();
    const customer = await createCustomer(business, "Juan", "2914111111");
    const responses = await Promise.all([
      request(app).get(url("abc")),
      request(app).get(url(business, "0")),
      request(app).get(url(business)).query({ phone: "2914111111", name: "Juan" }),
      request(app).get(url(business)).query({ limit: 101 }),
      request(app).post(url(business)).send({ name: " ", phone: "2914111111" }),
      request(app).post(url(business)).send({ name: "Juan", phone: "+55 2914111111" }),
      request(app).patch(url(business, customer.id)).send({}),
      request(app).patch(url(business, customer.id)).send({ businessId: 99 }),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it.each(["name", "address", "addressNotes"])(
    "POST devuelve 400 si %s contiene un caracter nulo",
    async (field) => {
      const business = await newBusiness();
      const response = await request(app).post(url(business)).send({
        name: "Juan", phone: "2914111111", [field]: "Texto\u0000invalido",
      });
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: field })]),
      );
    },
  );

  it.each(["name", "address", "addressNotes"])(
    "PATCH devuelve 400 si %s contiene un caracter nulo",
    async (field) => {
      const business = await newBusiness();
      const customer = await createCustomer(business, "Juan", "2914111111");
      const response = await request(app).patch(url(business, customer.id)).send({
        [field]: "Texto\u0000invalido",
      });
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: field })]),
      );
    },
  );

  it("GET devuelve 400 si el filtro name contiene un caracter nulo", async () => {
    const business = await newBusiness();
    const response = await request(app).get(url(business)).query({ name: "Juan\u0000Perez" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "name" })]),
    );
  });
});
