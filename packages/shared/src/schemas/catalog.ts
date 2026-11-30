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
