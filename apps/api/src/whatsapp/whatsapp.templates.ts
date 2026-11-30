import { ART_STYLE_LABELS, type ArtStyle } from "@impressaosua/shared";

export type NewQuoteAlertInput = {
  quoteId: string;
  customerName: string;
  customerWhatsapp: string;
  style: ArtStyle;
  optionalPrompt?: string | null;
  adminQuoteUrl: string;
};

export type QuoteApprovedCustomerInput = {
  customerName: string;
  finalPrice: number;
  paymentUrl: string;
};

export function formatCurrencyBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function buildNewQuoteAlertMessage(input: NewQuoteAlertInput): string {
  const styleLabel = ART_STYLE_LABELS[input.style];
  const promptLine = input.optionalPrompt?.trim()
    ? `\nPrompt: ${input.optionalPrompt.trim()}`
    : "";

  return [
    "*Novo orçamento — Impressão Sua*",
    `Cliente: ${input.customerName}`,
    `WhatsApp: ${input.customerWhatsapp}`,
    `Estilo: ${styleLabel}${promptLine}`,
    `ID: ${input.quoteId}`,
    `Abrir no backoffice: ${input.adminQuoteUrl}`,
  ].join("\n");
}

export function buildQuoteApprovedCustomerMessage(
  input: QuoteApprovedCustomerInput,
): string {
  return [
    `Olá, ${input.customerName}! Seu orçamento da *Impressão Sua* foi aprovado.`,
    `Valor final: *${formatCurrencyBrl(input.finalPrice)}*`,
    `Pague pelo link: ${input.paymentUrl}`,
    "Qualquer dúvida, responda esta mensagem.",
  ].join("\n");
}

/** Normaliza telefone para o formato Evolution (só dígitos, com DDI BR se 10/11 dígitos). */
export function normalizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}
