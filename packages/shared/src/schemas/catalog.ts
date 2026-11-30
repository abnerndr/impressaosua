import { z } from "zod";

/** Item de catálogo público — sem filamento/tempo (ocultos ao cliente). */
export const catalogItemPublicSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  basePrice: z.number(),
  images: z.array(z.string()),
  previewGlbUrl: z.string().nullable(),
});

export type CatalogItemPublic = z.infer<typeof catalogItemPublicSchema>;

export const catalogListResponseSchema = z.object({
  items: z.array(catalogItemPublicSchema),
  categories: z.array(z.string()),
});

export type CatalogListResponse = z.infer<typeof catalogListResponseSchema>;

export const catalogItemResponseSchema = z.object({
  item: catalogItemPublicSchema,
});

export type CatalogItemResponse = z.infer<typeof catalogItemResponseSchema>;

/** Registro local de arte (visitante anônimo) até sync pós-login. */
export const localArtRecordSchema = z.object({
  id: z.string().min(1),
  style: z.string().min(1),
  status: z.string().min(1),
  sourcePhotoUrl: z.string().optional(),
  optionalPrompt: z.string().nullable().optional(),
  createdAt: z.string().min(1),
});

export type LocalArtRecord = z.infer<typeof localArtRecordSchema>;

/** Item de catálogo no backoffice — inclui filamento/horas. */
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
