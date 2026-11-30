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

/**
 * Checkout / orçamento prévio do estúdio (T10).
 * Nunca inclui filamento (g) nem tempo de impressão (h).
 */
export const checkoutQuoteRequestSchema = z
  .object({
    customerName: z.string().min(2).max(120),
    whatsapp: z
      .string()
      .min(10)
      .max(20)
      .regex(/^\+?[0-9\s-]+$/, "WhatsApp inválido"),
    /** Endereço de entrega / contato para envio. */
    address: z.string().trim().min(8).max(400),
    /** Tamanho desejado da peça (cm). */
    sizeCm: z.coerce.number().min(5).max(40),
    /** Projeto de arte custom (fluxo /criar-arte). */
    artProjectId: z.string().min(1).optional(),
    /** Item de catálogo (fluxo /catalogo). */
    catalogItemId: z.string().min(1).optional(),
    /** Estilo — obrigatório se não houver artProjectId (legado / catálogo). */
    style: artStyleSchema.optional(),
    optionalPrompt: z.string().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.artProjectId && !data.catalogItemId && !data.style) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe artProjectId, catalogItemId ou style",
        path: ["artProjectId"],
      });
    }
  });

export type CheckoutQuoteRequest = z.infer<typeof checkoutQuoteRequestSchema>;

/** Resposta pública do checkout — sem filamento/tempo. */
export const checkoutQuoteResponseSchema = z.object({
  quoteId: z.string().min(1),
  status: z.string().min(1),
  itemType: z.enum(["catalog", "custom_art"]),
  sizeCm: z.number(),
  customerName: z.string(),
  whatsapp: z.string(),
  address: z.string(),
  styleLabel: z.string().optional(),
  /** Valor prévio calculado nos bastidores (sem detalhar filamento/horas). */
  estimatedPrice: z.number().nonnegative().nullable(),
  message: z.string(),
});

export type CheckoutQuoteResponse = z.infer<typeof checkoutQuoteResponseSchema>;
