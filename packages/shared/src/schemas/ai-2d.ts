import { z } from "zod";
import { artStyleSchema } from "./art-style";
import { quotaCodeSchema } from "./quota";

/** Variações 2D geradas por projeto (índices 1..3). */
export const ART_IMAGE_VARIATION_COUNT = 3 as const;

export const artImageVariationIndexSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export type ArtImageVariationIndex = z.infer<
  typeof artImageVariationIndexSchema
>;

/**
 * Geração 2D: foto de referência + estilo + prompt opcional.
 * A foto já deve estar acessível por URL (upload prévio no S3 / MinIO).
 */
export const generate2dRequestSchema = z.object({
  /** URL HTTP(S) ou `s3://` (mock local sem MinIO). */
  sourcePhotoUrl: z
    .string()
    .min(8)
    .max(2048)
    .refine(
      (value) =>
        /^https?:\/\//i.test(value) ||
        /^s3:\/\//i.test(value) ||
        value.startsWith("/"),
      "URL da foto inválida",
    ),
  style: artStyleSchema,
  optionalPrompt: z.string().trim().max(500).optional(),
});

export type Generate2dRequest = z.infer<typeof generate2dRequestSchema>;

export const artImageSchema = z.object({
  id: z.string().min(1),
  variationIndex: artImageVariationIndexSchema,
  imageUrl: z
    .string()
    .min(1)
    .refine(
      (value) =>
        /^https?:\/\//i.test(value) ||
        /^s3:\/\//i.test(value) ||
        value.startsWith("/"),
      "URL de imagem inválida",
    ),
  promptUsed: z.string(),
  isApproved: z.boolean(),
});

export type ArtImageDto = z.infer<typeof artImageSchema>;

export const generate2dResponseSchema = z.object({
  projectId: z.string().min(1),
  style: artStyleSchema,
  status: z.string(),
  optionalPrompt: z.string().nullable(),
  sourcePhotoUrl: z.string().min(1),
  images: z.array(artImageSchema).length(ART_IMAGE_VARIATION_COUNT),
  quota: z.object({
    code: quotaCodeSchema,
    message: z.string(),
    generationsUsed: z.number().int().nonnegative(),
    generationsLimit: z.number().int().positive().nullable(),
  }),
});

export type Generate2dResponse = z.infer<typeof generate2dResponseSchema>;

export const approveArtImageRequestSchema = z.object({
  imageId: z.string().min(1),
});

export type ApproveArtImageRequest = z.infer<
  typeof approveArtImageRequestSchema
>;

export const approveArtImageResponseSchema = z.object({
  projectId: z.string().min(1),
  approvedImageId: z.string().min(1),
  status: z.string(),
  images: z.array(artImageSchema).min(1),
});

export type ApproveArtImageResponse = z.infer<
  typeof approveArtImageResponseSchema
>;
