
import { describe, expect, it } from "vitest";
import { createOrderSchema } from "../../../src/modules/order/order.schemas.js";
import { POSTGRES_INT_MAX } from "../../../src/shared/validation/ids.js";

describe("createOrderSchema", () => {
    it.each([1, POSTGRES_INT_MAX, null])("acepta customerId %j", (customerId) => {
        const result = createOrderSchema.parse({
            customerId,
            items: [{ variantId: 1, quantity: 1 }],
        });
        expect(result.customerId).toBe(customerId);
    });

    it("acepta omitir customerId", () => {
        const result = createOrderSchema.parse({ items: [{ variantId: 1, quantity: 1 }] });
        expect(result.customerId).toBeUndefined();
    });

    it.each([
        { customerId: "1" },
        { customerId: true },
        { customerId: [1] },
        { customerId: 1.5 },
        { customerId: 0 },
        { customerId: -1 },
        { customerId: POSTGRES_INT_MAX + 1 },
    ])("rechaza customerId invalido %j", ({ customerId }) => {
        const result = createOrderSchema.safeParse({
            customerId,
            items: [{ variantId: 1, quantity: 1 }],
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues).toEqual(
            expect.arrayContaining([expect.objectContaining({ path: ["customerId"] })]),
        );
    });

    it.each([
        { fulfillmentType: "ENVIO" },
        { customerId: 0 },
        { customerPhone: "+55 2914111111" },
        { customerName: "Juan\u0000Perez" },
        { deliveryAddress: "Alsina\u0000123" },
        { deliveryNotes: "Timbre\u0000negro" },
        { deliveryAddress: " " },
    ])("rechaza datos de entrega invalidos %j", (fields) => {
        expect(createOrderSchema.safeParse({
            items: [{ variantId: 1, quantity: 1 }],
            ...fields,
        }).success).toBe(false);
    });

    it("acepta un pedido válido con varios productos", () => {
        const result = createOrderSchema.safeParse({
            items: [
                { variantId: 1, quantity: 2 },
                { variantId: 6, quantity: 1 },
            ],
        });

        expect(result.success).toBe(true);
    });

    it("rechaza un pedido sin productos", () => {
        const result = createOrderSchema.safeParse({
            items: [],
        });

        expect(result.success).toBe(false);
    });

    it("rechaza cantidades iguales a cero", () => {
        const result = createOrderSchema.safeParse({
            items: [{ variantId: 1, quantity: 0 }],
        });

        expect(result.success).toBe(false);
    });

    it("rechaza cantidades decimales", () => {
        const result = createOrderSchema.safeParse({
            items: [{ variantId: 1, quantity: 1.5 }],
        });

        expect(result.success).toBe(false);
    });

    it("rechaza IDs de variantes inválidos", () => {
        const result = createOrderSchema.safeParse({
            items: [{ variantId: 0, quantity: 1 }],
        });

        expect(result.success).toBe(false);
    });

    it("rechaza variantes repetidas", () => {
        const result = createOrderSchema.safeParse({
            items: [
                { variantId: 1, quantity: 1 },
                { variantId: 1, quantity: 2 },
            ],
        });

        expect(result.success).toBe(false);
    });

    it("rechaza precios enviados desde el frontend", () => {
        const result = createOrderSchema.safeParse({
            items: [
                {
                    variantId: 1,
                    quantity: 2,
                    priceCents: 100,
                },
            ],
        });

        expect(result.success).toBe(false);
    });

    it("rechaza propiedades desconocidas en el pedido", () => {
        const result = createOrderSchema.safeParse({
            items: [{ variantId: 1, quantity: 2 }],
            totalCents: 100,
        });

        expect(result.success).toBe(false);
    });
});
