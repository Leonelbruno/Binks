
import { z } from "zod";
import {
    POSTGRES_INT_MAX,
    idSchema,
} from "../../shared/validation/ids.js";
import { FULFILLMENT_TYPES, ORDER_STATUSES } from "./order.repository.js";
import { nameSchema, phoneSchema, addressSchema, addressNotesSchema } from "../customer/customer.schemas.js";

export const orderBusinessParamsSchema = z.object({
    businessId: idSchema,
});

export const orderParamsSchema =
    orderBusinessParamsSchema.extend({
        orderId: idSchema,
    });

const quantitySchema = z
    .number()
    .int()
    .min(1)
    .max(POSTGRES_INT_MAX);

const orderItemSchema = z.strictObject({
    variantId: idSchema,
    quantity: quantitySchema,
});

export const createOrderSchema = z.strictObject({
    fulfillmentType: z.enum(FULFILLMENT_TYPES).optional(),
    customerId: z.number().int().min(1).max(POSTGRES_INT_MAX).nullable().optional(),
    customerName: nameSchema.nullable().optional(),
    customerPhone: phoneSchema.nullable().optional(),
    deliveryAddress: addressSchema.optional(),
    deliveryNotes: addressNotesSchema.optional(),
    items: z
        .array(orderItemSchema)
        .min(1, "El pedido debe tener al menos un item")
        .refine(
            (items) =>
                new Set(items.map((item) => item.variantId)).size ===
                items.length,
            {
                message:
                    "No se puede repetir la misma variante en el pedido",
            },
        ),
});

export const listOrdersQuerySchema = z.object({
    status: z.enum(ORDER_STATUSES).optional(),
});

export const updateOrderStatusSchema = z.strictObject({
    status: z.enum(ORDER_STATUSES),
});

export type CreateOrderInput = z.infer<
    typeof createOrderSchema
>;

export type UpdateOrderStatusInput = z.infer<
    typeof updateOrderStatusSchema
>;
