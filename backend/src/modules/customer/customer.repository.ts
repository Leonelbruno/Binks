import type { Queryable } from "../../shared/database/queryable.js";

export type Customer = {
  id: number;
  businessId: number;
  name: string;
  phone: string;
  address: string | null;
  addressNotes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type NewCustomer = {
  name: string;
  phone: string;
  address?: string | null;
  addressNotes?: string | null;
};

export type CustomerPatch = {
  name?: string;
  phone?: string;
  address?: string | null;
  addressNotes?: string | null;
};

export type CustomerSearch = {
  phonePrefix?: string;
  name?: string;
  limit?: number;
};

type CustomerRow = {
  id: number;
  business_id: number;
  name: string;
  phone: string;
  address: string | null;
  address_notes: string | null;
  created_at: Date;
  updated_at: Date;
};

const COLUMNS =
  "id, business_id, name, phone, address, address_notes, created_at, updated_at";

const PATCH_COLUMNS = {
  name: "name",
  phone: "phone",
  address: "address",
  addressNotes: "address_notes",
} as const satisfies Record<keyof CustomerPatch, string>;

const DEFAULT_SEARCH_LIMIT = 20;

function toCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    phone: row.phone,
    address: row.address,
    addressNotes: row.address_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function createCustomerRepository(db: Queryable) {
  async function create(
    businessId: number,
    input: NewCustomer,
  ): Promise<Customer> {
    const { rows } = await db.query<CustomerRow>(
      `INSERT INTO customer (business_id, name, phone, address, address_notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${COLUMNS}`,
      [
        businessId,
        input.name,
        input.phone,
        input.address ?? null,
        input.addressNotes ?? null,
      ],
    );

    return toCustomer(rows[0]!);
  }

  async function findById(
    businessId: number,
    customerId: number,
  ): Promise<Customer | null> {
    const { rows } = await db.query<CustomerRow>(
      `SELECT ${COLUMNS}
       FROM customer
       WHERE business_id = $1 AND id = $2`,
      [businessId, customerId],
    );

    return rows[0] ? toCustomer(rows[0]) : null;
  }

  async function findByPhone(
    businessId: number,
    phone: string,
  ): Promise<Customer | null> {
    const { rows } = await db.query<CustomerRow>(
      `SELECT ${COLUMNS}
       FROM customer
       WHERE business_id = $1 AND phone = $2`,
      [businessId, phone],
    );

    return rows[0] ? toCustomer(rows[0]) : null;
  }

  async function search(
    businessId: number,
    criteria: CustomerSearch = {},
  ): Promise<Customer[]> {
    const values: unknown[] = [businessId];
    const conditions = ["business_id = $1"];

    if (criteria.phonePrefix) {
      values.push(`${escapeLike(criteria.phonePrefix)}%`);
      conditions.push(`phone LIKE $${values.length}`);
    }

    if (criteria.name) {
      values.push(`%${escapeLike(criteria.name)}%`);
      conditions.push(`name ILIKE $${values.length}`);
    }

    values.push(criteria.limit ?? DEFAULT_SEARCH_LIMIT);

    const { rows } = await db.query<CustomerRow>(
      `SELECT ${COLUMNS}
       FROM customer
       WHERE ${conditions.join(" AND ")}
       ORDER BY name, id
       LIMIT $${values.length}`,
      values,
    );

    return rows.map(toCustomer);
  }

  async function update(
    businessId: number,
    customerId: number,
    patch: CustomerPatch,
  ): Promise<Customer | null> {
    const values: unknown[] = [businessId, customerId];
    const assignments: string[] = [];

    for (const key of Object.keys(PATCH_COLUMNS) as (keyof CustomerPatch)[]) {
      if (patch[key] === undefined) continue;
      values.push(patch[key]);
      assignments.push(`${PATCH_COLUMNS[key]} = $${values.length}`);
    }

    if (assignments.length === 0) {
      return findById(businessId, customerId);
    }

    const { rows } = await db.query<CustomerRow>(
      `UPDATE customer
       SET ${assignments.join(", ")}
       WHERE business_id = $1 AND id = $2
       RETURNING ${COLUMNS}`,
      values,
    );

    return rows[0] ? toCustomer(rows[0]) : null;
  }

  return {
    create,
    findById,
    findByPhone,
    search,
    update,
  };
}

export type CustomerRepository = ReturnType<typeof createCustomerRepository>;
