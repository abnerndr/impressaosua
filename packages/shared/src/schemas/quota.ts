import { z } from "zod";

/** Códigos de decisão do motor de cotas (validação sempre no NestJS). */
export const quotaCodeSchema = z.enum([
  "OK",
  "LOGIN_REQUIRED",
  "LIMIT_WARNING",
  "LIMIT_REACHED",
]);

export type QuotaCode = z.infer<typeof quotaCodeSchema>;

export const quotaDecisionSchema = z.object({
  allowed: z.boolean(),
  code: quotaCodeSchema,
  message: z.string(),
  /** Gerações já consumidas (anônimo: sessão; logado: artes do customer). */
  generationsUsed: z.number().int().nonnegative(),
  /**
   * Teto aplicável:
   * - anônimo: 2
   * - logado sem compra: `pricing_settings.free_logged_generations_limit`
   * - logado com compra: null (ilimitado até nova regra)
   */
  generationsLimit: z.number().int().positive().nullable(),
  /** Token cru da sessão anônima (para setar cookie HTTP-only assinado). */
  anonymousSessionToken: z.string().min(8).optional(),
});

export type QuotaDecision = z.infer<typeof quotaDecisionSchema>;

/** Visitante anônimo: artes 1–2 livres; 3ª exige login. */
export const ANONYMOUS_FREE_GENERATIONS = 2;

/**
 * Arte na qual o logado sem compra recebe `LIMIT_WARNING`
 * ("seu limite está acabando"), independente do teto configurável.
 */
export const LOGGED_LIMIT_WARNING_AT = 5;
