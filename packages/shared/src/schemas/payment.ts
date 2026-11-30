import { z } from "zod";

export const paymentMethodSchema = z.enum(["pix", "credit_card"]);

export type PaymentMethodChoice = z.infer<typeof paymentMethodSchema>;

/** Body para gerar cobrança a partir do token da página `/pagar/[token]`. */
export const createPaymentChargeSchema = z.object({
  method: paymentMethodSchema,
});

export type CreatePaymentCharge = z.infer<typeof createPaymentChargeSchema>;

/** Status público do orçamento na página de pagamento (sem filamento/tempo). */
export const paymentPageStatusSchema = z.enum([
  "approved_awaiting_payment",
  "paid",
  "printing",
  "shipped",
]);

export type PaymentPageStatus = z.infer<typeof paymentPageStatusSchema>;
