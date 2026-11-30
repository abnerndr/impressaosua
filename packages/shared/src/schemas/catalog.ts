import { z } from "zod";

export const catalogItemSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  basePrice: z.number(),
  /** Visível apenas no backoffice. */
  estimatedFilamentG: z.number(),
  /** Visível apenas no backoffice. */
  estimatedPrintHours: z.number(),
  images: z.array(z.string()),
  previewGlbUrl: z.string().nullable().optional(),
  stlFileUrl: z.string().nullable().optional(),
  active: z.boolean(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type CatalogItem = z.infer<typeof catalogItemSchema>;

export const createCatalogItemSchema = z.object({
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug deve ser kebab-case"),
  title: z.string().min(2).max(160),
  description: z.string().min(2).max(4_000),
  category: z.string().min(2).max(80),
  basePrice: z.number().positive().max(1_000_000),
  estimatedFilamentG: z.number().positive().max(100_000),
  estimatedPrintHours: z.number().positive().max(10_000),
  images: z.array(z.string().min(1)).default([]),
  previewGlbUrl: z.string().min(1).nullable().optional(),
  stlFileUrl: z.string().min(1).nullable().optional(),
  active: z.boolean().default(true),
});
export type CreateCatalogItem = z.infer<typeof createCatalogItemSchema>;

export const updateCatalogItemSchema = z
  .object({
    slug: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    title: z.string().min(2).max(160).optional(),
    description: z.string().min(2).max(4_000).optional(),
    category: z.string().min(2).max(80).optional(),
    basePrice: z.number().positive().max(1_000_000).optional(),
    estimatedFilamentG: z.number().positive().max(100_000).optional(),
    estimatedPrintHours: z.number().positive().max(10_000).optional(),
    images: z.array(z.string()).optional(),
    previewGlbUrl: z.string().nullable().optional(),
    stlFileUrl: z.string().nullable().optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualizar",
  });
export type UpdateCatalogItem = z.infer<typeof updateCatalogItemSchema>;
