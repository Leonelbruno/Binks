import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDatabase, pool as adminPool } from "../../src/config/database.js";
import { env } from "../../src/config/env.js";
import { runMigrations } from "../../src/database/migrator.js";

const schema = `test_clientes_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
let db: Pool;
let counter = 0;

function next(): number {
  counter += 1;
  return counter;
}

async function newBusiness(): Promise<number> {
  const slug = `negocio-${next()}`;
  const { rows } = await db.query<{ id: number }>(
    "INSERT INTO business (name, slug) VALUES ($1, $1) RETURNING id",
    [slug],
  );
  return rows[0]!.id;
}

async function newCustomer(
  businessId: number,
  phone = `29140000${next()}`,
  name = "Juan Perez",
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    "INSERT INTO customer (business_id, name, phone, address) VALUES ($1, $2, $3, 'Alsina 123') RETURNING id",
    [businessId, name, phone],
  );
  return rows[0]!.id;
}

type OrderFields = {
  fulfillment_type?: string;
  customer_id?: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  delivery_address?: string | null;
};

async function insertOrder(
  businessId: number,
  fields: OrderFields = {},
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO orders
       (business_id, order_number, source, status, total_cents,
        fulfillment_type, customer_id, customer_name, customer_phone, delivery_address)
     VALUES ($1, $2, 'LOCAL', 'IN_PROGRESS', 0, COALESCE($3, 'PICKUP'), $4, $5, $6, $7)
     RETURNING id`,
    [
      businessId,
      next(),
      fields.fulfillment_type ?? null,
      fields.customer_id ?? null,
      fields.customer_name ?? null,
      fields.customer_phone ?? null,
      fields.delivery_address ?? null,
    ],
  );
  return rows[0]!.id;
}

const delivery: OrderFields = {
  fulfillment_type: "DELIVERY",
  customer_name: "Juan Perez",
  customer_phone: "2914111111",
  delivery_address: "Alsina 123",
};

describe("migracion 003_clientes", () => {
  beforeAll(async () => {
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    db = new Pool({
      connectionString: env.DATABASE_URL,
      options: `-c search_path=${schema}`,
    });
    await runMigrations(db);
  });

  afterAll(async () => {
    await db.end();
    await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    await closeDatabase();
  });

  it("no permite repetir un telefono en un negocio, pero si en otro", async () => {
    const a = await newBusiness();
    const b = await newBusiness();

    await newCustomer(a, "2914222222");

    await expect(newCustomer(a, "2914222222")).rejects.toMatchObject({
      code: "23505",
      constraint: "customer_business_id_phone_key",
    });
    await expect(newCustomer(b, "2914222222")).resolves.toBeTypeOf("number");
  });

  it("rechaza un telefono que no tiene solo digitos", async () => {
    const business = await newBusiness();

    await expect(newCustomer(business, "291 411-1111")).rejects.toMatchObject({
      code: "23514",
      constraint: "customer_phone_format",
    });
  });

  it("rechaza un cliente con nombre vacio", async () => {
    const business = await newBusiness();

    await expect(
      newCustomer(business, "2914333333", "   "),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "customer_name_not_blank",
    });
  });

  it("los pedidos quedan como PICKUP si no se indica la modalidad", async () => {
    const business = await newBusiness();

    const { rows } = await db.query<{ fulfillment_type: string }>(
      `INSERT INTO orders (business_id, order_number, source, status, total_cents)
       VALUES ($1, $2, 'LOCAL', 'IN_PROGRESS', 0)
       RETURNING fulfillment_type`,
      [business, next()],
    );

    expect(rows[0]!.fulfillment_type).toBe("PICKUP");
  });

  it("rechaza una modalidad invalida", async () => {
    const business = await newBusiness();

    await expect(
      insertOrder(business, { fulfillment_type: "ENVIO" }),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "orders_fulfillment_type_check",
    });
  });

  it("rechaza un DELIVERY sin nombre, telefono o direccion", async () => {
    const business = await newBusiness();
    const expected = {
      code: "23514",
      constraint: "orders_delivery_data_check",
    };

    await expect(
      insertOrder(business, { ...delivery, customer_name: null }),
    ).rejects.toMatchObject(expected);
    await expect(
      insertOrder(business, { ...delivery, customer_phone: null }),
    ).rejects.toMatchObject(expected);
    await expect(
      insertOrder(business, { ...delivery, delivery_address: "  " }),
    ).rejects.toMatchObject(expected);
  });

  it("acepta un DELIVERY sin cliente asociado si tiene los datos de entrega", async () => {
    const business = await newBusiness();

    await expect(insertOrder(business, delivery)).resolves.toBeTypeOf("number");
  });

  it("rechaza un pedido con un cliente de otro negocio", async () => {
    const a = await newBusiness();
    const b = await newBusiness();
    const customerOfB = await newCustomer(b);

    await expect(
      insertOrder(a, { ...delivery, customer_id: customerOfB }),
    ).rejects.toMatchObject({
      code: "23503",
      constraint: "orders_customer_fkey",
    });
  });

  it("modificar el cliente no cambia los datos guardados en el pedido", async () => {
    const business = await newBusiness();
    const customer = await newCustomer(business, "2914444444");
    const order = await insertOrder(business, {
      ...delivery,
      customer_id: customer,
      customer_phone: "2914444444",
    });

    await db.query(
      "UPDATE customer SET name = 'Otro Nombre', address = 'Mitre 999' WHERE id = $1",
      [customer],
    );

    const { rows } = await db.query<{
      customer_name: string;
      delivery_address: string;
    }>("SELECT customer_name, delivery_address FROM orders WHERE id = $1", [
      order,
    ]);

    expect(rows[0]).toEqual({
      customer_name: "Juan Perez",
      delivery_address: "Alsina 123",
    });
  });
});
