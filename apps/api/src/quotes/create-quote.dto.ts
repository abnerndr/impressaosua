import {
  checkoutQuoteRequestSchema,
  type CheckoutQuoteRequest,
} from "@impressaosua/shared";

/** DTO tipado + schema Zod para o pipe global de validação (T10 checkout). */
export class CreateQuoteDto {
  static zodSchema = checkoutQuoteRequestSchema;

  customerName!: CheckoutQuoteRequest["customerName"];
  whatsapp!: CheckoutQuoteRequest["whatsapp"];
  address!: CheckoutQuoteRequest["address"];
  sizeCm!: CheckoutQuoteRequest["sizeCm"];
  artProjectId?: CheckoutQuoteRequest["artProjectId"];
  catalogItemId?: CheckoutQuoteRequest["catalogItemId"];
  style?: CheckoutQuoteRequest["style"];
  optionalPrompt?: CheckoutQuoteRequest["optionalPrompt"];
}
