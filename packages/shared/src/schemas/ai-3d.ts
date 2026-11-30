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
 * Modelo 3D no payload **público** (cliente / GET projeto / generate-3d HTTP).
 * Filamento (g), tempo (h) e custo USD nunca entram aqui (T10).
 */
const assetUrlSchema = z
  .string()
  .min(1)
  .refine(
    (value) =>
      /^https?:\/\//i.test(value) ||
      /^s3:\/\//i.test(value) ||
      value.startsWith("/"),
    "URL de asset inválida",
  );

export const artModelPublicSchema = z.object({
  id: z.string().min(1),
  variationIndex: artModelVariationIndexSchema,
  provider3d: z.string().min(1),
  glbUrl: assetUrlSchema,
  stlUrl: assetUrlSchema.nullable().optional(),
  volumeCm3Est: z.number().nonnegative().nullable(),
  isApproved: z.boolean(),
});

export type ArtModelPublicDto = z.infer<typeof artModelPublicSchema>;

/**
 * @deprecated Prefira `artModelPublicSchema` no cliente.
 * Mantido para tipagem interna; campos de filamento/tempo são opcionais
 * e **não** devem ser serializados em respostas HTTP públicas.
 */
export const artModelSchema = artModelPublicSchema.extend({
  estimatedFilamentG: z.number().nonnegative().nullable().optional(),
  estimatedPrintHours: z.number().nonnegative().nullable().optional(),
  costUsdEst: z.number().nonnegative().nullable().optional(),
});

export type ArtModelDto = z.infer<typeof artModelSchema>;

/** Estimativa interna (NestJS / backoffice) — nunca no payload do site. */
export const printEstimateSchema = z.object({
  volumeCm3: z.number().nonnegative(),
  filamentG: z.number().nonnegative(),
  printHours: z.number().nonnegative(),
});

export type PrintEstimateDto = z.infer<typeof printEstimateSchema>;

/** Resposta HTTP pública da geração 3D — sem printEstimate / filamento / horas. */
export const generate3dResponseSchema = z.object({
  projectId: z.string().min(1),
  approvedImageId: z.string().min(1),
  status: z.string(),
  models: z.array(artModelPublicSchema).length(ART_MODEL_VARIATION_COUNT),
});

export type Generate3dResponse = z.infer<typeof generate3dResponseSchema>;

/** Payload interno completo (serviço) — inclui estimativas ocultas. */
export const generate3dInternalResponseSchema = generate3dResponseSchema.extend(
  {
    models: z.array(artModelSchema).length(ART_MODEL_VARIATION_COUNT),
    printEstimate: printEstimateSchema,
  },
);

export type Generate3dInternalResponse = z.infer<
  typeof generate3dInternalResponseSchema
>;

export const approveArtModelRequestSchema = z.object({
  modelId: z.string().min(1),
});

export type ApproveArtModelRequest = z.infer<
  typeof approveArtModelRequestSchema
>;

export const approveArtModelResponseSchema = z.object({
  projectId: z.string().min(1),
  approvedModelId: z.string().min(1),
  status: z.string(),
  models: z.array(artModelPublicSchema).min(1),
});

export type ApproveArtModelResponse = z.infer<
  typeof approveArtModelResponseSchema
>;
