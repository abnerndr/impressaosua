import { z } from "zod";
import { artStyleSchema } from "./art-style";

/** Payload mínimo compartilhado para solicitação de orçamento (T01 — bootstrap). */
export const quoteRequestSchema = z.object({
  customerName: z.string().min(2).max(120),
  whatsapp: z
    .string()
    .min(10)
    .max(20)
    .regex(/^\+?[0-9\s-]+$/, "WhatsApp inválido"),
  style: artStyleSchema,
  optionalPrompt: z.string().max(500).optional(),
});

export type QuoteRequest = z.infer<typeof quoteRequestSchema>;
