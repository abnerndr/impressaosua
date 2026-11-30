export const QUOTE_STATUS_LABELS: Record<string, string> = {
  pending_review: "Pendente",
  approved_awaiting_payment: "Aguardando pagamento",
  paid: "Pago",
  printing: "Em impressão",
  shipped: "Enviado",
};

export const STYLE_LABELS: Record<string, string> = {
  toy_box: "Caixa de Brinquedo",
  vinyl_chibi: "Boneco Cabeçudo",
  realistic_miniature: "Miniatura Fiel",
};

export function formatBrl(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}
