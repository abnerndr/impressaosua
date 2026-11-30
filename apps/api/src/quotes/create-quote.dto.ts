import { quoteRequestSchema, type QuoteRequest } from "@impressaosua/shared";

/** DTO tipado + schema Zod para o pipe global de validação. */
export class CreateQuoteDto {
  static zodSchema = quoteRequestSchema;

  customerName!: QuoteRequest["customerName"];
  whatsapp!: QuoteRequest["whatsapp"];
  style!: QuoteRequest["style"];
  optionalPrompt?: QuoteRequest["optionalPrompt"];
}
