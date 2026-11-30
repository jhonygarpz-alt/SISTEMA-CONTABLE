import { z } from "zod";

export const recordSchema = z.object({
  companyId: z.string().min(1),
  categoryId: z.string().min(1),
  fiscalYear: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  concept: z.string().trim().min(2, "Capture el concepto").max(300),
  reference: z.string().max(120).nullable().optional(),
  amount: z.number().finite().nullable().optional(),
  responsibleId: z.string().nullable().optional(),
  observations: z.string().max(4000).nullable().optional(),
  submit: z.boolean().optional(),
});

export const companySchema = z.object({
  name: z.string().trim().min(3, "Capture la razón social").max(200),
  shortName: z.string().trim().max(80).optional(),
  rfc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-ZÑ&]{3,4})\d{6}([A-Z\d]{3})$/, "RFC inválido (12 o 13 caracteres)")
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  fiscalAddress: z.string().max(400).nullable().optional(),
  legalRep: z.string().max(200).nullable().optional(),
  accountantId: z.string().nullable().optional(),
  accountantName: z.string().max(200).nullable().optional(),
  contactEmail: z.string().email("Correo inválido").nullable().optional().or(z.literal("").transform(() => null)),
  contactPhone: z.string().max(40).nullable().optional(),
});
