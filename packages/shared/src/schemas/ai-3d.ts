import { z } from "zod";

/** Variações 3D geradas por projeto (índices 1..2). */
export const ART_MODEL_VARIATION_COUNT = 2 as const;

export const artModelVariationIndexSchema = z.union([
  z.literal(1),
  z.literal(2),
]);

export type ArtModelVariationIndex = z.infer<
  typeof artModelVariationIndexSchema
>;

/**
 * Modelo 3D gerado a partir da imagem 2D aprovada.
 * Filamento/tempo ficam no payload interno da geração 3D; o GET público
 * do projeto pode omiti-los (T10 — nunca exibir ao cliente).
 */
export const artModelSchema = z.object({
  id: z.string().min(1),
  variationIndex: artModelVariationIndexSchema,
  provider3d: z.string().min(1),
  glbUrl: z.string().url(),
  stlUrl: z.string().url().nullable().optional(),
  volumeCm3Est: z.number().nonnegative().nullable(),
  estimatedFilamentG: z.number().nonnegative().nullable().optional(),
  estimatedPrintHours: z.number().nonnegative().nullable().optional(),
  isApproved: z.boolean(),
  costUsdEst: z.number().nonnegative().nullable().optional(),
});

export type ArtModelDto = z.infer<typeof artModelSchema>;

export const printEstimateSchema = z.object({
  /** Volume médio dos modelos (cm³). */
  volumeCm3: z.number().nonnegative(),
  /** Filamento estimado (g) — oculto ao cliente na UI. */
  filamentG: z.number().nonnegative(),
  /** Tempo estimado de impressão (h) — oculto ao cliente na UI. */
  printHours: z.number().nonnegative(),
});

export type PrintEstimateDto = z.infer<typeof printEstimateSchema>;

export const generate3dResponseSchema = z.object({
  projectId: z.string().min(1),
  approvedImageId: z.string().min(1),
  status: z.string(),
  models: z.array(artModelSchema).length(ART_MODEL_VARIATION_COUNT),
  printEstimate: printEstimateSchema,
});

export type Generate3dResponse = z.infer<typeof generate3dResponseSchema>;
