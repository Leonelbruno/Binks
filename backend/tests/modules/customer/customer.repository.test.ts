import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  closeDatabase,
  pool as adminPool,
} from "../../../src/config/database.js";
import { env } from "../../../src/config/env.js";
import { runMigrations } from "../../../src/database/migrator.js";
import { createCustomerRepository } from "../../../src/modules/customer/customer.repository.js";

const schema = `test_customer_repo_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
let db: Pool;
let repo: ReturnType<typeof createCustomerRepository>;
let counter = 0;

async function newBusiness(): Promise<number> {
  counter += 1;
  const slug = `negocio-${counter}`;
  const { rows } = await db.query<{ id: number }>(
    "INSERT INTO business (name, slug) VALUES ($1, $1) RETURNING id",
    [slug],
  );
  return rows[0]!.id;
}

describe("customer repository", () => {
  beforeAll(async () => {
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    db = new Pool({
      connectionString: env.DATABASE_URL,
      options: `-c search_path=${schema}`,
    });
    await runMigrations(db);
    repo = createCustomerRepository(db);
  });

  afterAll(async () => {
    await db.end();
    await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    await closeDatabase();
  });

  it("create guarda el cliente y deja en null los datos opcionales", async () => {
    const business = await newBusiness();

    const customer = await repo.create(business, {
      name: "Juan Perez",
      phone: "2914111111",
    });

    expect(customer).toMatchObject({
      businessId: business,
      name: "Juan Perez",
      phone: "2914111111",
      address: null,
      addressNotes: null,
    });
  });

  it("create rechaza un telefono repetido en el mismo negocio", async () => {
    const business = await newBusiness();
    await repo.create(business, { name: "Juan", phone: "2914111111" });

    await expect(
      repo.create(business, { name: "Otro", phone: "2914111111" }),
    ).rejects.toMatchObject({
      code: "23505",
      constraint: "customer_business_id_phone_key",
    });
  });

  it("findById no devuelve un cliente de otro negocio", async () => {
    const a = await newBusiness();
    const b = await newBusiness();
    const customerOfB = await repo.create(b, {
      name: "Juan",
      phone: "2914111111",
    });

    expect(await repo.findById(a, customerOfB.id)).toBeNull();
    expect(await repo.findById(b, customerOfB.id)).toMatchObject({
      id: customerOfB.id,
    });
  });

  it("findByPhone busca el telefono exacto dentro del negocio", async () => {
    const a = await newBusiness();
    const b = await newBusiness();
    const customer = await repo.create(a, {
      name: "Juan",
      phone: "2914111111",
    });

    expect(await repo.findByPhone(a, "2914111111")).toMatchObject({
      id: customer.id,
    });
    expect(await repo.findByPhone(a, "291411111")).toBeNull();
    expect(await repo.findByPhone(b, "2914111111")).toBeNull();
  });

  it("search por prefijo de telefono devuelve los clientes ordenados por nombre", async () => {
    const business = await newBusiness();
    await repo.create(business, { name: "Zoe", phone: "2915550001" });
    await repo.create(business, { name: "Ana", phone: "2915550002" });
    await repo.create(business, { name: "Beto", phone: "2916660000" });

    const found = await repo.search(business, { phonePrefix: "291555" });

    expect(found.map((customer) => customer.name)).toEqual(["Ana", "Zoe"]);
  });

  it("search por nombre no distingue mayusculas y busca en cualquier parte", async () => {
    const business = await newBusiness();
    await repo.create(business, { name: "Juan Perez", phone: "2914111111" });
    await repo.create(business, { name: "Maria Lopez", phone: "2914222222" });

    const found = await repo.search(business, { name: "PEREZ" });

    expect(found.map((customer) => customer.name)).toEqual(["Juan Perez"]);
  });

  it("search no devuelve clientes de otro negocio", async () => {
    const a = await newBusiness();
    const b = await newBusiness();
    const customerOfA = await repo.create(a, {
      name: "Juan",
      phone: "2914111111",
    });
    await repo.create(b, { name: "Juan", phone: "2914111111" });

    const found = await repo.search(a, { name: "Juan" });

    expect(found.map((customer) => customer.id)).toEqual([customerOfA.id]);
  });

  it("search toma % y _ como texto y no como comodines", async () => {
    const business = await newBusiness();
    await repo.create(business, { name: "Promo 50%", phone: "2914111111" });
    await repo.create(business, { name: "Promo 500", phone: "2914222222" });
    await repo.create(business, { name: "Promo_1", phone: "2914333333" });
    await repo.create(business, { name: "PromoX1", phone: "2914444444" });

    const percent = await repo.search(business, { name: "50%" });
    const underscore = await repo.search(business, { name: "o_1" });

    expect(percent.map((customer) => customer.name)).toEqual(["Promo 50%"]);
    expect(underscore.map((customer) => customer.name)).toEqual(["Promo_1"]);
  });

  it("search respeta el limite", async () => {
    const business = await newBusiness();
    await repo.create(business, { name: "Lim A", phone: "2914111111" });
    await repo.create(business, { name: "Lim B", phone: "2914222222" });
    await repo.create(business, { name: "Lim C", phone: "2914333333" });

    const found = await repo.search(business, { name: "Lim", limit: 2 });

    expect(found.map((customer) => customer.name)).toEqual(["Lim A", "Lim B"]);
  });

  it("update cambia solo los campos enviados y permite borrar la direccion", async () => {
    const business = await newBusiness();
    const customer = await repo.create(business, {
      name: "Juan",
      phone: "2914111111",
      address: "Alsina 123",
      addressNotes: "Timbre 3B",
    });

    const updated = await repo.update(business, customer.id, {
      name: "Juan Perez",
      address: null,
    });

    expect(updated).toMatchObject({
      name: "Juan Perez",
      phone: "2914111111",
      address: null,
      addressNotes: "Timbre 3B",
    });
  });

  it("update no modifica un cliente de otro negocio", async () => {
    const a = await newBusiness();
    const b = await newBusiness();
    const customerOfB = await repo.create(b, {
      name: "Juan",
      phone: "2914111111",
    });

    const result = await repo.update(a, customerOfB.id, { name: "Hackeado" });

    expect(result).toBeNull();
    expect((await repo.findById(b, customerOfB.id))?.name).toBe("Juan");
  });

  it("update sin campos devuelve el cliente sin cambios", async () => {
    const business = await newBusiness();
    const customer = await repo.create(business, {
      name: "Juan",
      phone: "2914111111",
    });

    const result = await repo.update(business, customer.id, {});

    expect(result).toMatchObject({ id: customer.id, name: "Juan" });
  });
});
