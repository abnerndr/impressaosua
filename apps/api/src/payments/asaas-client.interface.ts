export type AsaasCreateChargeInput = {
  /** Referência externa (ex.: payment.id interno). */
  externalReference: string;
  value: number;
  description: string;
  customerName: string;
  customerEmail: string;
  customerWhatsapp?: string | null;
  /** URL de retorno após pagamento no Asaas. */
  successUrl?: string;
};

export type AsaasCreateChargeResult = {
  ok: boolean;
  externalId?: string;
  paymentUrl?: string;
  error?: string;
};

/**
 * Porta de saída para a Asaas (cartão / invoiceUrl).
 * Implementações: HTTP real e mock/stub para testes.
 */
export interface AsaasClient {
  createCreditCardCharge(
    input: AsaasCreateChargeInput,
  ): Promise<AsaasCreateChargeResult>;
}

export const ASAAS_CLIENT = Symbol("ASAAS_CLIENT");
