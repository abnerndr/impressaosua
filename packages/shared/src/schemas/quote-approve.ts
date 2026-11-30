import { z } from "zod";

/** Body de aprovação de orçamento no backoffice (T11). */
export const approveQuoteSchema = z.object({
  finalPrice: z.number().positive().max(1_000_000),
  /** Opcional: sobrescreve estimativas ocultas antes de aprovar. */
  estimatedFilamentG: z.number().positive().max(100_000).optional(),
  estimatedPrintHours: z.number().positive().max(10_000).optional(),
});

export type ApproveQuote = z.infer<typeof approveQuoteSchema>;
