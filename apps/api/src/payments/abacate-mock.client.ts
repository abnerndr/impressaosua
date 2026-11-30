import type {
  AbacateCreatePixInput,
  AbacateCreatePixResult,
  AbacatePayClient,
} from "./abacate-client.interface";

/**
 * Stub em memória para testes e ambientes sem AbacatePay configurada.
 */
export class AbacateMockClient implements AbacatePayClient {
  readonly charges: AbacateCreatePixInput[] = [];
  failNext = false;

  async createPixCharge(
    input: AbacateCreatePixInput,
  ): Promise<AbacateCreatePixResult> {
    if (this.failNext) {
      this.failNext = false;
      return { ok: false, error: "mock_forced_failure" };
    }

    this.charges.push(input);
    const externalId = `pix_char_mock_${this.charges.length}`;
    return {
      ok: true,
      externalId,
      pixQrCode: `00020126580014br.gov.bcb.pix0136${externalId}520400005303986540${input.valueReais.toFixed(2)}5802BR5913ImpressaoSua6009SAO PAULO62070503***6304ABCD`,
      pixQrCodeImage: `data:image/png;base64,mock-${externalId}`,
    };
  }

  clear() {
    this.charges.length = 0;
  }
}
