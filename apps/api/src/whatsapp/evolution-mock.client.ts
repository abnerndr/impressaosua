import type {
  EvolutionClient,
  SendTextInput,
  SendTextResult,
} from "./evolution-client.interface";

/**
 * Stub em memória para testes e ambientes sem Evolution configurada.
 */
export class EvolutionMockClient implements EvolutionClient {
  readonly sent: SendTextInput[] = [];
  failNext = false;

  async sendText(input: SendTextInput): Promise<SendTextResult> {
    if (this.failNext) {
      this.failNext = false;
      return { ok: false, error: "mock_forced_failure" };
    }
    this.sent.push(input);
    return { ok: true, messageId: `mock-${this.sent.length}` };
  }

  clear() {
    this.sent.length = 0;
  }
}
