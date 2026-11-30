export type AbacateCreatePixInput = {
  /** ID externo (ex.: payment.id interno) — idempotência no AbacatePay. */
  externalId: string;
  /** Valor em reais (será convertido para centavos). */
  valueReais: number;
  description: string;
  customerName?: string;
  customerEmail?: string;
  customerWhatsapp?: string | null;
  metadata?: Record<string, string>;
};

export type AbacateCreatePixResult = {
  ok: boolean;
  externalId?: string;
  /** Código Pix copia-e-cola (brCode). */
  pixQrCode?: string;
  /** Imagem QR em data-URL base64 (brCodeBase64), quando disponível. */
  pixQrCodeImage?: string;
  paymentUrl?: string;
  error?: string;
};

/**
 * Porta de saída para AbacatePay (Pix transparente).
 * Implementações: HTTP real e mock/stub para testes.
 */
export interface AbacatePayClient {
  createPixCharge(
    input: AbacateCreatePixInput,
  ): Promise<AbacateCreatePixResult>;
}

export const ABACATE_CLIENT = Symbol("ABACATE_CLIENT");
