import { z } from "zod";
import { idSchema } from "../../shared/validation/ids.js";

export const businessParamsSchema = z.object({
  businessId: idSchema,
});

export const customerParamsSchema = businessParamsSchema.extend({
  customerId: idSchema,
});

function normalizePhone(value: string): string {
  return value.replace(/[\s()-]/g, "").replace(/^\+54/, "");
}

export const phoneSchema = z.string().transform(normalizePhone).pipe(
  z.string().regex(/^[0-9]{6,15}$/, "El telefono debe tener entre 6 y 15 digitos"),
);
const phonePrefixSchema = z.string().transform(normalizePhone).pipe(
  z.string().regex(/^[0-9]{1,15}$/, "El prefijo debe tener entre 1 y 15 digitos"),
);
const textSchema = z.string().trim().refine((value) => !value.includes("\u0000"), {
  message: "El texto no puede contener caracteres nulos",
});
export const nameSchema = textSchema.min(1).max(100);
export const addressSchema = textSchema.min(1).max(500).nullable();
export const addressNotesSchema = textSchema.max(500).nullable();

export const createCustomerSchema = z.strictObject({
  name: nameSchema,
  phone: phoneSchema,
  address: addressSchema.optional(),
  addressNotes: addressNotesSchema.optional(),
});

export const updateCustomerSchema = createCustomerSchema.partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Debe enviar al menos un campo para modificar",
  });

export const listCustomersQuerySchema = z.strictObject({
  phone: phoneSchema.optional(),
  phonePrefix: phonePrefixSchema.optional(),
  name: nameSchema.optional(),
  limit: z.string().regex(/^[0-9]+$/).transform(Number)
    .pipe(z.number().int().min(1).max(100)).optional(),
}).refine(({ phone, phonePrefix, name }) =>
  phone === undefined || (phonePrefix === undefined && name === undefined), {
  message: "La busqueda por telefono exacto no admite otros filtros",
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;
