
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../../src/app.js";
import {
    closeDatabase,
    pool,
} from "../../../src/config/database.js";
import { runMigrations } from "../../../src/database/migrator.js";
import { POSTGRES_INT_MAX } from "../../../src/shared/validation/ids.js";

const runId = `${process.pid}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;

const createdBusinessIds: number[] = [];
let businessCounter = 0;
let categoryCounter = 0;

async function newBusiness(): Promise<number> {
    businessCounter += 1;

    const slug = `order-api-${runId}-${businessCounter}`;

    const { rows } = await pool.query<{ id: number }>(
        "INSERT INTO business (name, slug) VALUES ($1, $1) RETURNING id",
        [slug],
    );

    const id = rows[0]!.id;
    createdBusinessIds.push(id);

    return id;
}

async function newVariant(
    businessId: number,
    options: {
        productName?: string;
        variantName?: string;
        priceCents?: number;
        active?: boolean;
    } = {},
): Promise<number> {
    const {
        productName = "Pollo con papas",
        variantName = "Entero",
        priceCents = 1200000,
        active = true,
    } = options;

    categoryCounter += 1;

    const { rows: categories } = await pool.query<{
        id: number;
    }>(
        `INSERT INTO category (business_id, name)
         VALUES ($1, $2)
         RETURNING id`,
        [businessId, `Categoria ${categoryCounter}`],
    );

    const { rows: products } = await pool.query<{
        id: number;
    }>(
        `INSERT INTO product (business_id, category_id, name)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [businessId, categories[0]!.id, productName],
    );

    const { rows: variants } = await pool.query<{
        id: number;
    }>(
        `INSERT INTO product_variant (
            business_id,
            product_id,
            name,
            price_cents,
            active
         )
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
            businessId,
            products[0]!.id,
            variantName,
            priceCents,
            active,
        ],
    );

    return variants[0]!.id;
}

function url(businessId: number | string): string {
    return `/api/businesses/${businessId}/orders`;
}async function createTestOrder(
    businessId: number,
    variantId: number,
) {
    const response = await request(app)
        .post(url(businessId))
        .send({
            items: [{ variantId, quantity: 1 }],
        });

    expect(response.status).toBe(201);

    return response.body.data;
}

describe("API de pedidos", () => {
    beforeAll(async () => {
        await runMigrations(pool);
    });

    afterAll(async () => {
        await pool.query(
            "DELETE FROM order_item WHERE business_id = ANY($1::int[])",
            [createdBusinessIds],
        );

        await pool.query(
            "DELETE FROM orders WHERE business_id = ANY($1::int[])",
            [createdBusinessIds],
        );

        await pool.query(
            "DELETE FROM order_counter WHERE business_id = ANY($1::int[])",
            [createdBusinessIds],
        );
        await pool.query(
            "DELETE FROM customer WHERE business_id = ANY($1::int[])",
            [createdBusinessIds],
        );

        await pool.query(
            "DELETE FROM product_variant WHERE business_id = ANY($1::int[])",
            [createdBusinessIds],
        );

        await pool.query(
            "DELETE FROM product WHERE business_id = ANY($1::int[])",
            [createdBusinessIds],
        );

        await pool.query(
            "DELETE FROM category WHERE business_id = ANY($1::int[])",
            [createdBusinessIds],
        );

        await pool.query(
            "DELETE FROM business WHERE id = ANY($1::int[])",
            [createdBusinessIds],
        );

        await closeDatabase();
    });

    it("POST crea un pedido y calcula el total usando los precios del backend", async () => {
        const business = await newBusiness();
        const variant = await newVariant(business);

        const response = await request(app)
            .post(url(business))
            .send({
                items: [
                    {
                        variantId: variant,
                        quantity: 2,
                    },
                ],
            });

        expect(response.status).toBe(201);

        expect(response.body.data).toMatchObject({
            businessId: business,
            orderNumber: 1,
            source: "LOCAL",
            status: "IN_PROGRESS",
            fulfillmentType: "PICKUP",
            customerId: null,
            customerName: null,
            customerPhone: null,
            deliveryAddress: null,
            deliveryNotes: null,
            totalCents: 2400000,
            items: [
                expect.objectContaining({
                    variantId: variant,
                    productName: "Pollo con papas",
                    variantName: "Entero",
                    quantity: 2,
                    unitPriceCents: 1200000,
                    subtotalCents: 2400000,
                }),
            ],
        });

        const { rows } = await pool.query(
            `SELECT
                o.total_cents,
                oi.quantity,
                oi.unit_price_cents
             FROM orders o
             INNER JOIN order_item oi
                ON oi.business_id = o.business_id
                AND oi.order_id = o.id
             WHERE o.business_id = $1
               AND o.id = $2`,
            [business, response.body.data.id],
        );

        expect(rows).toHaveLength(1);

        expect(rows[0]).toMatchObject({
            total_cents: 2400000,
            quantity: 2,
            unit_price_cents: 1200000,
        });
    });

    it("POST devuelve 400 si el pedido no contiene items", async () => {
        const business = await newBusiness();

        const response = await request(app)
            .post(url(business))
            .send({
                items: [],
            });

        expect(response.status).toBe(400);
    });

    it("POST devuelve 400 si una variante está repetida", async () => {
        const business = await newBusiness();
        const variant = await newVariant(business);

        const response = await request(app)
            .post(url(business))
            .send({
                items: [
                    { variantId: variant, quantity: 1 },
                    { variantId: variant, quantity: 2 },
                ],
            });

        expect(response.status).toBe(400);
    });

    it("POST devuelve 400 si el frontend intenta enviar un precio", async () => {
        const business = await newBusiness();
        const variant = await newVariant(business);

        const response = await request(app)
            .post(url(business))
            .send({
                items: [
                    {
                        variantId: variant,
                        quantity: 1,
                        unitPriceCents: 100,
                    },
                ],
            });

        expect(response.status).toBe(400);
    });

    it("POST devuelve 404 si el negocio no existe", async () => {
        const response = await request(app)
            .post(url(2147483647))
            .send({
                items: [
                    { variantId: 1, quantity: 1 },
                ],
            });

        expect(response.status).toBe(404);
        expect(response.body.error.code).toBe("NOT_FOUND");
    });

    it("POST devuelve 404 si la variante no existe", async () => {
        const business = await newBusiness();

        const response = await request(app)
            .post(url(business))
            .send({
                items: [
                    { variantId: 2147483647, quantity: 1 },
                ],
            });

        expect(response.status).toBe(404);
        expect(response.body.error.code).toBe("NOT_FOUND");
    });

    it("POST devuelve 404 si la variante pertenece a otro negocio", async () => {
        const businessA = await newBusiness();
        const businessB = await newBusiness();

        const variantOfB = await newVariant(businessB);

        const response = await request(app)
            .post(url(businessA))
            .send({
                items: [
                    { variantId: variantOfB, quantity: 1 },
                ],
            });

        expect(response.status).toBe(404);
        expect(response.body.error.code).toBe("NOT_FOUND");
    });

    it("POST devuelve 409 si la variante está inactiva", async () => {
    const business = await newBusiness();

    const variant = await newVariant(business, {
        active: false,
    });

    const response = await request(app)
        .post(url(business))
        .send({
            items: [
                { variantId: variant, quantity: 1 },
            ],
        });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONFLICT");
});

it("GET lista los pedidos del negocio sin mezclar otros negocios", async () => {
    const businessA = await newBusiness();
    const businessB = await newBusiness();

    const variantA = await newVariant(businessA);
    const variantB = await newVariant(businessB);

    const orderA = await createTestOrder(businessA, variantA);
    await createTestOrder(businessB, variantB);

    const response = await request(app).get(url(businessA));

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(orderA.id);
});

it("GET filtra los pedidos por estado", async () => {
    const business = await newBusiness();
    const variant = await newVariant(business);

    const order = await createTestOrder(business, variant);
    await createTestOrder(business, variant);

    await request(app)
        .patch(`${url(business)}/${order.id}/status`)
        .send({ status: "READY" });

    const response = await request(app)
        .get(`${url(business)}?status=READY`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(order.id);
});

it("GET devuelve 400 si el filtro de estado no es válido", async () => {
    const business = await newBusiness();

    const response = await request(app)
        .get(`${url(business)}?status=INVALID`);

    expect(response.status).toBe(400);
});

it("GET devuelve 404 si el negocio no existe", async () => {
    const response = await request(app)
        .get(url(2147483647));

    expect(response.status).toBe(404);
});

it("PATCH actualiza el estado de un pedido", async () => {
    const business = await newBusiness();
    const variant = await newVariant(business);
    const order = await createTestOrder(business, variant);

    const response = await request(app)
        .patch(`${url(business)}/${order.id}/status`)
        .send({ status: "READY" });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
        id: order.id,
        status: "READY",
    });
    expect(response.body.data.items).toHaveLength(1);
});

it("PATCH devuelve 409 si la transición de estado no está permitida", async () => {
    const business = await newBusiness();
    const variant = await newVariant(business);
    const order = await createTestOrder(business, variant);

    const response = await request(app)
        .patch(`${url(business)}/${order.id}/status`)
        .send({ status: "DELIVERED" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONFLICT");
});

it("PATCH devuelve 404 si el pedido no existe", async () => {
    const business = await newBusiness();

    const response = await request(app)
        .patch(`${url(business)}/2147483647/status`)
        .send({ status: "READY" });

    expect(response.status).toBe(404);
});

it("PATCH devuelve 404 si el pedido pertenece a otro negocio", async () => {
    const businessA = await newBusiness();
    const businessB = await newBusiness();

    const variantB = await newVariant(businessB);
    const orderB = await createTestOrder(businessB, variantB);

    const response = await request(app)
        .patch(`${url(businessA)}/${orderB.id}/status`)
        .send({ status: "READY" });

    expect(response.status).toBe(404);
});

it("PATCH devuelve 400 si el nuevo estado no es válido", async () => {
    const business = await newBusiness();

    const response = await request(app)
        .patch(`${url(business)}/1/status`)
        .send({ status: "INVALID" });

    expect(response.status).toBe(400);
});

it.each(["PICKUP", "DELIVERY"])("POST crea %s con snapshot del cliente", async (fulfillmentType) => {
    const business = await newBusiness();
    const variantId = await newVariant(business);
    const customerUrl = `/api/businesses/${business}/customers`;
    const created = await request(app).post(customerUrl).send({
        name: "Juan", phone: "+54 (0291) 411-1111",
        address: "Alsina 123", addressNotes: "Timbre",
    });
    expect(created.status).toBe(201);
    const customerId = created.body.data.id;
    const response = await request(app).post(url(business)).send({
        fulfillmentType, customerId, customerName: "Otro", customerPhone: "123456",
        items: [{ variantId, quantity: 2 }],
    });
    expect(response.status).toBe(201);
    const snapshot = {
        fulfillmentType, customerId, customerName: "Juan", customerPhone: "02914111111",
        deliveryAddress: "Alsina 123", deliveryNotes: "Timbre", totalCents: 2400000,
    };
    expect(response.body.data).toMatchObject(snapshot);

    const updated = await request(app).patch(`${customerUrl}/${customerId}`).send({
        name: "Otro", phone: "2914222222", address: "Mitre 456", addressNotes: null,
    });
    expect(updated.status).toBe(200);
    const listed = await request(app).get(url(business));
    expect(listed.status).toBe(200);
    expect(listed.body.data[0]).toMatchObject(snapshot);
});

it.each([
    { customerId: "1" },
    { customerId: true },
    { customerId: [1] },
    { customerId: 1.5 },
    { customerId: 0 },
    { customerId: -1 },
    { customerId: POSTGRES_INT_MAX + 1 },
])("POST devuelve 400 para customerId invalido %j", async ({ customerId }) => {
    const business = await newBusiness();
    const variantId = await newVariant(business);
    const response = await request(app).post(url(business)).send({
        customerId,
        items: [{ variantId, quantity: 1 }],
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: "customerId" })]),
    );
});

it("POST crea DELIVERY manual con telefono normalizado", async () => {
    const business = await newBusiness();
    const variantId = await newVariant(business);
    const response = await request(app).post(url(business)).send({
        fulfillmentType: "DELIVERY", customerId: null, customerName: " Ana ",
        customerPhone: "+54 (0291) 411-1111", deliveryAddress: " Mitre 456 ",
        items: [{ variantId, quantity: 1 }],
    });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
        fulfillmentType: "DELIVERY", customerId: null, customerName: "Ana",
        customerPhone: "02914111111", deliveryAddress: "Mitre 456", deliveryNotes: null,
    });
});

it("POST permite sobrescribir direccion y referencias sin modificar el cliente", async () => {
    const business = await newBusiness();
    const variantId = await newVariant(business);
    const customerUrl = `/api/businesses/${business}/customers`;
    const created = await request(app).post(customerUrl).send({
        name: "Juan", phone: "2914111111", address: "Alsina 123", addressNotes: "Timbre",
    });
    expect(created.status).toBe(201);
    const customerId = created.body.data.id;
    const response = await request(app).post(url(business)).send({
        fulfillmentType: "DELIVERY", customerId, deliveryAddress: "Mitre 456", deliveryNotes: null,
        items: [{ variantId, quantity: 1 }],
    });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ deliveryAddress: "Mitre 456", deliveryNotes: null });
    const customer = await request(app).get(`${customerUrl}/${customerId}`);
    expect(customer.body).toEqual(created.body);
});

it("POST rechaza DELIVERY incompleto y clientes ajenos sin consumir numeracion", async () => {
    const business = await newBusiness();
    const other = await newBusiness();
    const variantId = await newVariant(business);
    const own = await request(app).post(`/api/businesses/${business}/customers`).send({
        name: "Juan", phone: "2914111111",
    });
    const foreign = await request(app).post(`/api/businesses/${other}/customers`).send({
        name: "Ana", phone: "2914111111", address: "Alsina 123",
    });
    expect(own.status).toBe(201);
    expect(foreign.status).toBe(201);
    const items = [{ variantId, quantity: 1 }];
    const manual = { customerName: "Juan", customerPhone: "2914111111", deliveryAddress: "Mitre 456" };
    for (const field of ["customerName", "customerPhone", "deliveryAddress"]) {
        const response = await request(app).post(url(business)).send({
            ...manual, [field]: null, fulfillmentType: "DELIVERY", items,
        });
        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
    const incomplete = await request(app).post(url(business)).send({
        fulfillmentType: "DELIVERY", customerId: own.body.data.id, items,
    });
    expect(incomplete.status).toBe(400);
    for (const customerId of [2147483647, foreign.body.data.id]) {
        const response = await request(app).post(url(business)).send({ customerId, items });
        expect(response.status).toBe(404);
        expect(response.body.error.code).toBe("NOT_FOUND");
    }
    expect((await request(app).get(url(business))).body.data).toEqual([]);
    const valid = await request(app).post(url(business)).send({
        fulfillmentType: "DELIVERY", customerId: own.body.data.id, deliveryAddress: "Mitre 456", items,
    });
    expect(valid.status).toBe(201);
    expect(valid.body.data.orderNumber).toBe(1);
});

it.each([
    ["PICKUP", "OUT_FOR_DELIVERY", "DELIVERED"],
    ["DELIVERY", "DELIVERED", "OUT_FOR_DELIVERY"],
])("PATCH aplica transiciones de READY para %s", async (fulfillmentType, forbidden, allowed) => {
    const business = await newBusiness();
    const variantId = await newVariant(business);
    const created = await request(app).post(url(business)).send({
        fulfillmentType, customerName: "Juan", customerPhone: "2914111111",
        deliveryAddress: "Alsina 123", items: [{ variantId, quantity: 1 }],
    });
    expect(created.status).toBe(201);
    const statusUrl = `${url(business)}/${created.body.data.id}/status`;
    expect((await request(app).patch(statusUrl).send({ status: "READY" })).status).toBe(200);
    const invalid = await request(app).patch(statusUrl).send({ status: forbidden });
    expect(invalid.status).toBe(409);
    expect(invalid.body.error.code).toBe("CONFLICT");
    expect((await request(app).patch(statusUrl).send({ status: allowed })).status).toBe(200);
    if (fulfillmentType === "DELIVERY") {
        expect((await request(app).patch(statusUrl).send({ status: "DELIVERED" })).status).toBe(200);
    }
    expect((await request(app).patch(statusUrl).send({ status: "CANCELLED" })).status).toBe(409);
});

it.each(["PICKUP", "DELIVERY"])("PATCH permite cancelar %s desde IN_PROGRESS y READY", async (fulfillmentType) => {
    const business = await newBusiness();
    const variantId = await newVariant(business);
    for (const ready of [false, true]) {
        const created = await request(app).post(url(business)).send({
            fulfillmentType, customerName: "Juan", customerPhone: "2914111111",
            deliveryAddress: "Alsina 123", items: [{ variantId, quantity: 1 }],
        });
        expect(created.status).toBe(201);
        const statusUrl = `${url(business)}/${created.body.data.id}/status`;
        if (ready) {
            expect((await request(app).patch(statusUrl).send({ status: "READY" })).status).toBe(200);
        }
        expect((await request(app).patch(statusUrl).send({ status: "CANCELLED" })).status).toBe(200);
        expect((await request(app).patch(statusUrl).send({ status: "READY" })).status).toBe(409);
    }
});

it("PATCH permite entregar un PICKUP historico que ya estaba en reparto", async () => {
    const business = await newBusiness();
    const variantId = await newVariant(business);
    const order = await createTestOrder(business, variantId);
    await pool.query("UPDATE orders SET status = 'OUT_FOR_DELIVERY' WHERE business_id = $1 AND id = $2", [business, order.id]);
    const response = await request(app).patch(`${url(business)}/${order.id}/status`).send({ status: "DELIVERED" });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ fulfillmentType: "PICKUP", status: "DELIVERED" });
});

});
