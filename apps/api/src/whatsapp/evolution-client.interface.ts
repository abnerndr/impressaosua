export type SendTextInput = {
  /** Número com DDI, só dígitos (ex.: 5511999999999). */
  number: string;
  text: string;
};

export type SendTextResult = {
  ok: boolean;
  messageId?: string;
  error?: string;
};

/**
 * Porta de saída para a Evolution API.
 * Implementações: HTTP real e mock/stub para testes.
 */
export interface EvolutionClient {
  sendText(input: SendTextInput): Promise<SendTextResult>;
}

export const EVOLUTION_CLIENT = Symbol("EVOLUTION_CLIENT");
